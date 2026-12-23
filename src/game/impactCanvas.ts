import type { ImpactTier } from '../types/chess';

interface PooledParticle {
  active: boolean;
  kind: 'spark' | 'shard' | 'ember';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  age: number;
  life: number;
  color: string;
  alpha: number;
}

interface PooledRing {
  active: boolean;
  x: number;
  y: number;
  startR: number;
  endR: number;
  lineWidth: number;
  age: number;
  life: number;
  color: string;
}

interface PooledSlash {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  length: number;
  thickness: number;
  age: number;
  life: number;
  color: string;
  coreColor: string;
}

interface PooledFlash {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  age: number;
  life: number;
  color: string;
}

const MAX_PARTICLES = 240;
const MAX_RINGS = 16;
const MAX_SLASHES = 10;
const MAX_FLASHES = 8;

const COLOR_PALETTES: Record<ImpactTier, { primary: string[]; accent: string; slash: string; ring: string }> = {
  light: {
    primary: ['#F3E8D0', '#E5A93C', '#C49A52'],
    accent: '#FFF6DE',
    slash: '#F5CB72',
    ring: '#E5A93C',
  },
  medium: {
    primary: ['#FFE299', '#E5A93C', '#E86A4A', '#FFF8E6'],
    accent: '#FFF4CC',
    slash: '#FFAE42',
    ring: '#E88342',
  },
  heavy: {
    primary: ['#FFD166', '#EF476F', '#FF7B3D', '#FFF9EB', '#C9BFA9'],
    accent: '#FFFFFF',
    slash: '#FF6B4A',
    ring: '#F05B5B',
  },
  critical: {
    primary: ['#FFE57F', '#FF4D6D', '#FF8E3C', '#FFFFFF', '#F4C95D'],
    accent: '#FFFFFF',
    slash: '#FF4D6D',
    ring: '#FFE066',
  },
};

/**
 * Zero-GC pooled HTML5 Canvas 2D engine for battle impact effects:
 * slash flashes, shockwave rings, sparks, and flying debris shards.
 * Automatically idles (stops rAF) when no effects are active for 60FPS & battery efficiency.
 */
