import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FlipVertical2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { buildMovePairs } from '../game/chessRules';
import {
  buildReplayFrame,
  formatShortHistoryDate,
  getEffectivePgn,
  type MatchHistoryRecord,
} from '../game/matchHistory';
import { useLanguage } from '../i18n/LanguageContext';
import type { TranslationKey } from '../i18n/types';
import { ChessBoard } from './ChessBoard';
import { PlayerStrip } from './PlayerStrip';

interface MatchReplayScreenProps {
  record: MatchHistoryRecord;
  onClose: () => void;
}

const AUTO_PLAY_INTERVAL_MS = 900;

export function MatchReplayScreen({ record, onClose }: MatchReplayScreenProps) {
  const { lang, t } = useLanguage();
  const [stepIndex, setStepIndex] = useState(0);
  const [flipped, setFlipped] = useState(record.playerColor === 'b');
  const [isPlaying, setIsPlaying] = useState(false);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);

  const totalSteps = record.movesSan.length;

  const frame = useMemo(
    () => buildReplayFrame(record.movesSan, stepIndex, flipped),
    [record.movesSan, stepIndex, flipped]
  );

  const movePairs = useMemo(
    () => buildMovePairs(record.movesSan),
    [record.movesSan]
  );

  // Stop auto-play cleanly when reaching the final move
  useEffect(() => {
    if (!isPlaying) return;
    if (stepIndex >= totalSteps) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= totalSteps) {
          setIsPlaying(false);
          return prev;
        }
        const next = prev + 1;
        if (next >= totalSteps) {
          setIsPlaying(false);
        }
        return next;
      });
    }, AUTO_PLAY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, stepIndex, totalSteps]);

  const jumpTo = useCallback(
    (target: number) => {
      setIsPlaying(false);
      setStepIndex(Math.min(totalSteps, Math.max(0, target)));
    },
    [totalSteps]
  );

  const handleTogglePlay = useCallback(() => {
    if (totalSteps === 0) return;
    setIsPlaying((prev) => {
      if (!prev && stepIndex >= totalSteps) {
        setStepIndex(0);
      }
      return !prev;
    });
  }, [stepIndex, totalSteps]);

  // Keyboard shortcuts for crisp desktop review
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        jumpTo(stepIndex - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        jumpTo(stepIndex + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        jumpTo(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        jumpTo(totalSteps);
      } else if (e.key === ' ') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'f' || e.key === 'F') {
        setFlipped((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, jumpTo, stepIndex, totalSteps]);

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
    window.setTimeout(() => setToast(null), 2200);
  }, []);

  const handleCopyPgn = useCallback(async () => {
    const pgn = getEffectivePgn(record);
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(pgn);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = pgn;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedPgn(true);
      showToast(t('replay.pgnCopiedToast'), false);
      window.setTimeout(() => setCopiedPgn(false), 2000);
    } else {
      showToast(t('replay.pgnCopyFailed'), true);
    }
  }, [record, showToast, t]);

  const whiteAdvantage = Math.max(0, frame.capturedSummary.materialDiff);
  const blackAdvantage = Math.max(0, -frame.capturedSummary.materialDiff);
  const topColor: 'w' | 'b' = flipped ? 'w' : 'b';
  const bottomColor: 'w' | 'b' = flipped ? 'b' : 'w';

  const renderStrip = (side: 'w' | 'b') => {
    const isWhite = side === 'w';
    return (
      <PlayerStrip
        color={side}
        label={isWhite ? record.whiteName : record.blackName}
        capturedPieces={
          isWhite ? frame.capturedSummary.byWhite : frame.capturedSummary.byBlack
        }
        advantage={isWhite ? whiteAdvantage : blackAdvantage}
        isActive={frame.turn === side && stepIndex < totalSteps}
        isInCheck={frame.inCheck && frame.turn === side}
        isWinner={false}
      />
    );
  };

  const resultLabel = t(`history.result.${record.result}` as TranslationKey);
  const modeLabel = t(`history.mode.${record.mode}` as TranslationKey);
  const resultClass =
    record.result === 'win'
      ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200'
      : record.result === 'loss'
        ? 'bg-rose-500/18 border-rose-400/40 text-rose-200'
        : 'bg-slate-200/15 border-white/20 text-slate-200';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('replay.ariaLabel')}
      data-testid="match-replay-screen"
      className="fixed inset-0 z-50 flex flex-col bg-[#0d1424] overflow-y-auto overflow-x-hidden"
    >
      {/* Ambient radial backdrop glow */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[320px] rounded-full bg-sky-500/12 blur-[120px]" />
        <div className="absolute bottom-0 right-[-60px] w-[360px] h-[260px] rounded-full bg-amber-400/8 blur-[110px]" />
      </div>

      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 safe-area-top pb-2.5 px-3 sm:px-6 backdrop-blur-xl bg-white/[0.06] border-b border-white/10">
        <div className="max-w-5xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex items-center justify-start">
            <button
              type="button"
              data-testid="replay-close-btn"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/16 border border-white/15 px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium text-white transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 -ml-1 shrink-0" />
              <span>{t('replay.backBtn')}</span>
            </button>
          </div>

          <h1 className="font-display font-bold text-sm sm:text-base tracking-tight text-white whitespace-nowrap text-center">
            {t('replay.title')}
          </h1>

          <div className="flex items-center justify-end">
            <button
              type="button"
              data-testid="replay-copy-pgn-btn"
              onClick={() => void handleCopyPgn()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/16 border border-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              {copiedPgn ? (
                <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              )}
              <span>{t('replay.copyPgnBtn')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Layout */}
      <main className="relative z-10 flex-1 w-full px-3 sm:px-6 py-4 sm:py-5 safe-area-bottom">
        <div className="max-w-5xl mx-auto flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4 lg:gap-6">
          {/* Board + Player Video Controls Column */}
          <section className="w-full max-w-[min(95vw,calc(100dvh-320px),560px)] lg:max-w-[min(calc(100dvh-345px),540px)] flex flex-col gap-2 sm:gap-2.5 shrink-0">
            {renderStrip(topColor)}

            <ChessBoard
              cells={frame.cells}
              flipped={flipped}
              selectedSquare={null}
              legalTargets={[]}
              lastMove={frame.lastMove}
              checkKingSquare={frame.checkKingSquare}
              activeSlide={null}
              impactFlashSquare={null}
              impactEvent={null}
              interactive={false}
              onSquareClick={() => {}}
            />

            {renderStrip(bottomColor)}

            {/* Video-Player Style Controls */}
            <div className="rounded-2xl backdrop-blur-md bg-white/[0.07] border border-white/12 p-2.5 shadow-lg space-y-2">
              <div className="flex items-center justify-between px-1.5 text-xs">
                <span
                  data-testid="replay-step-counter"
                  className="font-mono font-bold text-amber-300 tabular-nums"
                >
                  {t('replay.stepCounter', { step: stepIndex, total: totalSteps })}
                </span>
                <span className="font-mono text-slate-300/85 truncate max-w-[55%]">
                  {frame.moveSan
                    ? `${Math.ceil(stepIndex / 2)}.${stepIndex % 2 === 0 ? '..' : ''} ${frame.moveSan}`
                    : t('replay.startPos')}
                </span>
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                <button
                  type="button"
                  data-testid="replay-first-btn"
                  aria-label={t('replay.firstAria')}
                  disabled={stepIndex <= 0}
                  onClick={() => jumpTo(0)}
                  className="flex items-center justify-center py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-white disabled:opacity-35 disabled:cursor-not-allowed transition-all active:scale-[0.96] cursor-pointer"
                >
                  <SkipBack className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  data-testid="replay-prev-btn"
                  aria-label={t('replay.prevAria')}
                  disabled={stepIndex <= 0}
                  onClick={() => jumpTo(stepIndex - 1)}
                  className="flex items-center justify-center py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-white disabled:opacity-35 disabled:cursor-not-allowed transition-all active:scale-[0.96] cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  data-testid="replay-play-btn"
                  aria-label={isPlaying ? t('replay.pauseAria') : t('replay.playAria')}
                  disabled={totalSteps === 0}
                  onClick={handleTogglePlay}
                  className="flex items-center justify-center py-2.5 rounded-xl bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_6px_18px_-6px_rgba(245,185,66,0.6)] disabled:opacity-35 disabled:cursor-not-allowed transition-all active:scale-[0.96] cursor-pointer"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  data-testid="replay-next-btn"
                  aria-label={t('replay.nextAria')}
                  disabled={stepIndex >= totalSteps}
                  onClick={() => jumpTo(stepIndex + 1)}
                  className="flex items-center justify-center py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-white disabled:opacity-35 disabled:cursor-not-allowed transition-all active:scale-[0.96] cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  data-testid="replay-last-btn"
                  aria-label={t('replay.lastAria')}
                  disabled={stepIndex >= totalSteps}
                  onClick={() => jumpTo(totalSteps)}
                  className="flex items-center justify-center py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-white disabled:opacity-35 disabled:cursor-not-allowed transition-all active:scale-[0.96] cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  data-testid="replay-flip-btn"
                  aria-label={t('replay.flipAria')}
                  title={t('replay.flipLabel')}
                  onClick={() => setFlipped((v) => !v)}
                  className="flex items-center justify-center py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-slate-100 transition-all active:scale-[0.96] cursor-pointer"
                >
                  <FlipVertical2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>

          {/* Compact Clickable Move Notation Panel */}
          <aside className="w-full max-w-[min(95vw,580px)] lg:w-[300px] lg:max-h-[min(calc(100dvh-110px),680px)] flex flex-col rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/12 p-4 shadow-lg">
            <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-white/10">
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${resultClass}`}
              >
                {resultLabel}
              </span>
              <span className="inline-flex items-center rounded-full bg-white/[0.08] border border-white/12 px-2 py-0.5 text-[10px] font-medium text-slate-200">
                {modeLabel}
              </span>
              <span className="text-[11px] font-mono text-slate-400 ml-auto tabular-nums">
                {formatShortHistoryDate(record.dateIso, lang)}
              </span>
            </div>

            <div className="py-2.5">
              <h2 className="font-display font-bold text-sm text-white">
                {t('replay.movesTitle')}
              </h2>
              <p className="text-[11px] text-slate-300/75 mt-0.5">
                {t('replay.movesHint')}
              </p>
            </div>

            <div className="flex-1 min-h-[160px] max-h-[260px] lg:max-h-none overflow-y-auto arena-scroll pr-1">
              {movePairs.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  {t('replay.noMoves')}
                </p>
              ) : (
                <ol className="space-y-1 font-mono text-xs tabular-nums">
                  {movePairs.map((pair) => {
                    const whitePly = (pair.moveNumber - 1) * 2 + 1;
                    const blackPly = whitePly + 1;
                    const whiteActive = stepIndex === whitePly;
                    const blackActive = stepIndex === blackPly;
                    return (
                      <li
                        key={pair.moveNumber}
                        className="grid grid-cols-[2rem_1fr_1fr] items-center gap-1"
                      >
                        <span className="text-slate-400 text-[11px] pl-1">
                          {pair.moveNumber}.
                        </span>
                        <button
                          type="button"
                          data-testid={`replay-move-${whitePly}`}
                          onClick={() => jumpTo(whitePly)}
                          className={`text-left px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                            whiteActive
                              ? 'bg-amber-400/28 border-amber-300/60 text-amber-100 font-bold'
                              : 'bg-white/[0.04] hover:bg-white/[0.1] border-transparent text-white font-semibold'
                          }`}
                        >
                          {pair.white}
                        </button>
                        {pair.black ? (
                          <button
                            type="button"
                            data-testid={`replay-move-${blackPly}`}
                            onClick={() => jumpTo(blackPly)}
                            className={`text-left px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                              blackActive
                                ? 'bg-amber-400/28 border-amber-300/60 text-amber-100 font-bold'
                                : 'bg-white/[0.04] hover:bg-white/[0.1] border-transparent text-slate-200 font-semibold'
                            }`}
                          >
                            {pair.black}
                          </button>
                        ) : (
                          <span />
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* Toast Notification for Copy PGN */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="replay-toast"
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] rounded-full backdrop-blur-xl border px-4 py-2 text-xs font-bold shadow-[0_12px_28px_-8px_rgba(0,0,0,0.7)] animate-modal-pop whitespace-nowrap ${
            toast.isError
              ? 'bg-rose-500/25 border-rose-300/50 text-rose-100'
              : 'bg-emerald-500/25 border-emerald-300/50 text-emerald-100'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
