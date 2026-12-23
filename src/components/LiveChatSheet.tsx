import { Bell, BellOff, MessageCircle, Send, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CHAT_MAX_LENGTH,
  CHAT_QUICK_REPLIES,
  formatChatTime,
} from '../game/multiplayerLogic';
import { useLanguage } from '../i18n/LanguageContext';
import type { RoomChatMessage } from '../types/multiplayer';

interface LiveChatSheetProps {
  open: boolean;
  messages: readonly RoomChatMessage[];
  currentUserId: string;
  opponentName: string;
  muted: boolean;
  cooldownActive: boolean;
  onToggleMute: () => void;
  onSendMessage: (text: string) => void;
  onClose: () => void;
}

export function LiveChatSheet({
  open,
  messages,
  currentUserId,
  opponentName,
  muted,
  cooldownActive,
  onToggleMute,
  onSendMessage,
  onClose,
}: LiveChatSheetProps) {
  const { lang, t } = useLanguage();
  const [draft, setDraft] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, messages.length]);

  if (!open) return null;

  const quickReplies = CHAT_QUICK_REPLIES[lang === 'en' ? 'en' : 'id'];
  const trimmedDraft = draft.trim();
  const canSubmit = trimmedDraft.length > 0 && !cooldownActive;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const toSend = trimmedDraft.slice(0, CHAT_MAX_LENGTH);
    setDraft('');
    onSendMessage(toSend);
  };

  const handleQuickReply = (chipText: string) => {
    if (cooldownActive) return;
    onSendMessage(chipText);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center lg:items-end lg:justify-end bg-slate-950/45 lg:bg-slate-950/25 backdrop-blur-[2px] lg:p-6 safe-area-bottom"
      role="dialog"
      aria-modal="true"
      aria-label={t('chat.panelTitle')}
      data-testid="live-chat-sheet"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg lg:w-[392px] h-[55dvh] min-h-[330px] max-h-[540px] flex flex-col rounded-t-3xl sm:rounded-3xl backdrop-blur-2xl bg-[#131d31]/92 border border-white/18 shadow-[0_24px_64px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.2)] overflow-hidden animate-modal-pop"
      >
        {/* Drag handle pill on mobile */}
        <div className="lg:hidden flex justify-center pt-2 pb-0.5">
          <span aria-hidden="true" className="w-10 h-1 rounded-full bg-white/25" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 sm:py-3 border-b border-white/12 bg-white/[0.04]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/35 text-amber-300 shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm sm:text-base text-white tracking-tight leading-tight">
                {t('chat.panelTitle')}
              </h2>
              <p className="text-[11px] text-slate-300/80 truncate leading-tight">
                {t('chat.vsOpponent', { name: opponentName })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? t('chat.unmuteAria') : t('chat.muteAria')}
              aria-pressed={muted}
              data-testid="chat-mute-toggle"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-full border transition-all active:scale-[0.94] cursor-pointer ${
                muted
                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                  : 'bg-white/10 hover:bg-white/15 border-white/12 text-amber-200'
              }`}
            >
              {muted ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t('chat.closeAria')}
              data-testid="chat-close-btn"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 border border-white/12 text-slate-200 transition-all active:scale-[0.94] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {muted && (
          <div className="px-4 py-1 bg-rose-500/12 border-b border-rose-400/20 text-[11px] font-medium text-rose-200 text-center">
            {t('chat.mutedLabel')}
          </div>
        )}

        {/* Messages Scroll Area */}
        <div
          data-testid="chat-message-list"
          className="flex-1 min-h-0 overflow-y-auto arena-scroll px-3.5 py-3 space-y-2.5"
        >
          {messages.length === 0 ? (
            <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-semibold text-slate-200">{t('chat.emptyTitle')}</p>
              <p className="text-xs text-slate-400 mt-1">{t('chat.emptySub')}</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderId === currentUserId;
              return (
                <div
                  key={msg.id}
                  data-testid={isMine ? 'chat-msg-mine' : 'chat-msg-opponent'}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  {!isMine && (
                    <span className="text-[10px] font-semibold text-slate-300/75 px-1.5 mb-0.5 truncate max-w-[80%]">
                      {msg.senderName}
                    </span>
                  )}
                  <div
                    className={`max-w-[84%] rounded-2xl px-3 py-2 border shadow-sm ${
                      isMine
                        ? 'rounded-br-sm bg-amber-400/20 border-amber-300/40 text-amber-50'
                        : 'rounded-bl-sm bg-white/[0.09] border-white/14 text-slate-100'
                    }`}
                  >
                    <p className="text-xs sm:text-[13px] leading-relaxed break-words whitespace-pre-wrap">
                      {msg.text}
                    </p>
                    <div
                      className={`mt-1 text-[10px] tabular-nums leading-none ${
                        isMine ? 'text-amber-200/75 text-right' : 'text-slate-400 text-left'
                      }`}
                    >
                      {formatChatTime(msg.createdAt)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* 1-Tap Quick-Reply Chips */}
        <div
          aria-label="Quick replies"
          className="px-3 pt-2 pb-1.5 border-t border-white/10 bg-white/[0.02] flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          {quickReplies.map((chip, idx) => (
            <button
              key={chip}
              type="button"
              disabled={cooldownActive}
              data-testid={`chat-quick-chip-${idx}`}
              onClick={() => handleQuickReply(chip)}
              className="rounded-full bg-white/[0.08] hover:bg-amber-400/22 border border-white/14 hover:border-amber-300/45 px-3 py-1 text-[11px] font-semibold text-slate-100 disabled:opacity-45 disabled:cursor-not-allowed transition-all active:scale-[0.95] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Input & Send Row */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 px-3 pb-3 pt-1.5 bg-white/[0.03]"
        >
          <input
            ref={inputRef}
            type="text"
            value={draft}
            maxLength={CHAT_MAX_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('chat.placeholder')}
            aria-label={t('chat.inputAria')}
            data-testid="chat-input"
            className="flex-1 min-w-0 rounded-full bg-white/[0.08] border border-white/15 focus:border-amber-300/60 focus:outline-none px-4 py-2 text-xs sm:text-sm text-white placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={!canSubmit}
            aria-label={t('chat.sendAria')}
            data-testid="chat-send-btn"
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 px-4 py-2 text-xs font-bold shadow-md hover:from-amber-200 hover:to-amber-300 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{cooldownActive ? t('chat.cooldownHint') : t('chat.sendBtn')}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
