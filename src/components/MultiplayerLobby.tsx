import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronLeft,
  Clock,
  Copy,
  Globe,
  Loader2,
  LogIn,
  MessageCircle,
  PlusCircle,
  RefreshCw,
  Settings,
  Share2,
  Shuffle,
  Users,
  XCircle,
} from 'lucide-react';
import { formatShortElo } from '../game/accountLogic';
import {
  buildInviteRoomUrl,
  buildWhatsAppShareUrl,
  DEFAULT_TIME_CONTROL_SEC,
  formatTimeControlLabel,
  isMobileOrCapacitorEnvironment,
  isShareCancellationError,
  normalizeRoomCode,
} from '../game/multiplayerLogic';
import { translateServiceMessage } from '../i18n/i18nLogic';
import { useLanguage } from '../i18n/LanguageContext';
import type { ConnectionMode, PlayerProfile } from '../types/account';
import type { ColorPreference } from '../types/chess';
import {
  TIME_CONTROL_OPTIONS,
  type MultiplayerRoom,
  type TimeControlSec,
} from '../types/multiplayer';
import { ChessPieceSvg } from './ChessPieceSvg';
import { PlayerAvatar } from './PlayerAvatar';

interface MultiplayerLobbyProps {
  profile: PlayerProfile | null;
  connectionMode: ConnectionMode;
  waitingRoom: MultiplayerRoom | null;
  openRooms: MultiplayerRoom[];
  openRoomsLoading: boolean;
  actionLoading: boolean;
  autoJoinRoomCode?: string | null;
  error: string | null;
  onBack: () => void;
  onOpenServerSettings: () => void;
  onOpenAuth: () => void;
  onCreateRoom: (colorPref: ColorPreference, timeControlSec: TimeControlSec) => void;
  onJoinRoom: (code: string) => void;
  onCancelRoom: () => void;
  onRefreshOpenRooms: () => void;
  onSimulateFriendJoin: () => void;
}

