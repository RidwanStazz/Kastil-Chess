import { ArrowRight, Crown, Handshake, Home, Loader2, MessageCircle, Play, RotateCcw, Star, TrendingUp, Undo2 } from 'lucide-react';
import { getNextStageId } from '../game/campaignConfig';
import { formatUnreadBadgeCount } from '../game/multiplayerLogic';
import { useLanguage } from '../i18n/LanguageContext';
import { getOutcomeTranslation } from '../i18n/i18nLogic';
import type { GameEndSnapshot } from '../types/chess';
import { MarkOneWatermark } from './MarkOneBrand';
import { RankBadge } from './RankBadge';

interface GameOverModalProps {
  snapshot: GameEndSnapshot;
  playerElo?: number;
  rematchState?: 'idle' | 'requested_by_me' | 'requested_by_opponent';
  rematchLoading?: boolean;
  onRequestRematch?: () => void;
  onOpenChat?: () => void;
  chatUnreadCount?: number;
  onReviewMatch?: () => void;
  onPlayAgain: () => void;
  onNextStage?: (nextStageId: number) => void;
  onBackToMenu: () => void;
  onBackToLobby?: () => void;
  onUndo: () => void;
}

export function GameOverModal({
  snapshot,
  playerElo,
  rematchState = 'idle',
  rematchLoading = false,
  onRequestRematch,
  onOpenChat,
  chatUnreadCount = 0,
  onReviewMatch,
  onPlayAgain,
  onNextStage,
  onBackToMenu,
  onBackToLobby,
  onUndo,
}: GameOverModalProps) {
  const { lang, t } = useLanguage();
  const isCampaign = snapshot.mode === 'ai' && Boolean(snapshot.stageId);
  const isOnline = snapshot.mode === 'online';
  const playerWonOnline = Boolean(
    isOnline && snapshot.winner && snapshot.winner === snapshot.playerColor
  );
  const playerLostOnline = Boolean(
    isOnline && snapshot.winner && snapshot.winner !== snapshot.playerColor
  );
  const playerWonCampaign = Boolean(isCampaign && snapshot.stageCleared);
  const nextStageId =
    isCampaign && snapshot.stageId ? getNextStageId(snapshot.stageId) : null;
  const isCheckmate = snapshot.outcome === 'checkmate';
  const isResign = snapshot.outcome === 'resign';

  const outcomeReason = getOutcomeTranslation(lang, snapshot.outcome, snapshot.winner);

  const titleText = playerWonCampaign
    ? t('gameover.stageCleared')
    : playerWonOnline
      ? t('gameover.win')
      : playerLostOnline
        ? t('gameover.loss')
        : isCampaign && snapshot.winner && snapshot.winner !== snapshot.playerColor
          ? t('gameover.loss')
          : isCheckmate
            ? t('gameover.checkmate')
            : isResign
              ? t('gameover.ended')
              : t('gameover.draw');

  const winnerColorLabel = t(snapshot.winner === 'w' ? 'common.white' : 'common.black');

  const subtitleText = playerWonCampaign
    ? snapshot.newlyUnlockedStageId
      ? t('gameover.subNextUnlocked', { name: snapshot.stageName ?? 'AI' })
      : t('gameover.subReclaimed', { name: snapshot.stageName ?? 'AI' })
    : isOnline
      ? snapshot.winner === null
        ? t('gameover.subOnlineDraw')
        : playerWonOnline
          ? t('gameover.subOnlineWin', { reason: outcomeReason })
          : t('gameover.subOnlineLoss', { reason: outcomeReason })
      : isCampaign && snapshot.winner && snapshot.winner !== snapshot.playerColor
        ? t('gameover.subAiWin', {
            name: snapshot.stageName ?? 'AI',
            reason: outcomeReason,
          })
        : isCheckmate
          ? t('gameover.subCheckmateWin', { color: winnerColorLabel })
          : outcomeReason.replace(/^(Seri|Draw) —\s*/i, '');

  const fullMoves = Math.ceil(snapshot.totalPlies / 2);
  const stars = snapshot.starsEarned ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t('gameover.ariaLabel')}
      data-testid="gameover-modal"
    >
      <div className="w-full max-w-sm rounded-3xl backdrop-blur-xl bg-[#162034]/88 border border-white/18 p-6 shadow-[0_32px_72px_-16px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.22)] text-center animate-modal-pop">
        <div
          className={`mx-auto flex items-center justify-center w-16 h-16 rounded-2xl mb-4 border shadow-inner ${
            playerWonCampaign || playerWonOnline || isCheckmate
              ? 'bg-gradient-to-br from-amber-400/28 to-amber-500/10 border-amber-300/40 text-amber-300'
              : 'bg-white/10 border-white/20 text-slate-200'
          }`}
        >
          {playerWonCampaign || playerWonOnline || isCheckmate ? (
            <Crown className="w-8 h-8" />
          ) : (
            <Handshake className="w-8 h-8" />
          )}
        </div>

        <h2 className="font-display font-bold text-2xl text-white tracking-tight">
          {titleText}
        </h2>
        <p className="text-sm text-slate-300/80 mt-1">{subtitleText}</p>

        {/* Stars earned on Campaign victory */}
        {playerWonCampaign && (
          <div
            className="flex items-center justify-center gap-2 mt-4"
            aria-label={t('gameover.starsEarnedAria', { stars })}
          >
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`w-7 h-7 ${
                  n <= stars
                    ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_10px_rgba(245,185,66,0.55)]'
                    : 'text-white/20'
                }`}
              />
            ))}
          </div>
        )}

        {/* ELO change pill */}
        {(isCampaign || isOnline) &&
          typeof snapshot.eloDelta === 'number' &&
          typeof snapshot.newElo === 'number' && (
          <div className="mt-3 flex justify-center">
            <span
              data-testid="gameover-elo-delta"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-mono font-bold tabular-nums ${
                snapshot.eloDelta > 0
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : snapshot.eloDelta < 0
                    ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                    : 'bg-white/10 border-white/15 text-slate-200'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>
                {snapshot.eloDelta > 0 ? `+${snapshot.eloDelta}` : snapshot.eloDelta} {t('common.elo')}
              </span>
              <span className="text-white/60">→</span>
              <span className="text-white">{snapshot.newElo}</span>
            </span>
          </div>
        )}

        {/* Glass metrics strip */}
        <div className="grid grid-cols-3 gap-2 mt-5 py-3 px-2 rounded-2xl bg-white/[0.06] border border-white/10">
          <div className="flex flex-col">
            <span className="font-display font-bold text-xl text-white tabular-nums">
              {fullMoves}
            </span>
            <span className="text-[11px] text-slate-300/75">{t('gameover.statMoves')}</span>
          </div>
          <div className="flex flex-col border-x border-white/10">
            <span className="font-display font-bold text-xl text-white tabular-nums">
              {snapshot.totalCaptures}
            </span>
            <span className="text-[11px] text-slate-300/75">{t('gameover.statCaptures')}</span>
          </div>
          <div className="flex flex-col">
            <span className="font-display font-bold text-xl text-amber-300 tabular-nums">
              {snapshot.materialDiff === 0
                ? '0'
                : `${snapshot.materialDiff > 0 ? '+' : ''}${snapshot.materialDiff}`}
            </span>
            <span className="text-[11px] text-slate-300/75">{t('gameover.statDiff')}</span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 mt-5">
          {playerWonCampaign && nextStageId !== null && onNextStage && (
            <button
              type="button"
              data-next-stage="true"
              onClick={() => onNextStage(nextStageId)}
              className="flex items-center justify-center gap-2 w-full py-3 px-5 rounded-full font-bold text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_10px_28px_-8px_rgba(245,185,66,0.6),inset_0_1px_0_rgba(255,255,255,0.6)] transition-all duration-200 active:scale-[0.98] cursor-pointer"
            >
              <span>{t('gameover.nextStage', { id: nextStageId })}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {isOnline && onRequestRematch ? (
            <>
              {rematchState === 'requested_by_opponent' && (
                <div
                  role="status"
                  data-testid="rematch-opponent-banner"
                  className="rounded-2xl bg-amber-400/16 border border-amber-300/45 px-3.5 py-2 text-xs font-bold text-amber-200 animate-pulse"
                >
                  {t('rematch.opponentBanner')}
                </div>
              )}

              <button
                type="button"
                data-testid="rematch-btn"
                disabled={rematchLoading || rematchState === 'requested_by_me'}
                onClick={onRequestRematch}
                className={`flex items-center justify-center gap-2 w-full py-3 px-5 rounded-full font-bold text-sm transition-all duration-200 active:scale-[0.98] disabled:opacity-75 disabled:cursor-not-allowed cursor-pointer ${
                  rematchState === 'requested_by_opponent'
                    ? 'bg-gradient-to-b from-amber-200 to-amber-400 text-slate-950 shadow-[0_0_26px_rgba(245,185,66,0.75)] ring-2 ring-amber-200/80'
                    : 'bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_10px_28px_-8px_rgba(245,185,66,0.55),inset_0_1px_0_rgba(255,255,255,0.6)]'
                }`}
              >
                {rematchLoading || rematchState === 'requested_by_me' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RotateCcw className="w-4 h-4" />
                )}
                <span>
                  {rematchState === 'requested_by_me'
                    ? t('rematch.waitingBtn')
                    : rematchState === 'requested_by_opponent'
                      ? t('rematch.acceptBtn')
                      : t('rematch.btn')}
                </span>
              </button>

              <div className={onOpenChat ? 'grid grid-cols-2 gap-2' : ''}>
                {onOpenChat && (
                  <button
                    type="button"
                    data-testid="gameover-open-chat-btn"
                    onClick={onOpenChat}
                    className="relative flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full font-semibold text-xs bg-white/[0.1] hover:bg-white/[0.16] border border-white/14 text-sky-200 transition-all duration-200 active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('chat.openFromResultBtn')}</span>
                    {formatUnreadBadgeCount(chatUnreadCount) && (
                      <span className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums leading-none">
                        {formatUnreadBadgeCount(chatUnreadCount)}
                      </span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onBackToLobby ?? onBackToMenu}
                  className="flex items-center justify-center gap-1.5 w-full py-2.5 px-3 rounded-full font-medium text-xs bg-white/[0.08] border border-white/10 text-slate-200 hover:bg-white/14 transition-all duration-200 active:scale-[0.98] cursor-pointer whitespace-nowrap"
                >
                  <Home className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('gameover.backToLobby')}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                data-start="true"
                onClick={onPlayAgain}
                className={`flex items-center justify-center gap-2 w-full py-3 px-5 rounded-full font-bold text-sm transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                  playerWonCampaign && nextStageId !== null
                    ? 'bg-white/12 text-white border border-white/15 hover:bg-white/18'
                    : 'bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_10px_28px_-8px_rgba(245,185,66,0.55),inset_0_1px_0_rgba(255,255,255,0.6)]'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isOnline ? t('gameover.playAgainOnline') : t('gameover.playAgain')}</span>
              </button>

              {isOnline ? (
                <button
                  type="button"
                  onClick={onBackToLobby ?? onBackToMenu}
                  className="flex items-center justify-center gap-1.5 w-full py-2.5 px-3 rounded-full font-medium text-xs bg-white/[0.08] border border-white/10 text-slate-200 hover:bg-white/14 transition-all duration-200 active:scale-[0.98] cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>{t('gameover.backToLobby')}</span>
                </button>
              ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onUndo}
                disabled={isResign || snapshot.outcome === 'timeout'}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full font-medium text-xs bg-white/[0.08] border border-white/10 text-slate-200 hover:bg-white/14 disabled:opacity-35 disabled:cursor-not-allowed transition-all duration-200 active:scale-[0.98] cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{t('arena.undo')}</span>
              </button>
              <button
                type="button"
                onClick={onBackToMenu}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full font-medium text-xs bg-white/[0.08] border border-white/10 text-slate-200 hover:bg-white/14 transition-all duration-200 active:scale-[0.98] cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>{t('gameover.backToMenu')}</span>
              </button>
            </div>
              )}
            </>
          )}
          {onReviewMatch && snapshot.totalPlies > 0 && (
            <button
              type="button"
              data-testid="gameover-review-btn"
              onClick={onReviewMatch}
              className="flex items-center justify-center gap-1.5 w-full py-2.5 px-3 rounded-full font-semibold text-xs bg-sky-500/15 hover:bg-sky-500/24 border border-sky-300/30 text-sky-100 transition-all duration-200 active:scale-[0.98] cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{t('gameover.reviewMatch')}</span>
            </button>
          )}
        </div>

        {(typeof snapshot.newElo === 'number' || typeof playerElo === 'number') && (
          <div className="mt-4 flex justify-center">
            <RankBadge elo={snapshot.newElo ?? playerElo ?? 800} size="md" />
          </div>
        )}

        <MarkOneWatermark />
      </div>
    </div>
  );
}
