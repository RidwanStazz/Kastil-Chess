import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Crown,
  Loader2,
  MessageCircle,
  Mic,
  Pause,
  Play,
  SmilePlus,
  Volume2,
} from 'lucide-react';
import {
  formatClockMs,
  formatUnreadBadgeCount,
  LOW_TIME_WARNING_MS,
  QUICK_EMOTE_OPTIONS,
} from '../game/multiplayerLogic';
import { useLanguage } from '../i18n/LanguageContext';
import type { AvatarId } from '../types/account';
import type { PieceColor, PieceType } from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';
import { PlayerAvatar } from './PlayerAvatar';
import { RankBadge } from './RankBadge';

interface PlayerStripProps {
  color: PieceColor;
  label: string;
  subtitle?: string;
  elo?: number;
  avatarUrl?: string;
  playerAvatarId?: AvatarId;
  capturedPieces: PieceType[];
  advantage: number;
  isActive: boolean;
  isInCheck: boolean;
  isWinner: boolean;
  isThinking?: boolean;
  activeStatusText?: string;
  clockMs?: number | null;
  showEmoteButton?: boolean;
  emoteCooldownActive?: boolean;
  emoteBubble?: { id: string; content: string } | null;
  onSendEmote?: (content: string) => void;
  showChatButton?: boolean;
  chatUnreadCount?: number;
  onOpenChat?: () => void;
  chatPreview?: { id: string; senderName: string; text: string } | null;
  onClickChatPreview?: () => void;
  showVoiceButton?: boolean;
  isRecordingVoice?: boolean;
  voiceCooldownActive?: boolean;
  onVoicePointerDown?: () => void;
  onVoicePointerUp?: () => void;
  onVoicePointerCancel?: () => void;
  voicePreview?: {
    id: string;
    senderName: string;
    durationMs: number;
    isPlaying: boolean;
    blockedAutoplay: boolean;
  } | null;
  onClickVoicePreviewPlay?: () => void;
}

