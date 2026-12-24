import {
  decodeBase64DataUrlToArrayBuffer,
  sanitizeAudioDataUrl,
  VOICE_MAX_SERVER_DATA_URL_LENGTH,
} from './multiplayerLogic';

// Minimal valid 1-sample silent PCM WAV (plays instantaneously and unlocks iOS HTMLAudioElement)
export const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

type UnlockListener = (unlocked: boolean) => void;

export interface VoicePlayCallbacks {
  onStart?: () => void;
  onProgress?: (progress: number) => void;
  onEnded?: () => void;
  onBlocked?: () => void;
  onError?: () => void;
}

class DualUnlockVoicePlayer {
  private sharedAudio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private progressIntervalId: number | null = null;
  private cleanupAudioListeners: (() => void) | null = null;
  private activePlayToken = 0;
  private unlocked = false;
  private unlockInFlight = false;
  private unlockListeners = new Set<UnlockListener>();

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public subscribeUnlock(listener: UnlockListener): () => void {
    this.unlockListeners.add(listener);
    listener(this.unlocked);
    return () => {
      this.unlockListeners.delete(listener);
    };
  }

  private setUnlocked(next: boolean): void {
    if (this.unlocked === next) return;
    this.unlocked = next;
    for (const listener of this.unlockListeners) {
      try {
        listener(next);
      } catch {
        // Ignore listener errors
      }
    }
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.sharedAudio) {
      const audio = new Audio();
      audio.preload = 'auto';
      // Required for iOS Safari inline playback without fullscreen takeover
      (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      audio.setAttribute('playsinline', 'true');
      audio.setAttribute('webkit-playsinline', 'true');
      this.sharedAudio = audio;
    }
    return this.sharedAudio;
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.audioCtx = new Ctor();
      } catch {
        return null;
      }
    }
    return this.audioCtx;
  }

  private isPlayingRealClip(): boolean {
    if (this.activeSource) return true;
    const audio = this.sharedAudio;
    return Boolean(audio && !audio.paused && audio.currentSrc && audio.currentSrc !== SILENT_WAV_DATA_URI);
  }

  /**
   * Dual-unlocks BOTH the singleton Web Audio AudioContext AND the permanent
   * HTMLAudioElement inside a user gesture handler for iOS Safari.
   */
  public unlockAudioForIOS(): void {
    if (typeof window === 'undefined') return;
    if (this.unlocked || this.unlockInFlight) return;
    this.unlockInFlight = true;

    let ctxUnlocked = false;
    let htmlUnlocked = false;

    const finishUnlockAttempt = () => {
      this.unlockInFlight = false;
      if (ctxUnlocked || htmlUnlocked) {
        this.setUnlocked(true);
      }
    };

    // 1. Resume singleton AudioContext + play a 1-sample silent buffer
    const ctx = this.ensureAudioContext();
    const ctxPromise = (async () => {
      if (!ctx) return;
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const silentBuffer = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
        const src = ctx.createBufferSource();
        src.buffer = silentBuffer;
        src.connect(ctx.destination);
        src.start(0);
        if (ctx.state === 'running') {
          ctxUnlocked = true;
        }
      } catch {
        // Ignore AudioContext unlock errors
      }
    })();

    // 2. Play silent WAV clip on the permanent HTMLAudioElement then immediately pause
    const audio = this.ensureAudioElement();
    const htmlPromise = (async () => {
      if (!audio) return;
      // Never interrupt an active voice note playback
      if (this.isPlayingRealClip()) {
        htmlUnlocked = true;
        return;
      }
      try {
        audio.src = SILENT_WAV_DATA_URI;
        audio.currentTime = 0;
        const p = audio.play();
        if (p && typeof p.then === 'function') {
          await p;
        }
        if (!this.isPlayingRealClip()) {
          audio.pause();
          audio.currentTime = 0;
        }
        htmlUnlocked = true;
      } catch {
        // Safari may reject if called outside a real user gesture; retry on next tap
      }
    })();

    void Promise.allSettled([ctxPromise, htmlPromise]).then(finishUnlockAttempt);
  }

  public stop(): void {
    this.activePlayToken += 1;

    if (this.progressIntervalId !== null) {
      window.clearInterval(this.progressIntervalId);
      this.progressIntervalId = null;
    }

    if (this.cleanupAudioListeners) {
      this.cleanupAudioListeners();
      this.cleanupAudioListeners = null;
    }

    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore already-stopped AudioBufferSourceNode errors
      }
      this.activeSource = null;
    }

    const audio = this.sharedAudio;
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore HTMLAudioElement pause issues
      }
    }
  }

  /**
   * 3-tier playback strategy for incoming and manual voice notes:
   *  Path 1: Permanent unlocked HTMLAudioElement (plays even with iPhone Silent switch ON)
   *  Path 2: Web Audio API AudioContext decodeAudioData + AudioBufferSourceNode
   *  Path 3: Signals onBlocked so UI shows a clear 1-tap play pill
   */
  public async play(
    rawAudioData: string,
    expectedDurationMs: number,
    isAutoPlayAttempt: boolean,
    callbacks: VoicePlayCallbacks
  ): Promise<void> {
    const safeAudio = sanitizeAudioDataUrl(rawAudioData, VOICE_MAX_SERVER_DATA_URL_LENGTH);
    if (!safeAudio) {
      callbacks.onError?.();
      return;
    }

    this.stop();
    const myToken = this.activePlayToken;

    // Path 1: Permanent HTMLAudioElement (preferred on iOS to bypass ring/silent switch)
    const htmlPlayed = await this.tryPlayWithSharedHtmlAudio(
      safeAudio,
      expectedDurationMs,
      myToken,
      callbacks
    );
    if (htmlPlayed || myToken !== this.activePlayToken) {
      return;
    }

    // Path 2: Web Audio API fallback (decodes Base64 Data URL -> ArrayBuffer -> AudioBuffer)
    const webAudioPlayed = await this.tryPlayWithWebAudio(
      safeAudio,
      expectedDurationMs,
      myToken,
      callbacks
    );
    if (webAudioPlayed || myToken !== this.activePlayToken) {
      return;
    }

    // Path 3: Both paths blocked by OS policy -> let caller show 1-tap manual pill
    if (isAutoPlayAttempt) {
      callbacks.onBlocked?.();
    } else {
      callbacks.onError?.();
    }
  }

  private tryPlayWithSharedHtmlAudio(
    safeAudio: string,
    expectedDurationMs: number,
    token: number,
    callbacks: VoicePlayCallbacks
  ): Promise<boolean> {
    const audio = this.ensureAudioElement();
    if (!audio) return Promise.resolve(false);

    return new Promise<boolean>((resolve) => {
      let settled = false;

      const detach = () => {
        audio.removeEventListener('timeupdate', onTimeUpdate);
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('error', onError);
        if (this.cleanupAudioListeners === detach) {
          this.cleanupAudioListeners = null;
        }
      };

      const onTimeUpdate = () => {
        if (token !== this.activePlayToken) return;
        const dur =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : expectedDurationMs / 1000;
        if (dur > 0) {
          callbacks.onProgress?.(Math.min(1, Math.max(0, audio.currentTime / dur)));
        }
      };

      const onEnded = () => {
        detach();
        if (token !== this.activePlayToken) return;
        callbacks.onProgress?.(1);
        callbacks.onEnded?.();
      };

      const onError = () => {
        detach();
        if (!settled) {
          settled = true;
          resolve(false);
          return;
        }
        if (token === this.activePlayToken) {
          callbacks.onEnded?.();
        }
      };

      this.cleanupAudioListeners = detach;
      audio.addEventListener('timeupdate', onTimeUpdate);
      audio.addEventListener('ended', onEnded);
      audio.addEventListener('error', onError);

      try {
        audio.src = safeAudio;
        audio.currentTime = 0;
        const playResult = audio.play();
        if (playResult && typeof playResult.then === 'function') {
          playResult
            .then(() => {
              if (token !== this.activePlayToken) {
                detach();
                if (!settled) {
                  settled = true;
                  resolve(false);
                }
                return;
              }
              this.setUnlocked(true);
              if (!settled) {
                settled = true;
                callbacks.onStart?.();
                resolve(true);
              }
            })
            .catch(() => {
              detach();
              if (!settled) {
                settled = true;
                resolve(false);
              }
            });
        } else {
          this.setUnlocked(true);
          if (!settled) {
            settled = true;
            callbacks.onStart?.();
            resolve(true);
          }
        }
      } catch {
        detach();
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }
    });
  }

  private async tryPlayWithWebAudio(
    safeAudio: string,
    expectedDurationMs: number,
    token: number,
    callbacks: VoicePlayCallbacks
  ): Promise<boolean> {
    const ctx = this.ensureAudioContext();
    if (!ctx) return false;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (token !== this.activePlayToken) return false;
      if (ctx.state !== 'running') return false;

      const rawBuffer = decodeBase64DataUrlToArrayBuffer(safeAudio);
      if (!rawBuffer) return false;

      // Clone buffer defensively because Safari detaches the passed ArrayBuffer on decodeAudioData
      const decodedBuffer = await ctx.decodeAudioData(rawBuffer.slice(0));
      if (token !== this.activePlayToken) return false;

      const source = ctx.createBufferSource();
      source.buffer = decodedBuffer;
      source.connect(ctx.destination);
      this.activeSource = source;

      const startedAt = ctx.currentTime;
      const totalDurationSec =
        decodedBuffer.duration > 0 ? decodedBuffer.duration : Math.max(0.4, expectedDurationMs / 1000);

      if (this.progressIntervalId !== null) {
        window.clearInterval(this.progressIntervalId);
      }
      this.progressIntervalId = window.setInterval(() => {
        if (token !== this.activePlayToken) return;
        const elapsed = Math.max(0, ctx.currentTime - startedAt);
        callbacks.onProgress?.(Math.min(1, elapsed / totalDurationSec));
      }, 60);

      source.onended = () => {
        if (this.progressIntervalId !== null) {
          window.clearInterval(this.progressIntervalId);
          this.progressIntervalId = null;
        }
        if (this.activeSource === source) {
          this.activeSource = null;
        }
        if (token === this.activePlayToken) {
          callbacks.onEnded?.();
        }
      };

      source.start(0);
      this.setUnlocked(true);
      callbacks.onStart?.();
      return true;
    } catch {
      return false;
    }
  }
}

export const voiceAudioPlayer = new DualUnlockVoicePlayer();
