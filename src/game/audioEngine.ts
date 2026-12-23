import type { ImpactTier } from '../types/chess';
import type { CaptureFxId } from './themeConfig';

/**
 * Procedural Web Audio API synthesizer for chess feedback.
 * Zero external MP3 files required — ideal for offline Capacitor APK WebView.
 */
class ChessAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private captureFxStyle: CaptureFxId = 'gold-slash';

  public setEnabled(next: boolean): void {
    this.enabled = next;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setCaptureFxStyle(style: CaptureFxId): void {
    this.captureFxStyle = style;
  }

  public getCaptureFxStyle(): CaptureFxId {
    return this.captureFxStyle;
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

  public playCapture(tier: ImpactTier, styleOverride?: CaptureFxId): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const style = styleOverride ?? this.captureFxStyle;

    const power =
      tier === 'critical' ? 1.0 : tier === 'heavy' ? 0.85 : tier === 'medium' ? 0.68 : 0.52;
    const decay =
      tier === 'critical' ? 0.38 : tier === 'heavy' ? 0.28 : tier === 'medium' ? 0.21 : 0.16;

    if (style === 'cyber-lightning') {
      // Electric arc zap + crackling highpass noise + punchy sub
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(this.jitter(210, 0.05), now);
      sub.frequency.exponentialRampToValueAtTime(52, now + decay * 0.85);
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.32 * power, now + 0.004);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + decay * 0.85);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + decay);

      const zap = ctx.createOscillator();
      const zapFilter = ctx.createBiquadFilter();
      const zapGain = ctx.createGain();
      zap.type = 'square';
      zap.frequency.setValueAtTime(this.jitter(1980, 0.08), now);
      zap.frequency.exponentialRampToValueAtTime(340, now + 0.11);
      zap.frequency.exponentialRampToValueAtTime(1180, now + 0.15);
      zap.frequency.exponentialRampToValueAtTime(180, now + decay * 0.9);
      zapFilter.type = 'bandpass';
      zapFilter.frequency.setValueAtTime(2400, now);
      zapFilter.Q.setValueAtTime(2.2, now);
      zapGain.gain.setValueAtTime(0.001, now);
      zapGain.gain.linearRampToValueAtTime(0.14 * power, now + 0.005);
      zapGain.gain.exponentialRampToValueAtTime(0.001, now + decay * 0.95);
      zap.connect(zapFilter);
      zapFilter.connect(zapGain);
      zapGain.connect(ctx.destination);
      zap.start(now);
      zap.stop(now + decay);

      if (this.noiseBuffer) {
        const crackle = ctx.createBufferSource();
        crackle.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(3200, now);
        const cGain = ctx.createGain();
        cGain.gain.setValueAtTime(0.001, now);
        cGain.gain.linearRampToValueAtTime(0.24 * power, now + 0.003);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + decay * 0.72);
        crackle.connect(hp);
        hp.connect(cGain);
        cGain.connect(ctx.destination);
        crackle.start(now);
        crackle.stop(now + decay * 0.78);
      }
      return;
    }

    if (style === 'crimson-impact') {
      // Heavy volcanic shockwave boom + fiery roar
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      const baseFreq = tier === 'critical' ? 112 : tier === 'heavy' ? 128 : 146;
      sub.frequency.setValueAtTime(this.jitter(baseFreq, 0.04), now);
      sub.frequency.exponentialRampToValueAtTime(28, now + decay * 1.25);
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.5 * power, now + 0.008);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + decay * 1.28);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + decay * 1.32);

      if (this.noiseBuffer) {
        const roar = ctx.createBufferSource();
        roar.buffer = this.noiseBuffer;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(980, now);
        lp.frequency.exponentialRampToValueAtTime(190, now + decay * 1.15);
        lp.Q.setValueAtTime(2.0, now);
        const rGain = ctx.createGain();
        rGain.gain.setValueAtTime(0.001, now);
        rGain.gain.linearRampToValueAtTime(0.32 * power, now + 0.006);
        rGain.gain.exponentialRampToValueAtTime(0.001, now + decay * 1.15);
        roar.connect(lp);
        lp.connect(rGain);
        rGain.connect(ctx.destination);
        roar.start(now);
        roar.stop(now + decay * 1.2);
      }

      // Ember sizzle shimmer
      const sizzle = ctx.createOscillator();
      const sGain = ctx.createGain();
      sizzle.type = 'sawtooth';
      const sFilter = ctx.createBiquadFilter();
      sFilter.type = 'bandpass';
      sFilter.frequency.setValueAtTime(640, now);
      sFilter.frequency.exponentialRampToValueAtTime(220, now + 0.24);
      sizzle.frequency.setValueAtTime(240, now);
      sizzle.frequency.exponentialRampToValueAtTime(90, now + 0.24);
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(0.11 * power, now + 0.01);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      sizzle.connect(sFilter);
      sFilter.connect(sGain);
      sGain.connect(ctx.destination);
      sizzle.start(now);
      sizzle.stop(now + 0.28);
      return;
    }

    // Default: Gold Slash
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

  public playClockTick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.022);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playEmotePop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.jitter(420, 0.04), now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.075);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playChatPop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const tones = [
      { f1: 540, f2: 740, t: 0, dur: 0.065, vol: 0.065 },
      { f1: 820, f2: 960, t: 0.045, dur: 0.075, vol: 0.055 },
    ];

    for (const tone of tones) {
      const start = now + tone.t;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(this.jitter(tone.f1, 0.03), start);
      osc.frequency.exponentialRampToValueAtTime(tone.f2, start + tone.dur * 0.75);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(tone.vol, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, start + tone.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + tone.dur + 0.01);
    }
  }
}

export const audioEngine = new ChessAudioEngine();
