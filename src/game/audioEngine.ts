import type { ImpactTier } from '../types/chess';

/**
 * Procedural Web Audio API synthesizer for chess feedback.
 * Zero external MP3 files required — ideal for offline Capacitor APK WebView.
 */
class ChessAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;

  public setEnabled(next: boolean): void {
    this.enabled = next;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.buildNoiseBuffer(this.ctx);
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  private buildNoiseBuffer(ctx: AudioContext): void {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  /** Subtle pitch jitter (±7%) keeps repeated taps natural */
  private jitter(base: number, spread = 0.07): number {
    return base * (1 + (Math.random() * 2 - 1) * spread);
  }

  public unlock(): void {
    if (this.enabled) {
      this.ensureContext();
    }
  }

  public playSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.jitter(640, 0.05), now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.032);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  public playMove(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Woody/slate resonant body thump
    const osc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.jitter(195), now);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.085);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.22, now + 0.005);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);

    // Crisp transient click
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(this.jitter(1650), now);
      filter.Q.setValueAtTime(2.6, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.11, now + 0.002);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.04);
    }
  }

  public playCastle(): void {
    this.playMove();
    const ctx = this.ensureContext();
    if (!ctx) return;
    window.setTimeout(() => {
      if (this.enabled) this.playMove();
    }, 95);
  }

  public playCapture(tier: ImpactTier): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const power =
      tier === 'critical' ? 1.0 : tier === 'heavy' ? 0.85 : tier === 'medium' ? 0.68 : 0.52;
    const decay =
      tier === 'critical' ? 0.38 : tier === 'heavy' ? 0.28 : tier === 'medium' ? 0.21 : 0.16;

    // 1. Sub-bass impact punch
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    const baseFreq = tier === 'critical' ? 135 : tier === 'heavy' ? 155 : 175;
    sub.frequency.setValueAtTime(this.jitter(baseFreq, 0.04), now);
    sub.frequency.exponentialRampToValueAtTime(36, now + decay);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.42 * power, now + 0.006);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + decay);

    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + decay + 0.02);

    // 2. Crunch / impact burst noise
    if (this.noiseBuffer) {
      const crunch = ctx.createBufferSource();
      crunch.buffer = this.noiseBuffer;

      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(tier === 'critical' ? 1100 : 1400, now);
      lp.frequency.exponentialRampToValueAtTime(320, now + decay * 0.85);
      lp.Q.setValueAtTime(1.4, now);

      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.001, now);
      cGain.gain.linearRampToValueAtTime(0.28 * power, now + 0.004);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + decay * 0.78);

      crunch.connect(lp);
      lp.connect(cGain);
      cGain.connect(ctx.destination);
      crunch.start(now);
      crunch.stop(now + decay);
    }

    // 3. Sharp blade/slash shimmer on Knight/Bishop/Rook/Queen captures
    if (tier !== 'light') {
      const slash = ctx.createOscillator();
      const sGain = ctx.createGain();
      slash.type = 'sawtooth';
      const sFilter = ctx.createBiquadFilter();
      sFilter.type = 'highpass';
      sFilter.frequency.setValueAtTime(1800, now);

      slash.frequency.setValueAtTime(tier === 'critical' ? 1520 : 1240, now);
      slash.frequency.exponentialRampToValueAtTime(420, now + 0.14);

      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(0.095 * power, now + 0.006);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      slash.connect(sFilter);
      sFilter.connect(sGain);
      sGain.connect(ctx.destination);
      slash.start(now);
      slash.stop(now + 0.17);
    }

    // 4. Dramatic low metallic ring on Queen capture
    if (tier === 'critical') {
      const ring = ctx.createOscillator();
      const rGain = ctx.createGain();
      ring.type = 'triangle';
      ring.frequency.setValueAtTime(293.66, now + 0.02); // D4
      ring.frequency.exponentialRampToValueAtTime(277.18, now + 0.48);

      rGain.gain.setValueAtTime(0.001, now + 0.02);
      rGain.gain.linearRampToValueAtTime(0.14, now + 0.04);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

      ring.connect(rGain);
      rGain.connect(ctx.destination);
      ring.start(now + 0.02);
      ring.stop(now + 0.54);
    }
  }

  public playCheck(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Tense two-note metallic warning ping
    const freqs = [587.33, 880.0]; // D5 -> A5
    freqs.forEach((f, idx) => {
      const start = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      osc.frequency.exponentialRampToValueAtTime(f * 0.985, start + 0.24);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.15 : 0.13, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.28);
    });
  }

  public playCheckmate(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Competitive brassy fanfare arpeggio (D4 - F#4 - A4 - D5 - F#5)
    const notes = [
      { f: 293.66, t: 0, dur: 0.65, vol: 0.15 },
      { f: 369.99, t: 0.08, dur: 0.62, vol: 0.13 },
      { f: 440.0, t: 0.16, dur: 0.6, vol: 0.14 },
      { f: 587.33, t: 0.25, dur: 0.9, vol: 0.18 },
      { f: 739.99, t: 0.36, dur: 0.95, vol: 0.14 },
    ];

    for (const n of notes) {
      const start = now + n.t;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f, start);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1900, start);
      filter.frequency.exponentialRampToValueAtTime(680, start + n.dur);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(n.vol, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.dur + 0.04);
    }
  }

  public playStalemate(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      { f: 392.0, t: 0, dur: 0.35 },
      { f: 349.23, t: 0.12, dur: 0.48 },
    ];

    for (const n of notes) {
      const start = now + n.t;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.dur + 0.03);
    }
  }

  public playUndo(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.07);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }
}

export const audioEngine = new ChessAudioEngine();