export function MultiplayerLobby({
  profile,
  connectionMode,
  waitingRoom,
  openRooms,
  openRoomsLoading,
  actionLoading,
  autoJoinRoomCode = null,
  error,
  onBack,
  onOpenServerSettings,
  onOpenAuth,
  onCreateRoom,
  onJoinRoom,
  onCancelRoom,
  onRefreshOpenRooms,
  onSimulateFriendJoin,
}: MultiplayerLobbyProps) {
  const { lang, t } = useLanguage();
  const [colorPref, setColorPref] = useState<ColorPreference>('w');
  const [timeControlSec, setTimeControlSec] = useState<TimeControlSec>(DEFAULT_TIME_CONTROL_SEC);
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [inviteToastMessage, setInviteToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showInviteToast = (message: string) => {
    setInviteToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setInviteToastMessage(null);
      toastTimerRef.current = null;
    }, 3000);
  };

  const copyTextWithFallback = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = text;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        // Ignore clipboard errors in tightly restricted WebViews
      }
    }
  };

  const openWhatsAppInvite = async (inviteMessage: string, inviteUrl: string) => {
    const waUrl = buildWhatsAppShareUrl(inviteMessage, inviteUrl);
    try {
      const link = document.createElement('a');
      link.href = waUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Ignore anchor dispatch failures; clipboard fallback still runs below
    }
    await copyTextWithFallback(inviteUrl);
    showInviteToast(t('mp.openingWhatsAppToast'));
  };

  const handleCopyCode = async () => {
    if (!waitingRoom) return;
    await copyTextWithFallback(waitingRoom.roomCode);
    setCopied(true);
    globalThis.setTimeout(() => setCopied(false), 1800);
  };

  const handleShareWhatsApp = async () => {
    if (!waitingRoom) return;
    const inviteUrl = buildInviteRoomUrl(window.location.origin, waitingRoom.roomCode);
    const inviteMessage = t('mp.shareInviteText');
    await openWhatsAppInvite(inviteMessage, inviteUrl);
  };

  const handleShareInvite = async () => {
    if (!waitingRoom) return;
    const inviteUrl = buildInviteRoomUrl(window.location.origin, waitingRoom.roomCode);
    const inviteMessage = t('mp.shareInviteText');
    const dialogTitle = t('mp.shareDialogTitle');

    // 1. Priority: Native Capacitor Share Plugin (APK Android / iOS)
    const cap = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            Share?: {
              share?: (opts: {
                title: string;
                text: string;
                url: string;
                dialogTitle?: string;
              }) => Promise<unknown>;
            };
          };
        };
      }
    ).Capacitor;

    if (typeof cap?.Plugins?.Share?.share === 'function') {
      try {
        await cap.Plugins.Share.share({
          title: 'Kastil Chess',
          text: inviteMessage,
          url: inviteUrl,
          dialogTitle,
        });
        return;
      } catch (err) {
        if (isShareCancellationError(err)) {
          return;
        }
        // Continue to next share fallback if native plugin fails unexpectedly
      }
    }

    // 2. Web Share API
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Kastil Chess',
          text: inviteMessage,
          url: inviteUrl,
        });
        return;
      } catch (err) {
        if (isShareCancellationError(err)) {
          return;
        }
        // Continue to WhatsApp / clipboard fallback if Web Share fails
      }
    }

    // 3. Fallback: Mobile/Capacitor -> Direct WhatsApp + clipboard backup; Desktop -> clipboard
    const isMobileOrCap = isMobileOrCapacitorEnvironment(
      typeof navigator !== 'undefined' ? navigator.userAgent : '',
      Boolean(cap)
    );

    if (isMobileOrCap) {
      await openWhatsAppInvite(inviteMessage, inviteUrl);
      return;
    }

    await copyTextWithFallback(inviteUrl);
    showInviteToast(t('mp.inviteLinkCopied'));
  };

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    onJoinRoom(joinCode);
  };

  const localizedError = translateServiceMessage(lang, error);

  return (
    <div
      className="relative min-h-[100dvh] w-full flex flex-col overflow-x-hidden"
      data-testid="multiplayer-lobby"
    >
      {/* Ambient radial backdrop glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[340px] rounded-full bg-indigo-500/14 blur-[110px]" />
        <div className="absolute bottom-16 right-[-80px] w-[360px] h-[280px] rounded-full bg-sky-400/9 blur-[100px]" />
      </div>

      {/* Sticky Frosted Glass Top Bar */}
      <header className="sticky top-0 z-30 safe-area-top pb-3 px-3 sm:px-6 backdrop-blur-xl bg-white/[0.06] border-b border-white/10">
        <div className="max-w-3xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={onBack}
              aria-label={t('common.backToMenuAria')}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium text-white transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 -ml-1 shrink-0" />
              <span className="hidden sm:inline">{t('common.menuMain')}</span>
              <span className="sm:hidden">{t('common.menuShort')}</span>
            </button>
          </div>

          <h1 className="font-display font-bold text-sm sm:text-base tracking-tight text-white whitespace-nowrap text-center">
            {t('mp.title')}
          </h1>

          <div className="flex items-center justify-end gap-1.5">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                connectionMode === 'cloud'
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-sky-500/15 border-sky-400/30 text-sky-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connectionMode === 'cloud' ? 'bg-emerald-400' : 'bg-sky-400'
                }`}
              />
              {connectionMode === 'cloud' ? t('common.cloudShort') : t('common.localPreview')}
            </span>

            <button
              type="button"
              onClick={onOpenServerSettings}
              aria-label={t('mp.serverSettingsAria')}
              data-testid="server-url-btn"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 border border-white/15 text-slate-200 transition-all duration-200 active:scale-[0.98] cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full px-3.5 sm:px-6 py-5 sm:py-7 safe-area-bottom">
        <div className="max-w-2xl mx-auto space-y-4">
          {/* Active Profile Bar */}
          {profile ? (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 shadow-md">
              <div className="flex items-center gap-3 min-w-0">
                <PlayerAvatar avatarId={profile.avatarId} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{profile.displayName}</p>
                  <p className="text-[11px] font-mono text-amber-300 tabular-nums">
                    {formatShortElo(profile.elo)} {t('common.elo')} ·{' '}
                    {profile.isGuest ? t('mp.localGuestTag') : t('mp.localRegTag')}
                  </p>
                </div>
              </div>
              <span
                className={`sm:hidden inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold shrink-0 ${
                  connectionMode === 'cloud'
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-sky-500/15 border-sky-400/30 text-sky-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    connectionMode === 'cloud' ? 'bg-emerald-400' : 'bg-sky-400'
                  }`}
                />
                {connectionMode === 'cloud' ? 'D1' : t('common.localShort')}
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-3xl backdrop-blur-md bg-amber-400/10 border border-amber-300/30">
              <p className="text-xs sm:text-sm text-amber-100">{t('mp.needProfile')}</p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-amber-400 text-slate-950 hover:bg-amber-300 whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{t('auth.submitLogin')}</span>
              </button>
            </div>
          )}

          {autoJoinRoomCode && (
            <div
              role="status"
              data-testid="auto-join-banner"
              className="flex items-center justify-center gap-2.5 rounded-2xl backdrop-blur-md bg-amber-400/14 border border-amber-300/35 px-4 py-3 text-xs sm:text-sm font-semibold text-amber-200 shadow-lg"
            >
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{t('mp.joiningRoomStatus', { code: autoJoinRoomCode })}</span>
            </div>
          )}

          {localizedError && (
            <div
              role="alert"
              data-testid="multiplayer-error-alert"
              className="rounded-2xl bg-rose-500/18 border border-rose-400/35 px-4 py-2.5 text-xs font-medium text-rose-200"
            >
              {localizedError}
            </div>
          )}

          {/* Waiting Room View */}
          {waitingRoom ? (
            <section
              data-testid="waiting-room-card"
              className="rounded-3xl backdrop-blur-md bg-white/[0.08] border border-amber-300/40 p-5 sm:p-7 shadow-[0_20px_48px_-14px_rgba(0,0,0,0.65)] text-center"
            >
              <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/15 border border-amber-300/30 px-3.5 py-1 text-xs font-semibold text-amber-300 mb-4">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t('mp.waitingOpponent')}</span>
              </div>

              <p className="text-xs font-medium text-slate-300/80 uppercase tracking-wider">
                {t('mp.roomCodeLabel')}
              </p>

              <div className="mt-2 flex items-center justify-center gap-3">
                <span
                  data-testid="waiting-room-code"
                  className="font-mono font-bold text-4xl sm:text-5xl tracking-[0.18em] text-white select-all drop-shadow-[0_4px_18px_rgba(245,185,66,0.35)]"
                >
                  {waitingRoom.roomCode}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300/80">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/10 px-3 py-1">
                  <span className="w-4 h-4">
                    <ChessPieceSvg
                      type="k"
                      color={waitingRoom.hostColor}
                      className="w-full h-full"
                    />
                  </span>
                  <span>
                    {t('mp.playingAs')}{' '}
                    <strong className="text-white">
                      {waitingRoom.hostColor === 'w' ? t('common.white') : t('common.black')}
                    </strong>
                  </span>
                </span>
                <span
                  data-testid="waiting-room-timer-badge"
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-300/30 px-3 py-1 font-mono font-semibold text-amber-200 tabular-nums"
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{formatTimeControlLabel(waitingRoom.meta?.timeControlSec ?? 0)}</span>
                </span>
              </div>

              <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleShareInvite()}
                  data-testid="share-invite-btn"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full font-display font-bold text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_10px_24px_-8px_rgba(245,185,66,0.55)] transition-all active:scale-[0.98] cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{t('mp.shareInviteBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareWhatsApp()}
                  data-testid="share-whatsapp-btn"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 transition-all active:scale-[0.98] cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{t('mp.shareWhatsAppBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  data-testid="copy-room-code-btn"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-semibold bg-white/12 hover:bg-white/18 border border-white/20 text-white transition-all active:scale-[0.98] cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-300" />
                      <span>{t('mp.copied')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>{t('mp.copyCode')}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onCancelRoom}
                  disabled={actionLoading}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-semibold bg-rose-500/18 hover:bg-rose-500/26 border border-rose-400/35 text-rose-200 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  <span>{t('mp.cancelRoom')}</span>
                </button>
              </div>

              {/* Preview-only simulation helper button */}
              {connectionMode === 'local' && (
                <div className="mt-5 pt-5 border-t border-white/10">
                  <button
                    type="button"
                    onClick={onSimulateFriendJoin}
                    data-testid="simulate-friend-join-btn"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-sky-500/18 hover:bg-sky-500/26 border border-sky-300/40 text-sky-100 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <span>{t('mp.simJoinBtn')}</span>
                  </button>
                  <p className="text-[11px] text-slate-400 mt-2">{t('mp.simJoinDesc')}</p>
                </div>
              )}
            </section>
          ) : (
            <>
              {/* 1. Create Room */}
              <section className="rounded-3xl backdrop-blur-md bg-white/[0.07] border border-white/12 p-5 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.16)]">
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex items-center justify-center w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400/28 to-amber-500/10 border border-amber-300/35 text-amber-300 shrink-0">
                    <PlusCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-lg text-white tracking-tight leading-tight">
                      {t('mp.createTitle')}
                    </h2>
                    <p className="text-xs text-slate-300/80">{t('mp.createDesc')}</p>
                  </div>
                </div>

                <div className="space-y-3">
                  {/* iOS Segmented Control — Timer Selector */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300/90">
                      <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{t('timer.label')}</span>
                    </span>
                    <div
                      role="group"
                      aria-label={t('timer.label')}
                      data-testid="lobby-timer-selector"
                      className="grid grid-cols-5 gap-1 p-1 rounded-full bg-white/[0.08] border border-white/12 sm:min-w-[260px]"
                    >
                      {TIME_CONTROL_OPTIONS.map((sec) => {
                        const label = formatTimeControlLabel(sec);
                        const selected = timeControlSec === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            aria-pressed={selected}
                            aria-label={t('timer.ariaSelect', {
                              label: sec === 0 ? t('timer.noTimer') : label,
                            })}
                            data-testid={`lobby-timer-opt-${sec}`}
                            onClick={() => setTimeControlSec(sec)}
                            className={`px-2 py-1.5 rounded-full font-mono text-xs font-bold tabular-nums transition-all duration-200 active:scale-[0.96] cursor-pointer ${
                              selected
                                ? 'bg-amber-400 text-slate-950 shadow-sm'
                                : 'text-slate-200 hover:bg-white/10'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-white/[0.08] border border-white/12">
                      <button
                        type="button"
                        aria-pressed={colorPref === 'w'}
                        onClick={() => setColorPref('w')}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                          colorPref === 'w'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <span className="w-4 h-4 shrink-0">
                          <ChessPieceSvg type="k" color="w" className="w-full h-full" />
                        </span>
                        {t('common.white')}
                      </button>

                      <button
                        type="button"
                        aria-pressed={colorPref === 'b'}
                        onClick={() => setColorPref('b')}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                          colorPref === 'b'
                            ? 'bg-slate-800 text-white border border-white/25 shadow-sm'
                            : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <span className="w-4 h-4 shrink-0">
                          <ChessPieceSvg type="k" color="b" className="w-full h-full" />
                        </span>
                        {t('common.black')}
                      </button>

                      <button
                        type="button"
                        aria-pressed={colorPref === 'random'}
                        onClick={() => setColorPref('random')}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                          colorPref === 'random'
                            ? 'bg-amber-400 text-slate-950 shadow-sm'
                            : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <Shuffle className="w-3.5 h-3.5 shrink-0" />
                        {t('common.random')}
                      </button>
                    </div>

                    <button
                      type="button"
                      data-testid="create-room-btn"
                      disabled={actionLoading}
                      onClick={() => onCreateRoom(colorPref, timeControlSec)}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full font-display font-bold text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_10px_28px_-8px_rgba(245,185,66,0.6),inset_0_1px_0_rgba(255,255,255,0.65)] disabled:opacity-50 transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
                    >
                      {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{t('mp.createBtn')}</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* 2. Join with Code */}
              <section className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-5 shadow-lg">
                <div className="flex items-center gap-3 mb-3.5">
                  <div className="flex items-center justify-center w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-400/24 to-indigo-400/14 border border-sky-300/30 text-sky-200 shrink-0">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-lg text-white tracking-tight leading-tight">
                      {t('mp.joinTitle')}
                    </h2>
                    <p className="text-xs text-slate-300/80">{t('mp.joinDesc')}</p>
                  </div>
                </div>

                <form
                  onSubmit={handleJoinSubmit}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <input
                    type="text"
                    inputMode="text"
                    maxLength={6}
                    placeholder="KST842"
                    value={joinCode}
                    onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                    aria-label={t('mp.joinCodeAria')}
                    className="flex-1 rounded-2xl bg-white/[0.07] border border-white/15 focus:border-sky-300/70 focus:outline-none px-4 py-2.5 font-mono text-base font-bold tracking-[0.2em] uppercase text-white placeholder:text-slate-400/60 placeholder:tracking-[0.2em]"
                  />
                  <button
                    type="submit"
                    disabled={actionLoading || joinCode.length !== 6}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full font-display font-bold text-sm bg-white/14 hover:bg-white/20 border border-white/18 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    <span>{t('mp.joinBtn')}</span>
                  </button>
                </form>
              </section>

              {/* 3. Open Rooms */}
              <section className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-5 shadow-lg">
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <div>
                    <h2 className="font-display font-bold text-base text-white tracking-tight">
                      {t('mp.openRoomsTitle')}
                    </h2>
                    <p className="text-xs text-slate-300/75">{t('mp.openRoomsDesc')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={onRefreshOpenRooms}
                    aria-label={t('mp.refreshOpenRoomsAria')}
                    disabled={openRoomsLoading}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 border border-white/12 text-white transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <RefreshCw className={`w-4 h-4 ${openRoomsLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {openRooms.length === 0 ? (
                  <div className="py-7 text-center rounded-2xl bg-white/[0.03] border border-white/[0.06] px-4">
                    <p className="text-sm font-medium text-slate-300/80">
                      {t('mp.openRoomsEmptyTitle')}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">{t('mp.openRoomsEmptyDesc')}</p>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {openRooms.map((room) => (
                      <li
                        key={room.roomCode}
                        className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.05] border border-white/10"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PlayerAvatar avatarId={room.hostAvatar} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-sm font-bold text-white truncate">
                                {room.hostName}
                              </p>
                              <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 shrink-0">
                                {room.roomCode}
                              </span>
                              <span
                                data-testid={`open-room-timer-${room.roomCode}`}
                                className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-300/25 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 tabular-nums shrink-0"
                              >
                                <Clock className="w-2.5 h-2.5 shrink-0" />
                                {formatTimeControlLabel(room.meta?.timeControlSec ?? 0)}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-300/75 tabular-nums">
                              {formatShortElo(room.hostElo)} {t('common.elo')} · {t('mp.hostPrefix')}{' '}
                              {room.hostColor === 'w' ? t('common.white') : t('common.black')}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onJoinRoom(room.roomCode)}
                          disabled={actionLoading}
                          className="inline-flex items-center justify-center px-4 py-1.5 rounded-full text-xs font-bold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-all active:scale-[0.98] disabled:opacity-50 whitespace-nowrap cursor-pointer shrink-0"
                        >
                          {t('mp.joinShort')}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      </main>

      {/* Invite Share / Copied Toast */}
      {inviteToastMessage && (
        <div
          role="status"
          data-testid="invite-copied-toast"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 safe-area-bottom inline-flex items-center gap-2 rounded-full backdrop-blur-xl bg-[#162034]/95 border border-amber-300/45 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_18px_42px_-12px_rgba(0,0,0,0.8)] animate-modal-pop whitespace-nowrap max-w-[92vw]"
        >
          <Check className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="truncate">{inviteToastMessage}</span>
        </div>
      )}
    </div>
  );
}
