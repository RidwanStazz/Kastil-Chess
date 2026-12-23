import { useEffect, useRef } from 'react';
import {
  Flag,
  FlipVertical2,
  Handshake,
  Loader2,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { getDifficultyTranslation } from '../i18n/i18nLogic';
import type { CampaignStageConfig, GameMode, MovePair, PieceColor } from '../types/chess';

interface MoveHistoryPanelProps {
  mode: GameMode;
  activeStage: CampaignStageConfig | null;
  roomCode?: string | null;
  isMyTurn?: boolean;
  aiThinking: boolean;
  turn: PieceColor;
  inCheck: boolean;
  isGameOver: boolean;
  statusText: string;
  movePairs: MovePair[];
  totalCaptures: number;
  canUndo: boolean;
  soundEnabled: boolean;
  onFlip: () => void;
  onUndo: () => void;
  onReset: () => void;
  onResign: () => void;
  onOfferDraw?: () => void;
  drawOfferPendingByMe?: boolean;
  onToggleSound: () => void;
}

export function MoveHistoryPanel({
  mode,
  activeStage,
  roomCode,
  isMyTurn = true,
  aiThinking,
  turn,
  inCheck,
  isGameOver,
  statusText,
  movePairs,
  totalCaptures,
  canUndo,
  soundEnabled,
  onFlip,
  onUndo,
  onReset,
  onResign,
  onOfferDraw,
  drawOfferPendingByMe = false,
  onToggleSound,
}: MoveHistoryPanelProps) {
  const { lang, t } = useLanguage();
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [movePairs.length, movePairs[movePairs.length - 1]?.black]);

  const modeLabel =
    mode === 'online'
      ? roomCode
        ? t('arena.roomTitle', { code: roomCode })
        : 'Online'
      : mode === 'ai' && activeStage
        ? `Stage ${activeStage.id} • ${getDifficultyTranslation(lang, activeStage.id)}`
        : t('menu.passPlayTitle');

  return (
    <aside
      aria-label={t('arena.panelAria')}
      className="hidden lg:flex flex-col w-[308px] xl:w-[328px] shrink-0 h-full max-h-[min(760px,calc(100dvh-6.2rem))] rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 shadow-xl ios-glass-card overflow-hidden"
    >
      {/* Top summary header */}
      <div className="px-5 py-4 border-b border-white/10">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h2 className="font-display font-bold text-lg tracking-tight text-white whitespace-nowrap truncate">
            {mode === 'online'
              ? t('arena.onlineDuel')
              : mode === 'ai' && activeStage
                ? `VS ${activeStage.name}`
                : t('app.name')}
          </h2>
          <span className="inline-flex items-center rounded-full bg-white/[0.08] border border-white/10 px-2.5 py-0.5 text-[11px] font-mono font-medium text-slate-200 whitespace-nowrap shrink-0">
            {modeLabel}
          </span>
        </div>

        <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-300/80">
          {aiThinking && !isGameOver ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {t('arena.aiThinking')}
            </span>
          ) : (
            <>
              <span
                className={
                  isGameOver
                    ? 'font-semibold text-amber-300'
                    : inCheck
                      ? 'font-semibold text-rose-300'
                      : 'text-amber-300 font-semibold'
                }
              >
                {statusText}
              </span>
              {!isGameOver && (
                <>
                  <span aria-hidden="true" className="text-white/25">
                    •
                  </span>
                  <span className="tabular-nums text-slate-300/80">
                    {mode === 'online'
                      ? isMyTurn
                        ? t('arena.yourTurn')
                        : t('arena.waitingOpponentTurn')
                      : turn === 'w'
                        ? t('arena.whiteTurn')
                        : t('arena.blackTurn')}
                  </span>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Scrollable algebraic notation list */}
      <div className="flex-1 min-h-0 flex flex-col px-4 py-3">
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-300/75 pb-2 border-b border-white/10">
          <span>{t('arena.moveHistory')}</span>
          <span className="tabular-nums font-mono">
            {t('arena.capturesCount', { count: totalCaptures })}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto arena-scroll mt-2 pr-1">
          {movePairs.length === 0 ? (
            <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium text-slate-300/85">{t('arena.noMovesTitle')}</p>
              <p className="text-xs text-slate-400 mt-1">
                {mode === 'ai' ? t('arena.noMovesAi') : t('arena.noMovesLocal')}
              </p>
            </div>
          ) : (
            <ol className="space-y-0.5 text-sm font-mono tabular-nums">
              {movePairs.map((pair, idx) => {
                const isLastRow = idx === movePairs.length - 1;
                return (
                  <li
                    key={pair.moveNumber}
                    className={`grid grid-cols-[2.25rem_1fr_1fr] items-center px-2.5 py-1.5 rounded-xl transition-colors duration-150 ${
                      isLastRow ? 'bg-white/10 border border-white/10' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="text-xs text-slate-400">{pair.moveNumber}.</span>
                    <span
                      className={`font-semibold ${
                        isLastRow && !pair.black ? 'text-amber-300' : 'text-white'
                      }`}
                    >
                      {pair.white}
                    </span>
                    <span
                      className={`font-semibold ${
                        isLastRow && pair.black ? 'text-amber-300' : 'text-slate-200'
                      }`}
                    >
                      {pair.black ?? ''}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          <div ref={scrollEndRef} />
        </div>
      </div>

      {/* Bottom frosted glass pill controls */}
      <div className="p-4 border-t border-white/10 bg-white/[0.03]">
        <div className="grid grid-cols-2 gap-2">
          {mode !== 'online' && (
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label={t('arena.undoAria')}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/12 disabled:opacity-35 disabled:cursor-not-allowed transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <Undo2 className="w-4 h-4 shrink-0" />
              <span>{t('arena.undo')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onFlip}
            aria-label={t('arena.flipAria')}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/12 transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            <FlipVertical2 className="w-4 h-4 shrink-0" />
            <span>{t('arena.flip')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? t('arena.soundOffAria') : t('arena.soundOnAria')}
            aria-pressed={soundEnabled}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-xs font-semibold border transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer ${
              soundEnabled
                ? 'bg-amber-400/18 text-amber-300 border-amber-300/35 hover:bg-amber-400/24'
                : 'bg-white/[0.06] text-slate-300/75 border-white/10 hover:bg-white/10'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 shrink-0" />
            )}
            <span>{soundEnabled ? t('arena.soundOn') : t('arena.soundOff')}</span>
          </button>

          {mode !== 'online' && (
            <button
              type="button"
              onClick={onReset}
              aria-label={t('arena.resetAria')}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-xs font-semibold bg-rose-500/16 text-rose-200 border border-rose-400/30 hover:bg-rose-500/24 transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>{t('arena.reset')}</span>
            </button>
          )}
        </div>

        {(mode === 'ai' || mode === 'online') && !isGameOver && (
          <div className={`mt-2.5 grid gap-2 ${mode === 'online' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {mode === 'online' && onOfferDraw && (
              <button
                type="button"
                onClick={onOfferDraw}
                disabled={drawOfferPendingByMe}
                aria-label={t('draw.offerAria')}
                data-testid="offer-draw-btn-desktop"
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full text-xs font-semibold text-amber-200 bg-amber-400/14 hover:bg-amber-400/22 border border-amber-300/35 disabled:opacity-60 disabled:cursor-not-allowed transition-all duration-200 active:scale-[0.98] cursor-pointer whitespace-nowrap"
              >
                <Handshake className="w-3.5 h-3.5 shrink-0" />
                <span>{drawOfferPendingByMe ? t('draw.waitingShort') : t('draw.offerBtn')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onResign}
              aria-label={t('arena.resignAria')}
              className="w-full flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full text-xs font-semibold text-rose-200 bg-rose-500/16 hover:bg-rose-500/24 border border-rose-400/30 transition-all duration-200 active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              <Flag className="w-3.5 h-3.5 shrink-0" />
              <span>{mode === 'online' ? t('arena.resignShort') : t('arena.resignFull')}</span>
            </button>
          </div>
        )}
        {mode === 'online' && !isGameOver && drawOfferPendingByMe && (
          <p className="mt-1.5 text-center text-[11px] font-medium text-amber-200/85">
            {t('draw.waitingResponse')}
          </p>
        )}

        <p className="mt-3 text-center text-[11px] text-slate-400">
          {mode === 'online' ? t('arena.shortcutsOnline') : t('arena.shortcutsLocal')}
        </p>
      </div>
    </aside>
  );
}
