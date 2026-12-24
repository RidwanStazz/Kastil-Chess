import { useCallback, useEffect, useRef, useState } from 'react';
import {
  normalizeAudioBlobMimeType,
  normalizeAudioDataUrlPrefix,
  sanitizeAudioDataUrl,
  selectSupportedAudioMimeType,
  VOICE_AUDIO_BITRATE,
  VOICE_MAX_BLOB_BYTES,
  VOICE_MAX_DATA_URL_LENGTH,
  VOICE_MAX_DURATION_MS,
  VOICE_MIN_DURATION_MS,
} from '../game/multiplayerLogic';

export type VoiceRecorderErrorReason =
  | 'permission_denied'
  | 'unsupported'
  | 'too_large'
  | 'empty'
  | 'failed';

interface UseVoiceRecorderOptions {
  disabled?: boolean;
  onRecorded: (audioDataUrl: string, durationMs: number) => void;
  onTooShort: () => void;
  onMicReady?: () => void;
  onError: (reason: VoiceRecorderErrorReason, detail?: string) => void;
}

export interface UseVoiceRecorderResult {
  isRecording: boolean;
  elapsedMs: number;
  startHold: () => void;
  stopAndSend: () => void;
  cancelHold: () => void;
}

function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore individual track stop error
      }
    });
  } catch {
    // Ignore stream track iteration errors
  }
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Invalid FileReader audio result'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader audio failed'));
    reader.readAsDataURL(blob);
  });
}

function extractErrorMessage(err: unknown): string | undefined {
  if (!err) return undefined;
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message?: unknown }).message ?? '').trim();
    return msg || undefined;
  }
  return undefined;
}

/**
 * Safari iOS often throws NotSupportedError when audioBitsPerSecond is combined with mimeType
 * or when specific options are provided. Fall back gracefully across 3 tiers.
 */
function createSafeMediaRecorder(stream: MediaStream, selectedMime: string): MediaRecorder {
  // Tier 1: mimeType (if known) + target bitrate (24 kbps)
  try {
    const opts: MediaRecorderOptions = {
      audioBitsPerSecond: VOICE_AUDIO_BITRATE,
      ...(selectedMime ? { mimeType: selectedMime } : {}),
    };
    return new MediaRecorder(stream, opts);
  } catch {
    // Tier 2: mimeType only (no bitrate option)
    if (selectedMime) {
      try {
        return new MediaRecorder(stream, { mimeType: selectedMime });
      } catch {
        // Continue to Tier 3
      }
    }
    // Tier 3: bare default MediaRecorder(stream)
    return new MediaRecorder(stream);
  }
}

