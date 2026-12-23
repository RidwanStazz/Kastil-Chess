import { buildAiWorkerScript, computeBestMoveSync, type AiMoveResult } from './aiEngine';
import type { AiDifficultyConfig } from '../types/chess';

interface PendingRequest {
  requestId: number;
  resolve: (result: AiMoveResult | null) => void;
}

/**
 * Manages a single reusable inline Blob URL Web Worker for the chess AI.
 * Zero CDN dependencies, zero CORS/COOP failures in Capacitor Android APK WebView.
 * Automatically falls back to async main-thread execution if Worker creation is blocked.
 */
class AiWorkerClient {
  private worker: Worker | null = null;
  private blobUrl: string | null = null;
  private workerUnavailable = false;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();

  private ensureWorker(): Worker | null {
    if (this.workerUnavailable) return null;
    if (this.worker) return this.worker;
    if (typeof window === 'undefined' || typeof Worker === 'undefined' || typeof Blob === 'undefined') {
      this.workerUnavailable = true;
      return null;
    }

    try {
      const script = buildAiWorkerScript();
      const blob = new Blob([script], { type: 'text/javascript' });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url);

      worker.onmessage = (e: MessageEvent<{ requestId: number; result: AiMoveResult | null }>) => {
        const { requestId, result } = e.data || {};
        const req = this.pending.get(requestId);
        if (req) {
          this.pending.delete(requestId);
          req.resolve(result ?? null);
        }
      };

      worker.onerror = () => {
        // Resolve all pending via fallback and switch cleanly off worker
        this.teardownWorker();
        this.workerUnavailable = true;
        for (const [, req] of this.pending) {
          req.resolve(null);
        }
        this.pending.clear();
      };

      this.blobUrl = url;
      this.worker = worker;
      return worker;
    } catch {
      this.workerUnavailable = true;
      return null;
    }
  }

  public async requestBestMove(
    fen: string,
    config: AiDifficultyConfig
  ): Promise<AiMoveResult | null> {
    const requestId = this.nextId++;
    const worker = this.ensureWorker();

    if (!worker) {
      // Safe async chunk fallback (yields a frame so UI remains responsive)
      return new Promise((resolve) => {
        window.setTimeout(() => {
          try {
            resolve(computeBestMoveSync(fen, config));
          } catch {
            resolve(null);
          }
        }, 16);
      });
    }

    return new Promise((resolve) => {
      this.pending.set(requestId, { requestId, resolve });
      worker.postMessage({ requestId, fen, config });
    });
  }

  /**
   * Cancels any in-flight thinking task immediately (e.g. Undo, Reset, Back to Menu).
   */
  public cancelAll(): void {
    if (this.pending.size === 0) return;
    for (const [, req] of this.pending) {
      req.resolve(null);
    }
    this.pending.clear();
    // Terminate & recreate lazily on next move so deep searches stop burning CPU immediately
    this.teardownWorker();
  }

  private teardownWorker(): void {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // ignore
      }
      this.worker = null;
    }
    if (this.blobUrl) {
      try {
        URL.revokeObjectURL(this.blobUrl);
      } catch {
        // ignore
      }
      this.blobUrl = null;
    }
  }
}

export const aiWorkerClient = new AiWorkerClient();