export function PlayerStrip({
  color,
  label,
  subtitle,
  elo,
  avatarUrl,
  playerAvatarId,
  capturedPieces,
  advantage,
  isActive,
  isInCheck,
  isWinner,
  isThinking = false,
  activeStatusText,
  clockMs = null,
  showEmoteButton = false,
  emoteCooldownActive = false,
  emoteBubble = null,
  onSendEmote,
  showChatButton = false,
  chatUnreadCount = 0,
  onOpenChat,
  chatPreview = null,
  onClickChatPreview,
  showVoiceButton = false,
  isRecordingVoice = false,
  voiceCooldownActive = false,
  onVoicePointerDown,
  onVoicePointerUp,
  onVoicePointerCancel,
  voicePreview = null,
  onClickVoicePreviewPlay,
}: PlayerStripProps) {
  const { t } = useLanguage();
  const capturedColor: PieceColor = color === 'w' ? 'b' : 'w';
  const [imgError, setImgError] = useState(false);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const emoteBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!emoteOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (emoteBoxRef.current && !emoteBoxRef.current.contains(e.target as Node)) {
        setEmoteOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [emoteOpen]);

  const hasClock = typeof clockMs === 'number' && Number.isFinite(clockMs);
  const isLowTime = hasClock && isActive && clockMs < LOW_TIME_WARNING_MS;

  const localizedBubbleContent =
    emoteBubble?.content === 'Waduh!' || emoteBubble?.content === 'Oops!'
      ? t('emote.oopsText')
      : emoteBubble?.content;
  const unreadBadgeLabel = formatUnreadBadgeCount(chatUnreadCount);

  const hasFloatingOverlay = Boolean(
    chatPreview || voicePreview || emoteBubble || emoteOpen
  );

  return (
    <div
      data-testid={`player-strip-${color}`}
      className={`relative flex items-center justify-between gap-2.5 px-3 py-2 rounded-2xl backdrop-blur-md transition-all duration-200 ${
        hasFloatingOverlay ? 'z-[25]' : 'z-10'
      } ${
        isActive
          ? 'bg-white/[0.11] border border-amber-300/50 shadow-[0_8px_24px_-12px_rgba(245,185,66,0.35),inset_0_1px_0_rgba(255,255,255,0.2)]'
          : 'bg-white/[0.05] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
      }`}
    >
      {/* Floating Emote Speech Bubble */}
      {emoteBubble && localizedBubbleContent && (
        <div
          key={emoteBubble.id}
          role="status"
          aria-live="polite"
          data-testid={`emote-bubble-${color}`}
          className="pointer-events-none absolute -top-11 right-3 z-40 rounded-2xl backdrop-blur-xl bg-[#18243a]/95 border border-amber-300/55 px-3.5 py-1.5 text-sm font-bold text-white shadow-[0_14px_32px_-8px_rgba(0,0,0,0.75)] animate-emote-bubble whitespace-nowrap"
        >
          <span>{localizedBubbleContent}</span>
          <span
            aria-hidden="true"
            className="absolute -bottom-1.5 right-4 w-3 h-3 rotate-45 bg-[#18243a] border-r border-b border-amber-300/55"
          />
        </div>
      )}

      {/* Non-intrusive Floating Chat Preview Pill near Opponent Strip */}
      {chatPreview && !voicePreview && (
        <button
          key={chatPreview.id}
          type="button"
          onClick={onClickChatPreview ?? onOpenChat}
          aria-label={t('chat.previewAria', {
            name: chatPreview.senderName,
            text: chatPreview.text,
          })}
          data-testid="chat-floating-preview"
          className="absolute top-full left-3 mt-1.5 z-40 max-w-[calc(100%-24px)] sm:max-w-[300px] inline-flex items-center gap-2 rounded-full backdrop-blur-xl bg-[#162034]/88 hover:bg-[#1b2944]/95 border border-sky-300/45 px-3 py-1.5 text-left shadow-[0_12px_28px_-8px_rgba(0,0,0,0.75)] animate-modal-pop cursor-pointer"
        >
          <MessageCircle className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span className="text-[11px] font-bold text-amber-200 shrink-0 max-w-[78px] truncate">
            {chatPreview.senderName}:
          </span>
          <span className="text-[11px] text-slate-100 truncate">
            {chatPreview.text}
          </span>
        </button>
      )}

      {/* Floating Walkie-Talkie Incoming Voice Pill near Opponent Strip */}
      {voicePreview && (
        <div
          key={voicePreview.id}
          role={voicePreview.blockedAutoplay && !voicePreview.isPlaying ? 'button' : 'status'}
          tabIndex={voicePreview.blockedAutoplay && !voicePreview.isPlaying ? 0 : undefined}
          aria-live="polite"
          aria-label={t('voice.previewAria', {
            name: voicePreview.senderName,
            sec: Math.max(1, Math.round(voicePreview.durationMs / 1000)),
          })}
          data-testid="voice-floating-preview"
          onClick={
            voicePreview.blockedAutoplay && !voicePreview.isPlaying && onClickVoicePreviewPlay
              ? onClickVoicePreviewPlay
              : undefined
          }
          onKeyDown={
            voicePreview.blockedAutoplay && !voicePreview.isPlaying && onClickVoicePreviewPlay
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onClickVoicePreviewPlay();
                  }
                }
              : undefined
          }
          className={`absolute top-full left-3 mt-1.5 z-40 max-w-[calc(100%-24px)] sm:max-w-[340px] inline-flex items-center gap-2 rounded-full backdrop-blur-xl bg-[#18233a]/94 border border-amber-300/55 px-3 py-1.5 shadow-[0_14px_32px_-8px_rgba(0,0,0,0.82)] animate-modal-pop ${
            voicePreview.blockedAutoplay && !voicePreview.isPlaying
              ? 'cursor-pointer active:scale-[0.98] hover:border-amber-200/80'
              : ''
          }`}
        >
          <span className="inline-flex items-end gap-0.5 h-3.5 shrink-0" aria-hidden="true">
            <span
              className={`w-0.5 rounded-full bg-amber-300 ${
                voicePreview.isPlaying ? 'h-3.5 animate-pulse' : 'h-2'
              }`}
            />
            <span
              className={`w-0.5 rounded-full bg-sky-300 ${
                voicePreview.isPlaying ? 'h-2.5 animate-pulse' : 'h-3'
              }`}
            />
            <span
              className={`w-0.5 rounded-full bg-amber-300 ${
                voicePreview.isPlaying ? 'h-3.5 animate-pulse' : 'h-1.5'
              }`}
            />
          </span>

          <span className="text-[11px] font-semibold text-slate-100 whitespace-nowrap truncate">
            {voicePreview.blockedAutoplay && !voicePreview.isPlaying
              ? t('voice.newVoiceTapPlay')
              : t('voice.opponentSpeaking', {
                  sec: Math.max(1, Math.round(voicePreview.durationMs / 1000)),
                })}
          </span>

          {onClickVoicePreviewPlay && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClickVoicePreviewPlay();
              }}
              data-testid="voice-preview-play-btn"
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-all active:scale-[0.95] whitespace-nowrap shrink-0 cursor-pointer ${
                voicePreview.blockedAutoplay && !voicePreview.isPlaying
                  ? 'bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 shadow-[0_0_14px_rgba(245,185,66,0.45)]'
                  : 'bg-white/14 hover:bg-white/22 border border-white/20 text-amber-200'
              }`}
            >
              {voicePreview.blockedAutoplay && !voicePreview.isPlaying ? (
                <Play className="w-3 h-3 fill-slate-950" />
              ) : voicePreview.isPlaying ? (
                <>
                  <Pause className="w-3 h-3" />
                  <Volume2 className="w-3 h-3" />
                </>
              ) : (
                <Play className="w-3 h-3" />
              )}
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {avatarUrl && !imgError ? (
          <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 bg-slate-900 border border-white/15 shadow-inner">
            <img
              src={avatarUrl}
              alt={label}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover object-top"
            />
          </div>
        ) : playerAvatarId ? (
          <PlayerAvatar avatarId={playerAvatarId} size="sm" />
        ) : (
          <div
            className={`flex items-center justify-center w-10 h-10 rounded-xl shrink-0 border shadow-inner ${
              color === 'w'
                ? 'bg-white/15 border-white/25'
                : 'bg-slate-950/60 border-white/15'
            }`}
          >
            <ChessPieceSvg type="k" color={color} className="w-6 h-6" />
          </div>
        )}

        <div className="flex flex-col min-w-0 leading-tight">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`font-display font-bold text-sm sm:text-[15px] tracking-tight text-white whitespace-nowrap truncate ${
                showVoiceButton || showChatButton || showEmoteButton
                  ? 'max-w-[105px] sm:max-w-[190px]'
                  : 'max-w-[140px] sm:max-w-[200px]'
              }`}
            >
              {label}
            </span>

            {subtitle && (
              <span className="hidden xs:inline-flex sm:inline-flex rounded-full bg-white/10 border border-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-200 whitespace-nowrap tabular-nums">
                {subtitle}
              </span>
            )}

            {typeof elo === 'number' && Number.isFinite(elo) && (
              <RankBadge elo={elo} size="sm" />
            )}

            {isWinner && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/35 px-2 py-0.5 text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                <Crown className="w-3 h-3" />
                {t('arena.wonBadge')}
              </span>
            )}

            {!isWinner && isInCheck && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-400/40 px-2 py-0.5 text-[11px] font-semibold text-rose-300 whitespace-nowrap">
                <AlertTriangle className="w-3 h-3" />
                {t('arena.check')}
              </span>
            )}

            {!isWinner && !isInCheck && isThinking && (
              <span
                data-testid="ai-thinking-indicator"
                className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-300/30 px-2 py-0.5 text-[11px] font-medium text-amber-300 whitespace-nowrap"
              >
                <Loader2 className="w-3 h-3 animate-spin" />
                {t('arena.aiThinking')}
              </span>
            )}

            {!isWinner && !isInCheck && !isThinking && isActive && !hasClock && (
              <span className="text-xs font-semibold text-amber-300 whitespace-nowrap">
                • {activeStatusText ?? t('arena.turnBadge')}
              </span>
            )}
          </div>

          {/* Captured pieces row & material advantage badge */}
          <div
            data-testid={`captured-pieces-${color}`}
            className="flex items-center gap-1.5 min-h-[22px] mt-1 overflow-hidden"
          >
            {capturedPieces.length === 0 ? (
              <span className="text-[11px] text-slate-400/90 whitespace-nowrap">
                {t('arena.noCaptures')}
              </span>
            ) : (
              <div className="inline-flex items-center -space-x-1 rounded-full bg-white/[0.06] border border-white/10 px-1.5 py-0.5 max-w-full overflow-hidden">
                {capturedPieces.map((pt, idx) => (
                  <span
                    key={`${pt}-${idx}`}
                    data-piece={pt}
                    className={`w-[18px] h-[18px] shrink-0 ${
                      capturedColor === 'b'
                        ? 'drop-shadow-[0_0_2px_rgba(226,232,240,0.65)]'
                        : 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]'
                    }`}
                  >
                    <ChessPieceSvg type={pt} color={capturedColor} className="w-full h-full" />
                  </span>
                ))}
              </div>
            )}
            {advantage > 0 && (
              <span
                data-testid={`material-adv-${color}`}
                className="inline-flex items-center rounded-full bg-amber-400/18 border border-amber-300/35 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300 tabular-nums whitespace-nowrap shrink-0"
              >
                +{advantage}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right-side Walkie-Talkie Mic, Live Chat Button, Quick Emote & Digital Chess Clock */}
      {(showVoiceButton || showEmoteButton || showChatButton || hasClock) && (
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {showVoiceButton && onVoicePointerDown && onVoicePointerUp && onVoicePointerCancel && (
            <button
              type="button"
              disabled={voiceCooldownActive && !isRecordingVoice}
              onPointerDown={(e) => {
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Fallback without pointer capture
                }
                onVoicePointerDown();
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // Fallback without pointer capture
                }
                onVoicePointerUp();
              }}
              onPointerCancel={() => onVoicePointerCancel()}
              onContextMenu={(e) => e.preventDefault()}
              aria-label={t('voice.holdAria')}
              title={t('voice.holdToTalkBtn')}
              data-testid="arena-voice-ptt-btn"
              style={{
                WebkitTouchCallout: 'none',
                WebkitUserSelect: 'none',
                userSelect: 'none',
                touchAction: 'none',
              }}
              className={`touch-none select-none inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl border transition-all duration-150 cursor-pointer ${
                isRecordingVoice
                  ? 'bg-rose-500/35 border-rose-300/80 text-rose-100 scale-105 shadow-[0_0_16px_rgba(244,63,94,0.55)]'
                  : 'bg-white/[0.08] hover:bg-amber-400/20 border-white/14 hover:border-amber-300/45 text-amber-200 active:scale-[0.94] disabled:opacity-45 disabled:cursor-not-allowed'
              }`}
            >
              <Mic className="w-4 h-4" />
            </button>
          )}

          {showChatButton && onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              aria-label={t('chat.openAria')}
              data-testid="online-chat-trigger"
              className="relative inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl border bg-white/[0.08] hover:bg-white/[0.15] border-white/14 text-sky-200 transition-all duration-150 active:scale-[0.94] cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              {unreadBadgeLabel && (
                <span
                  data-testid="online-chat-unread-badge"
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums leading-none shadow-md ring-2 ring-[#111827]"
                >
                  {unreadBadgeLabel}
                </span>
              )}
            </button>
          )}

          {showEmoteButton && onSendEmote && (
            <div ref={emoteBoxRef} className="relative">
              <button
                type="button"
                onClick={() => setEmoteOpen((prev) => !prev)}
                aria-label={t('emote.openAria')}
                aria-expanded={emoteOpen}
                data-testid="quick-emote-trigger"
                className={`inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl border transition-all duration-150 active:scale-[0.94] cursor-pointer ${
                  emoteOpen
                    ? 'bg-amber-400/25 border-amber-300/60 text-amber-200'
                    : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/14 text-slate-200'
                }`}
              >
                <SmilePlus className="w-4 h-4" />
              </button>

              {emoteOpen && (
                <div
                  role="menu"
                  aria-label={t('emote.popoverAria')}
                  data-testid="quick-emote-popover"
                  className="absolute bottom-full right-0 mb-2 z-50 w-[238px] p-1.5 rounded-2xl backdrop-blur-xl bg-[#162034]/95 border border-white/18 shadow-[0_18px_42px_-12px_rgba(0,0,0,0.8)] grid grid-cols-3 gap-1 animate-modal-pop"
                >
                  {QUICK_EMOTE_OPTIONS.map((opt) => {
                    const displayLabel = opt.key === 'oops' ? t('emote.oopsText') : opt.label;
                    const sendText = opt.key === 'oops' ? t('emote.oopsText') : opt.text;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        role="menuitem"
                        disabled={emoteCooldownActive}
                        data-testid={`emote-opt-${opt.key}`}
                        onClick={() => {
                          onSendEmote(sendText);
                          setEmoteOpen(false);
                        }}
                        className="flex items-center justify-center py-2 px-2 rounded-xl bg-white/[0.07] hover:bg-amber-400/25 border border-white/10 hover:border-amber-300/45 text-sm font-bold text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-[0.95] cursor-pointer whitespace-nowrap"
                      >
                        {displayLabel}
                      </button>
                    );
                  })}
                  {emoteCooldownActive && (
                    <span className="col-span-3 text-center text-[10px] text-amber-200/80 py-0.5">
                      {t('emote.cooldownHint')}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {hasClock && (
            <div
              data-testid={`player-clock-${color}`}
              data-low-time={isLowTime ? 'true' : 'false'}
              aria-label={t('timer.clockAria', {
                color: color === 'w' ? t('common.white') : t('common.black'),
                time: formatClockMs(clockMs),
              })}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 py-1.5 font-mono text-sm sm:text-base font-bold tabular-nums transition-all duration-200 ${
                isLowTime
                  ? 'bg-rose-500/28 border-rose-400/75 text-rose-100 shadow-[0_0_18px_rgba(244,63,94,0.45)] animate-pulse'
                  : isActive
                    ? 'bg-amber-400/20 border-amber-300/60 text-amber-200 shadow-[0_0_16px_rgba(245,185,66,0.28)]'
                    : 'bg-black/30 border-white/10 text-slate-300/80'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0 opacity-85" />
              <span>{formatClockMs(clockMs)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
