import { useCallback, useEffect, useRef, useState } from 'react';
import {
  sanitizeAudioDataUrl,
  selectSupportedAudioMimeType,
  VOICE_AUDIO_BITRATE,
  VOICE_MAX_DATA_URL_LENGTH,
  VOICE_MAX_DURATION_MS,
  VOICE_MIN_DURATION_MS,
} from '../game/multiplayerLogic';

export type VoiceRecorderErrorReason = 'permission_denied' | 'unsupported' | 'too_large' | 'failed';

interface UseVoiceRecorderOptions {
  disabled?: boolean;
  onRecorded: (audioDataUrl: string, durationMs: number) => void;
  onTooShort: () => void;
  onError: (reason: VoiceRecorderErrorReason) => void;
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

export function useVoiceRecorder({
  disabled = false,
  onRecorded,
  onTooShort,
  onError,
}: UseVoiceRecorderOptions): UseVoiceRecorderResult {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const isHoldingRef = useRef(false);
  const cancelledRef = useRef(false);
  const autoStoppedMaxRef = useRef(false);
  const tooShortHandledRef = useRef(false);
  const sessionIdRef = useRef(0);
  const holdStartTsRef = useRef(0);
  const recordingStartTsRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const progressTimerRef = useRef<number | null>(null);
  const maxDurationTimerRef = useRef<number | null>(null);

  const callbacksRef = useRef({ onRecorded, onTooShort, onError });
  callbacksRef.current = { onRecorded, onTooShort, onError };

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
    isHoldingRef.current = false;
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
    if (!isHoldingRef.current) return;
    isHoldingRef.current = false;

    const activeRecorder = recorderRef.current;
    if (activeRecorder && activeRecorder.state !== 'inactive') {
      clearTimers();
      try {
        activeRecorder.stop();
      } catch {
        cleanupHardware();
        setIsRecording(false);
        setElapsedMs(0);
      }
      return;
    }

    // Released while getUserMedia() was still awaiting permission/stream
    const heldMs = Date.now() - holdStartTsRef.current;
    if (!cancelledRef.current && heldMs < VOICE_MIN_DURATION_MS && !tooShortHandledRef.current) {
      tooShortHandledRef.current = true;
      callbacksRef.current.onTooShort();
    }
    setIsRecording(false);
    setElapsedMs(0);
  }, [cleanupHardware, clearTimers]);

  const startHold = useCallback(() => {
    if (disabled || isHoldingRef.current || isRecording) return;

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

    isHoldingRef.current = true;
    cancelledRef.current = false;
    autoStoppedMaxRef.current = false;
    tooShortHandledRef.current = false;
    holdStartTsRef.current = Date.now();
    sessionIdRef.current += 1;
    const currentSessionId = sessionIdRef.current;

    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (
          !isHoldingRef.current ||
          cancelledRef.current ||
          sessionIdRef.current !== currentSessionId
        ) {
          stopMediaStream(stream);
          const heldMs = Date.now() - holdStartTsRef.current;
          if (
            !cancelledRef.current &&
            heldMs < VOICE_MIN_DURATION_MS &&
            !tooShortHandledRef.current
          ) {
            tooShortHandledRef.current = true;
            callbacksRef.current.onTooShort();
          }
          setIsRecording(false);
          setElapsedMs(0);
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
          const options: MediaRecorderOptions = {
            audioBitsPerSecond: VOICE_AUDIO_BITRATE,
            ...(selectedMime ? { mimeType: selectedMime } : {}),
          };
          recorder = new MediaRecorder(stream, options);
        } catch {
          try {
            recorder = new MediaRecorder(stream);
          } catch {
            stopMediaStream(stream);
            streamRef.current = null;
            isHoldingRef.current = false;
            callbacksRef.current.onError('unsupported');
            return;
          }
        }

        recorderRef.current = recorder;
        recordingStartTsRef.current = Date.now();

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onerror = () => {
          isHoldingRef.current = false;
          cleanupHardware();
          setIsRecording(false);
          setElapsedMs(0);
          if (!cancelledRef.current) {
            callbacksRef.current.onError('failed');
          }
        };

        recorder.onstop = () => {
          const wasCancelled = cancelledRef.current;
          const hitMaxLimit = autoStoppedMaxRef.current;
          const rawElapsed = hitMaxLimit
            ? VOICE_MAX_DURATION_MS
            : Math.max(0, Date.now() - recordingStartTsRef.current);
          const recordedChunks = [...chunksRef.current];
          const blobType = recorder.mimeType || selectedMime || 'audio/webm';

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
            callbacksRef.current.onError('failed');
            return;
          }

          const audioBlob = new Blob(recordedChunks, { type: blobType });
          if (audioBlob.size <= 0) {
            callbacksRef.current.onError('failed');
            return;
          }

          void readBlobAsDataUrl(audioBlob)
            .then((rawDataUrl) => {
              const safeUrl = sanitizeAudioDataUrl(rawDataUrl, VOICE_MAX_DATA_URL_LENGTH);
              if (!safeUrl) {
                callbacksRef.current.onError(
                  rawDataUrl.length > VOICE_MAX_DATA_URL_LENGTH ? 'too_large' : 'failed'
                );
                return;
              }
              const clampedDuration = Math.min(
                VOICE_MAX_DURATION_MS,
                Math.max(VOICE_MIN_DURATION_MS, Math.round(rawElapsed))
              );
              callbacksRef.current.onRecorded(safeUrl, clampedDuration);
            })
            .catch(() => {
              callbacksRef.current.onError('failed');
            });
        };

        try {
          recorder.start(250);
        } catch {
          try {
            recorder.start();
          } catch {
            cleanupHardware();
            isHoldingRef.current = false;
            callbacksRef.current.onError('failed');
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
        isHoldingRef.current = false;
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
          callbacksRef.current.onError('permission_denied');
        }
      });
  }, [cleanupHardware, disabled, isRecording, stopAndSend]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      isHoldingRef.current = false;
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
