import { Mic, X } from 'lucide-react';
import { formatVoiceSecondsDecimal } from '../game/multiplayerLogic';
import { useLanguage } from '../i18n/LanguageContext';

interface VoiceRecordingOverlayProps {
  visible: boolean;
  elapsedMs: number;
  onCancel: () => void;
}

const EQ_HEIGHTS = [10, 18, 24, 15, 21, 12];

export function VoiceRecordingOverlay({
  visible,
  elapsedMs,
  onCancel,
}: VoiceRecordingOverlayProps) {
  const { t } = useLanguage();
  if (!visible) return null;

  const secFormatted = formatVoiceSecondsDecimal(elapsedMs);
  const pct = Math.min(100, Math.max(4, (elapsedMs / 10_000) * 100));

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="voice-recording-overlay"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-[75] w-[calc(100%-24px)] max-w-sm rounded-3xl backdrop-blur-2xl bg-[#1a1323]/92 border border-rose-400/55 px-4 py-3 shadow-[0_20px_50px_-10px_rgba(244,63,94,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] animate-modal-pop"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-rose-500 to-amber-400 text-white shadow-[0_0_20px_rgba(244,63,94,0.65)] shrink-0">
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-rose-400/50 animate-ping"
            />
            <Mic className="relative w-4 h-4" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-white truncate">
                {t('voice.recordingLabel')}
              </span>
              <span
                data-testid="voice-recording-timer"
                className="text-xs font-mono font-bold text-amber-200 tabular-nums shrink-0"
              >
                {t('voice.timerCounter', { sec: secFormatted })}
              </span>
            </div>

            <div className="flex items-center gap-2 mt-1.5">
              {/* Animated Equalizer Bars */}
              <div aria-hidden="true" className="flex items-center gap-0.5 h-5">
                {EQ_HEIGHTS.map((h, idx) => (
                  <span
                    key={idx}
                    style={{
                      height: `${Math.max(6, Math.round(h * (0.65 + ((elapsedMs / 180 + idx) % 3) * 0.2)))}px`,
                    }}
                    className="w-1 rounded-full bg-gradient-to-t from-rose-400 to-amber-300 transition-all duration-100"
                  />
                ))}
              </div>

              <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden min-w-[80px]">
                <div
                  style={{ width: `${pct}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-rose-400 to-amber-300 transition-all duration-100"
                />
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          aria-label={t('voice.cancelAria')}
          data-testid="voice-recording-cancel-btn"
          className="inline-flex items-center gap-1 rounded-full bg-white/12 hover:bg-rose-500/30 border border-white/20 px-3 py-1.5 text-[11px] font-bold text-white transition-all active:scale-[0.95] shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>{t('voice.cancelBtn')}</span>
        </button>
      </div>
    </div>
  );
}