export function useVoiceRecorder({
  disabled = false,
  onRecorded,
  onTooShort,
  onMicReady,
  onError,
}: UseVoiceRecorderOptions): UseVoiceRecorderResult {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const isPressingRef = useRef(false);
  const cancelledRef = useRef(false);
  const autoStoppedMaxRef = useRef(false);
  const tooShortHandledRef = useRef(false);
  const sessionIdRef = useRef(0);
  const recordingStartTsRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const progressTimerRef = useRef<number | null>(null);
  const maxDurationTimerRef = useRef<number | null>(null);

  const callbacksRef = useRef({ onRecorded, onTooShort, onMicReady, onError });
  callbacksRef.current = { onRecorded, onTooShort, onMicReady, onError };

  const clearTimers = useCallback(() => {
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    if (maxDurationTimerRef.current !== null) {
      window.clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
  }, []);

  const cleanupHardware = useCallback(() => {
    clearTimers();
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
  }, [clearTimers]);

  const cancelHold = useCallback(() => {
    isPressingRef.current = false;
    cancelledRef.current = true;
    autoStoppedMaxRef.current = false;
    sessionIdRef.current += 1;

    const activeRecorder = recorderRef.current;
    clearTimers();
    if (activeRecorder && activeRecorder.state !== 'inactive') {
      try {
        activeRecorder.stop();
      } catch {
        cleanupHardware();
      }
    } else {
      cleanupHardware();
    }

    setIsRecording(false);
    setElapsedMs(0);
  }, [cleanupHardware, clearTimers]);

  const stopAndSend = useCallback(() => {
    if (!isPressingRef.current) return;
    isPressingRef.current = false;

    const activeRecorder = recorderRef.current;
    if (activeRecorder && activeRecorder.state !== 'inactive') {
      clearTimers();
      try {
        activeRecorder.stop();
      } catch (err) {
        cleanupHardware();
        setIsRecording(false);
        setElapsedMs(0);
        callbacksRef.current.onError('failed', extractErrorMessage(err));
      }
      return;
    }

    // Released while getUserMedia() permission popup was still awaiting user choice;
    // the .then() handler will clean up the stream and fire onMicReady().
    setIsRecording(false);
    setElapsedMs(0);
  }, [cleanupHardware, clearTimers]);

  const startHold = useCallback(() => {
    if (disabled || isPressingRef.current || isRecording) return;

    if (
      typeof window === 'undefined' ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      callbacksRef.current.onError('unsupported');
      return;
    }

    isPressingRef.current = true;
    cancelledRef.current = false;
    autoStoppedMaxRef.current = false;
    tooShortHandledRef.current = false;
    sessionIdRef.current += 1;
    const currentSessionId = sessionIdRef.current;

    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        // Finger was lifted while waiting for iOS mic permission prompt
        if (
          !isPressingRef.current ||
          cancelledRef.current ||
          sessionIdRef.current !== currentSessionId
        ) {
          stopMediaStream(stream);
          setIsRecording(false);
          setElapsedMs(0);
          if (!cancelledRef.current && sessionIdRef.current === currentSessionId) {
            if (callbacksRef.current.onMicReady) {
              callbacksRef.current.onMicReady();
            } else if (!tooShortHandledRef.current) {
              tooShortHandledRef.current = true;
              callbacksRef.current.onTooShort();
            }
          }
          return;
        }

        streamRef.current = stream;
        chunksRef.current = [];

        const selectedMime = selectSupportedAudioMimeType((mime) =>
          typeof MediaRecorder.isTypeSupported === 'function'
            ? MediaRecorder.isTypeSupported(mime)
            : false
        );

        let recorder: MediaRecorder;
        try {
          recorder = createSafeMediaRecorder(stream, selectedMime);
        } catch (err) {
          stopMediaStream(stream);
          streamRef.current = null;
          isPressingRef.current = false;
          callbacksRef.current.onError('unsupported', extractErrorMessage(err));
          return;
        }

        recorderRef.current = recorder;
        recordingStartTsRef.current = Date.now();

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onerror = (event: Event) => {
          isPressingRef.current = false;
          cleanupHardware();
          setIsRecording(false);
          setElapsedMs(0);
          if (!cancelledRef.current) {
            const eventErr =
              event && 'error' in event ? (event as { error?: unknown }).error : undefined;
            callbacksRef.current.onError('failed', extractErrorMessage(eventErr));
          }
        };

        recorder.onstop = () => {
          const wasCancelled = cancelledRef.current;
          const hitMaxLimit = autoStoppedMaxRef.current;
          const rawElapsed = hitMaxLimit
            ? VOICE_MAX_DURATION_MS
            : Math.max(0, Date.now() - recordingStartTsRef.current);
          const recordedChunks = [...chunksRef.current];
          const rawMime = recorder.mimeType || selectedMime || '';
          const normalizedMime = normalizeAudioBlobMimeType(rawMime);

          cleanupHardware();
          setIsRecording(false);
          setElapsedMs(0);

          if (wasCancelled) return;

          if (rawElapsed < VOICE_MIN_DURATION_MS) {
            if (!tooShortHandledRef.current) {
              tooShortHandledRef.current = true;
              callbacksRef.current.onTooShort();
            }
            return;
          }

          if (recordedChunks.length === 0) {
            callbacksRef.current.onError('empty');
            return;
          }

          const rawBlob = new Blob(recordedChunks, { type: normalizedMime });
          if (rawBlob.size <= 0) {
            callbacksRef.current.onError('empty');
            return;
          }

          if (rawBlob.size > VOICE_MAX_BLOB_BYTES) {
            callbacksRef.current.onError('too_large');
            return;
          }

          void readBlobAsDataUrl(rawBlob)
            .then((rawDataUrl) => {
              const normalizedUrl = normalizeAudioDataUrlPrefix(rawDataUrl);
              if (normalizedUrl.length > VOICE_MAX_DATA_URL_LENGTH) {
                callbacksRef.current.onError('too_large');
                return;
              }
              const safeUrl = sanitizeAudioDataUrl(normalizedUrl, VOICE_MAX_DATA_URL_LENGTH);
              if (!safeUrl) {
                callbacksRef.current.onError(
                  'failed',
                  rawMime ? `Format ${rawMime}` : undefined
                );
                return;
              }
              const clampedDuration = Math.min(
                VOICE_MAX_DURATION_MS,
                Math.max(VOICE_MIN_DURATION_MS, Math.round(rawElapsed))
              );
              callbacksRef.current.onRecorded(safeUrl, clampedDuration);
            })
            .catch((err) => {
              callbacksRef.current.onError('failed', extractErrorMessage(err));
            });
        };

        try {
          // 250ms timeslice ensures iOS Safari flushes ondataavailable chunks regularly
          recorder.start(250);
        } catch {
          try {
            recorder.start();
          } catch (err) {
            cleanupHardware();
            isPressingRef.current = false;
            callbacksRef.current.onError('failed', extractErrorMessage(err));
            return;
          }
        }

        setIsRecording(true);
        setElapsedMs(0);

        progressTimerRef.current = window.setInterval(() => {
          const elapsed = Math.min(
            VOICE_MAX_DURATION_MS,
            Math.max(0, Date.now() - recordingStartTsRef.current)
          );
          setElapsedMs(elapsed);
        }, 80);

        maxDurationTimerRef.current = window.setTimeout(() => {
          autoStoppedMaxRef.current = true;
          setElapsedMs(VOICE_MAX_DURATION_MS);
          stopAndSend();
        }, VOICE_MAX_DURATION_MS);
      })
      .catch((err: unknown) => {
        isPressingRef.current = false;
        cleanupHardware();
        setIsRecording(false);
        setElapsedMs(0);
        if (cancelledRef.current) return;

        const errName =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name?: unknown }).name ?? '')
            : '';
        if (
          errName === 'NotAllowedError' ||
          errName === 'PermissionDeniedError' ||
          errName === 'SecurityError'
        ) {
          callbacksRef.current.onError('permission_denied');
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          callbacksRef.current.onError('unsupported');
        } else {
          callbacksRef.current.onError('failed', extractErrorMessage(err));
        }
      });
  }, [cleanupHardware, disabled, isRecording, stopAndSend]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      isPressingRef.current = false;
      const activeRecorder = recorderRef.current;
      clearTimers();
      if (activeRecorder && activeRecorder.state !== 'inactive') {
        try {
          activeRecorder.stop();
        } catch {
          // Ignore unmount stop errors
        }
      }
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      recorderRef.current = null;
    };
  }, [clearTimers]);

  return {
    isRecording,
    elapsedMs,
    startHold,
    stopAndSend,
    cancelHold,
  };
}