export class ImpactCanvasEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private rafId: number | null = null;
  private lastTs = 0;

  private particles: PooledParticle[] = [];
  private particleCursor = 0;
  private rings: PooledRing[] = [];
  private ringCursor = 0;
  private slashes: PooledSlash[] = [];
  private slashCursor = 0;
  private flashes: PooledFlash[] = [];
  private flashCursor = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = ctx;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        kind: 'spark',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        rotation: 0,
        vRot: 0,
        age: 0,
        life: 0.4,
        color: '#E5A93C',
        alpha: 1,
      });
    }

    for (let i = 0; i < MAX_RINGS; i++) {
      this.rings.push({
        active: false,
        x: 0,
        y: 0,
        startR: 6,
        endR: 48,
        lineWidth: 4,
        age: 0,
        life: 0.35,
        color: '#E5A93C',
      });
    }

    for (let i = 0; i < MAX_SLASHES; i++) {
      this.slashes.push({
        active: false,
        x: 0,
        y: 0,
        angle: -0.65,
        length: 60,
        thickness: 8,
        age: 0,
        life: 0.22,
        color: '#FF7B3D',
        coreColor: '#FFFFFF',
      });
    }

    for (let i = 0; i < MAX_FLASHES; i++) {
      this.flashes.push({
        active: false,
        x: 0,
        y: 0,
        radius: 36,
        age: 0,
        life: 0.16,
        color: '#FFFFFF',
      });
    }

    this.resize();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (w !== this.width || h !== this.height || dpr !== this.dpr) {
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private nextParticle(): PooledParticle {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    return p;
  }

  private nextRing(): PooledRing {
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % MAX_RINGS;
    return r;
  }

  private nextSlash(): PooledSlash {
    const s = this.slashes[this.slashCursor];
    this.slashCursor = (this.slashCursor + 1) % MAX_SLASHES;
    return s;
  }

  private nextFlash(): PooledFlash {
    const f = this.flashes[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % MAX_FLASHES;
    return f;
  }

  /**
   * Triggers a dramatic battle impact burst centered at normalized board coords (col 0..7, row 0..7).
   */
  public triggerCaptureImpact(
    col: number,
    row: number,
    tier: ImpactTier,
    directionAngle?: number
  ): void {
    this.resize();
    if (this.width <= 1 || this.height <= 1) return;

    const tileSize = this.width / 8;
    const cx = (col + 0.5) * tileSize;
    const cy = (row + 0.5) * tileSize;
    const palette = COLOR_PALETTES[tier];

    const count =
      tier === 'critical' ? 64 : tier === 'heavy' ? 42 : tier === 'medium' ? 28 : 16;
    const baseSpeed =
      tier === 'critical'
        ? tileSize * 5.2
        : tier === 'heavy'
          ? tileSize * 4.3
          : tier === 'medium'
            ? tileSize * 3.5
            : tileSize * 2.6;

    // Core impact flash
    const flash = this.nextFlash();
    flash.active = true;
    flash.x = cx;
    flash.y = cy;
    flash.radius =
      tileSize * (tier === 'critical' ? 1.55 : tier === 'heavy' ? 1.25 : tier === 'medium' ? 0.98 : 0.72);
    flash.age = 0;
    flash.life = tier === 'critical' ? 0.24 : 0.16;
    flash.color = palette.accent;

    // Primary razor slash arc
    const slashAngle =
      typeof directionAngle === 'number' ? directionAngle : -Math.PI / 4 + (Math.random() - 0.5) * 0.4;
    const s1 = this.nextSlash();
    s1.active = true;
    s1.x = cx;
    s1.y = cy;
    s1.angle = slashAngle;
    s1.length = tileSize * (tier === 'critical' ? 2.35 : tier === 'heavy' ? 1.9 : 1.45);
    s1.thickness = tileSize * (tier === 'critical' ? 0.22 : tier === 'heavy' ? 0.17 : 0.12);
    s1.age = 0;
    s1.life = tier === 'critical' ? 0.28 : 0.21;
    s1.color = palette.slash;
    s1.coreColor = '#FFFFFF';

    // Secondary cross-slash on heavy / critical captures (Rook / Queen)
    if (tier === 'heavy' || tier === 'critical') {
      const s2 = this.nextSlash();
      s2.active = true;
      s2.x = cx;
      s2.y = cy;
      s2.angle = slashAngle + Math.PI / 2;
      s2.length = tileSize * (tier === 'critical' ? 2.05 : 1.55);
      s2.thickness = tileSize * (tier === 'critical' ? 0.17 : 0.12);
      s2.age = -0.028; // slight stagger for layered crunch
      s2.life = 0.24;
      s2.color = tier === 'critical' ? '#FFE066' : palette.ring;
      s2.coreColor = '#FFF9E8';
    }

    // Expanding shockwave ring(s)
    const r1 = this.nextRing();
    r1.active = true;
    r1.x = cx;
    r1.y = cy;
    r1.startR = tileSize * 0.18;
    r1.endR = tileSize * (tier === 'critical' ? 1.95 : tier === 'heavy' ? 1.55 : tier === 'medium' ? 1.2 : 0.9);
    r1.lineWidth = tier === 'critical' ? 6 : tier === 'heavy' ? 4.5 : 3;
    r1.age = 0;
    r1.life = tier === 'critical' ? 0.44 : 0.34;
    r1.color = palette.ring;

    if (tier === 'heavy' || tier === 'critical') {
      const r2 = this.nextRing();
      r2.active = true;
      r2.x = cx;
      r2.y = cy;
      r2.startR = tileSize * 0.12;
      r2.endR = tileSize * (tier === 'critical' ? 2.45 : 1.9);
      r2.lineWidth = tier === 'critical' ? 3.5 : 2.5;
      r2.age = -0.045;
      r2.life = tier === 'critical' ? 0.56 : 0.42;
      r2.color = tier === 'critical' ? '#FF4D6D' : '#FFE066';
    }

    // Directional sparks + stone shards + glowing embers
    for (let i = 0; i < count; i++) {
      const p = this.nextParticle();
      const spreadAngle = Math.random() * Math.PI * 2;
      const speed = baseSpeed * (0.35 + Math.random() * 0.95);
      const isShard = i % 4 === 0;
      const isEmber = !isShard && (tier === 'critical' || tier === 'heavy') && i % 3 === 0;

      p.active = true;
      p.kind = isShard ? 'shard' : isEmber ? 'ember' : 'spark';
      p.x = cx + (Math.random() - 0.5) * tileSize * 0.25;
      p.y = cy + (Math.random() - 0.5) * tileSize * 0.25;
      p.vx = Math.cos(spreadAngle) * speed;
      p.vy = Math.sin(spreadAngle) * speed - (isShard ? tileSize * 0.8 : 0);
      p.size = isShard
        ? Math.max(3, tileSize * (0.065 + Math.random() * 0.065))
        : isEmber
          ? Math.max(2, tileSize * (0.04 + Math.random() * 0.04))
          : Math.max(2, tileSize * (0.032 + Math.random() * 0.038));
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 14;
      p.age = 0;
      p.life = isEmber
        ? 0.55 + Math.random() * 0.38
        : isShard
          ? 0.42 + Math.random() * 0.28
          : 0.28 + Math.random() * 0.25;
      p.color = palette.primary[i % palette.primary.length];
      p.alpha = 1;
    }

    this.ensureLoop();
  }

  public triggerCheckPulse(col: number, row: number): void {
    this.resize();
    if (this.width <= 1 || this.height <= 1) return;

    const tileSize = this.width / 8;
    const cx = (col + 0.5) * tileSize;
    const cy = (row + 0.5) * tileSize;

    const r = this.nextRing();
    r.active = true;
    r.x = cx;
    r.y = cy;
    r.startR = tileSize * 0.28;
    r.endR = tileSize * 1.45;
    r.lineWidth = 4;
    r.age = 0;
    r.life = 0.48;
    r.color = '#E04F5F';

    this.ensureLoop();
  }

  public triggerCheckmateBurst(col: number, row: number): void {
    this.triggerCaptureImpact(col, row, 'critical', -Math.PI / 4);
    const tileSize = this.width / 8;
    const cx = (col + 0.5) * tileSize;
    const cy = (row + 0.5) * tileSize;

    const r = this.nextRing();
    r.active = true;
    r.x = cx;
    r.y = cy;
    r.startR = tileSize * 0.2;
    r.endR = tileSize * 3.1;
    r.lineWidth = 5;
    r.age = -0.08;
    r.life = 0.72;
    r.color = '#FFE066';

    this.ensureLoop();
  }

  public clear(): void {
    for (const p of this.particles) p.active = false;
    for (const r of this.rings) r.active = false;
    for (const s of this.slashes) s.active = false;
    for (const f of this.flashes) f.active = false;
    this.ctx.clearRect(0, 0, this.width, this.height);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private ensureLoop(): void {
    if (this.rafId === null) {
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number): void => {
    const rawDt = (now - this.lastTs) / 1000;
    this.lastTs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    let anyActive = false;

    // 1. Core Radial Flashes
    for (let i = 0; i < MAX_FLASHES; i++) {
      const f = this.flashes[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.life) {
        f.active = false;
        continue;
      }
      anyActive = true;
      const t = f.age / f.life;
      const alpha = (1 - t) * (1 - t) * 0.85;
      const r = f.radius * (0.45 + 0.55 * t);
      const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      grad.addColorStop(0, `rgba(255, 250, 232, ${alpha})`);
      grad.addColorStop(0.45, `rgba(229, 169, 60, ${alpha * 0.55})`);
      grad.addColorStop(1, 'rgba(224, 79, 95, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Shockwave Rings
    for (let i = 0; i < MAX_RINGS; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        continue;
      }
      anyActive = true;
      if (r.age < 0) continue;
      const t = r.age / r.life;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const radius = r.startR + (r.endR - r.startR) * easeOut;
      const alpha = 1 - t;

      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(0.8, r.lineWidth * (1 - t * 0.72));
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Razor Slash Arcs
    for (let i = 0; i < MAX_SLASHES; i++) {
      const s = this.slashes[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        continue;
      }
      anyActive = true;
      if (s.age < 0) continue;
      const t = s.age / s.life;
      const lenScale = t < 0.25 ? t / 0.25 : 1 + (t - 0.25) * 0.3;
      const thickScale = Math.pow(1 - t, 1.5);
      const alpha = 1 - Math.pow(t, 1.6);

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = alpha;

      // Outer colored blade streak
      const halfL = (s.length * lenScale) / 2;
      const halfW = (s.thickness * thickScale) / 2;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(-halfL, 0);
      ctx.quadraticCurveTo(0, -halfW * 1.45, halfL, 0);
      ctx.quadraticCurveTo(0, halfW * 1.45, -halfL, 0);
      ctx.closePath();
      ctx.fill();

      // Hot white inner core
      ctx.fillStyle = s.coreColor;
      ctx.beginPath();
      ctx.moveTo(-halfL * 0.85, 0);
      ctx.quadraticCurveTo(0, -halfW * 0.65, halfL * 0.85, 0);
      ctx.quadraticCurveTo(0, halfW * 0.65, -halfL * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4. Particles (sparks, shards, embers)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      anyActive = true;

      const drag = p.kind === 'ember' ? 0.94 : 0.91;
      p.vx *= Math.pow(drag, dt * 60);
      p.vy *= Math.pow(drag, dt * 60);
      if (p.kind === 'shard') {
        p.vy += 420 * dt;
      } else if (p.kind === 'ember') {
        p.vy -= 90 * dt; // gently rises
      } else {
        p.vy += 120 * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;

      const t = p.age / p.life;
      const alpha = 1 - t * t;

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;

      if (p.kind === 'spark') {
        const angle = Math.atan2(p.vy, p.vx);
        const speed = Math.hypot(p.vx, p.vy);
        const streakLen = Math.max(p.size * 1.4, Math.min(26, speed * 0.048));
        ctx.translate(p.x, p.y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.ellipse(0, 0, streakLen * 0.5, Math.max(1, p.size * 0.42), 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'shard') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const s = p.size * (1 - t * 0.4);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.72, s * 0.1);
        ctx.lineTo(-s * 0.18, s * 0.85);
        ctx.lineTo(-s * 0.78, -s * 0.2);
        ctx.closePath();
        ctx.fill();
      } else {
        // glowing ember circle
        const s = p.size * (1 - t * 0.55);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.8, s), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    if (anyActive) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      ctx.clearRect(0, 0, this.width, this.height);
      this.rafId = null;
    }
  };

  public destroy(): void {
    this.clear();
  }
}
