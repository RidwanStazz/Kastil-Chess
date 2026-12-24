import { useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Clock,
  Globe,
  Palette,
  Star,
  Swords,
  Trophy,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { formatShortElo } from '../game/accountLogic';
import { useCustomization } from '../game/CustomizationContext';
import { formatTimeControlLabel } from '../game/multiplayerLogic';
import { useLanguage } from '../i18n/LanguageContext';
import type { ConnectionMode, PlayerProfile } from '../types/account';
import { TIME_CONTROL_OPTIONS, type TimeControlSec } from '../types/multiplayer';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MarkOneSignatureBadge } from './MarkOneBrand';
import { PlayerAvatar } from './PlayerAvatar';
import { PWAInstallBanner } from './PWAInstallBanner';
import { RankBadge } from './RankBadge';

interface MainMenuProps {
  clearedStages: number;
  totalStages: number;
  totalStars: number;
  maxStars: number;
  profile: PlayerProfile | null;
  connectionMode: ConnectionMode;
  passPlayTimeControlSec: TimeControlSec;
  onPassPlayTimeControlChange: (sec: TimeControlSec) => void;
  onOpenCampaign: () => void;
  onStartPassAndPlay: () => void;
  onOpenPuzzles: () => void;
  puzzleSolvedCount: number;
  puzzleTotalCount: number;
  puzzleStreak: number;
  onOpenProfile: () => void;
  onOpenMultiplayer: () => void;
  onOpenAuth: () => void;
  onOpenAboutMarkOne?: () => void;
  iosGuideOpen?: boolean;
  onIosGuideOpenChange?: (open: boolean) => void;
  passPlayTimerModalOpen?: boolean;
  onPassPlayTimerModalOpenChange?: (open: boolean) => void;
}

export function MainMenu({
  clearedStages,
  totalStages,
  totalStars,
  maxStars,
  profile,
  connectionMode,
  passPlayTimeControlSec,
  onPassPlayTimeControlChange,
  onOpenCampaign,
  onStartPassAndPlay,
  onOpenPuzzles,
  puzzleSolvedCount,
  puzzleTotalCount,
  puzzleStreak,
  onOpenProfile,
  onOpenMultiplayer,
  onOpenAuth,
  onOpenAboutMarkOne,
  iosGuideOpen,
  onIosGuideOpenChange,
  passPlayTimerModalOpen,
  onPassPlayTimerModalOpenChange,
}: MainMenuProps) {
  const { t } = useLanguage();
  const { openSheet: openCustomization } = useCustomization();
  const [internalTimerModalOpen, setInternalTimerModalOpen] = useState(false);

  const isTimerModalOpen =
    passPlayTimerModalOpen !== undefined ? passPlayTimerModalOpen : internalTimerModalOpen;
  const setTimerModalOpen = (next: boolean) => {
    if (onPassPlayTimerModalOpenChange) {
      onPassPlayTimerModalOpenChange(next);
    }
    setInternalTimerModalOpen(next);
  };

  const isCloudOnline = connectionMode === 'cloud';
  const passPlayTimerLabel = formatTimeControlLabel(passPlayTimeControlSec);
  const mobilePassPlayBadge =
    passPlayTimeControlSec === 0
      ? `${t('menu.passPlayShortBadge')} • ∞`
      : `${t('menu.passPlayShortBadge')} • ⏱ ${passPlayTimerLabel}`;

  const handlePassPlayCardClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setTimerModalOpen(true);
      return;
    }
    onStartPassAndPlay();
  };

  const handleConfirmPassPlayFromSheet = () => {
    setTimerModalOpen(false);
    onStartPassAndPlay();
  };

  return (
    <div
      className="relative min-h-[100dvh] w-full flex flex-col justify-between overflow-x-hidden overflow-y-auto"
      data-testid="main-menu"
    >
      {/* Subtle decorative ambient glow orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-28 left-1/2 -translate-x-1/2 w-[620px] h-[360px] rounded-full bg-sky-500/14 blur-[110px]" />
        <div className="absolute bottom-[-80px] right-[-60px] w-[420px] h-[320px] rounded-full bg-amber-400/8 blur-[110px]" />
      </div>

      {/* Sticky Frosted Glass Header */}
      <header className="sticky top-0 z-30 safe-area-top pb-2 md:pb-3 px-3 sm:px-6 backdrop-blur-xl bg-white/[0.06] border-b border-white/10">
        <div className="max-w-4xl mx-auto flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] gap-2">
          <div className="flex items-center justify-start min-w-0">
            <button
              type="button"
              onClick={profile ? onOpenProfile : onOpenAuth}
              data-testid="header-profile-chip"
              aria-label={
                profile
                  ? t('menu.profileAria', { name: profile.displayName })
                  : t('menu.authAria')
              }
              className="inline-flex items-center gap-1.5 md:gap-2 rounded-full bg-white/[0.1] hover:bg-white/[0.16] border border-white/15 pl-1 pr-2.5 md:pl-1.5 md:pr-3 py-1 text-xs font-medium text-white transition-all duration-200 active:scale-[0.98] max-w-full cursor-pointer"
            >
              {profile ? (
                <>
                  <PlayerAvatar avatarId={profile.avatarId} size="xs" />
                  <span className="truncate max-w-[96px] sm:max-w-[120px] font-semibold">
                    {profile.displayName}
                  </span>
                  <span className="inline-flex rounded-full bg-amber-400/18 border border-amber-300/30 px-1.5 md:px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300 tabular-nums shrink-0">
                    {formatShortElo(profile.elo)}
                  </span>
                </>
              ) : (
                <>
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-white/12 text-amber-300 shrink-0">
                    <User className="w-3.5 h-3.5" />
                  </span>
                  <span className="whitespace-nowrap font-semibold">{t('menu.signIn')}</span>
                  <span className="hidden md:inline text-[11px] text-slate-300/80 whitespace-nowrap">
                    {t('menu.guestSuffix')}
                  </span>
                </>
              )}
            </button>
          </div>

          <span
            data-testid="header-center-title"
            className="hidden md:inline font-display font-bold text-base tracking-tight text-white whitespace-nowrap text-center"
          >
            {t('app.name')}
          </span>

          <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold text-slate-100 tabular-nums whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                {clearedStages}/{totalStages}
              </span>
              <span className="font-medium text-slate-300/85">{t('common.clearedShort')}</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold text-slate-100 tabular-nums whitespace-nowrap">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
              <span>
                {totalStars}/{maxStars}
              </span>
              <span className="hidden lg:inline font-medium text-slate-300/85">
                {t('common.starsShort')}
              </span>
            </span>
            <button
              type="button"
              onClick={openCustomization}
              data-testid="open-customization-btn-menu"
              aria-label={t('custom.openAria')}
              title={t('custom.openTitle')}
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/[0.1] hover:bg-white/[0.16] border border-white/15 text-amber-300 transition-all duration-200 active:scale-[0.95] shrink-0 cursor-pointer"
            >
              <Palette className="w-4 h-4" />
            </button>
            <LanguageSwitcher compact />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex flex-col justify-between md:justify-center px-3 md:px-6 py-2.5 md:py-7 safe-area-bottom">
        <div className="w-full max-w-3xl mx-auto flex-1 md:flex-initial flex flex-col justify-between md:justify-center gap-2.5 md:gap-0">
          {/* Core Dashboard Stack (grouped together so vertical rhythm feels intentional on tall phones) */}
          <div className="w-full flex flex-col gap-2.5 md:gap-0 md:items-center my-auto md:my-0">
            {/* Brand Header: Horizontal on mobile (< md), Vertical emblem on desktop (md+) */}
            <div
              data-testid="menu-brand-header"
              className="flex flex-row md:flex-col items-center justify-center gap-3 md:gap-0 py-1 md:py-0"
            >
              <div className="flex items-center justify-center w-10 h-10 md:w-20 md:h-20 rounded-xl md:rounded-[22px] backdrop-blur-xl bg-gradient-to-b from-white/16 to-white/[0.05] border border-white/20 shadow-[0_14px_32px_-10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.3)] mb-0 md:mb-3.5 shrink-0">
                <svg
                  viewBox="0 0 88 88"
                  className="w-7 h-7 md:w-14 md:h-14 drop-shadow-[0_6px_16px_rgba(245,185,66,0.32)]"
                  aria-hidden="true"
                >
                  <path
                    d="M44 8L74 21V42C74 60.5 61 72.8 44 80C27 72.8 14 60.5 14 42V21L44 8Z"
                    fill="rgba(17,24,39,0.9)"
                    stroke="#f5b942"
                    strokeWidth="2.6"
                  />
                  <path
                    d="M32 60H56V64H32V60ZM34 55H54L52.5 59H35.5L34 55ZM31 29H36.5V32.5H41.5V29H46.5V32.5H51.5V29H57V37L51.5 41.8V53.5H36.5V41.8L31 37V29Z"
                    fill="#f8fafc"
                    stroke="#0b101d"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <circle cx="44" cy="22.5" r="2.8" fill="#f5b942" />
                </svg>
              </div>

              <div className="text-left md:text-center min-w-0">
                <h1 className="font-display font-bold text-2xl md:text-[3.1rem] text-white tracking-tight leading-tight md:leading-none">
                  {t('app.name')}
                </h1>
                <p
                  data-testid="menu-subtitle-short"
                  className="md:hidden text-xs text-slate-400 leading-tight truncate mt-0.5"
                >
                  {t('menu.heroSubtitleShort')}
                </p>
                <p className="hidden md:block mt-2 text-sm text-slate-300/85 max-w-xl leading-relaxed">
                  {t('menu.heroSubtitle')}
                </p>
              </div>
            </div>

            {/* Row 1 (Top Spotlight Hero Card): Multiplayer Online */}
            <button
              type="button"
              onClick={onOpenMultiplayer}
              data-testid="menu-multiplayer-card"
              aria-label={t('menu.mpAriaCard')}
              className="group relative w-full mt-0 md:mt-6 text-left p-3.5 md:p-6 rounded-2xl md:rounded-3xl backdrop-blur-xl bg-gradient-to-br from-sky-500/[0.15] via-[#162441]/80 to-amber-500/[0.11] hover:from-sky-500/[0.21] hover:via-[#1a2b4d]/85 hover:to-amber-500/[0.16] border border-sky-300/40 hover:border-amber-300/65 shadow-[0_22px_52px_-16px_rgba(14,165,233,0.32),0_18px_40px_-18px_rgba(245,185,66,0.28),inset_0_1px_0_rgba(255,255,255,0.24)] ios-glass-card transition-all duration-200 active:scale-[0.99] cursor-pointer overflow-hidden"
            >
              {/* Subtle corner radial glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full bg-amber-400/15 blur-3xl group-hover:bg-amber-400/22 transition-colors"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-14 -left-10 w-48 h-48 rounded-full bg-sky-400/15 blur-3xl"
              />

              <div className="relative z-10 flex flex-col gap-2.5 md:gap-4">
                {/* Top row: Icon + Title (single line, no duplicate sub-status) + Status Badge */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 md:gap-3.5 min-w-0">
                    <div className="flex items-center justify-center w-9 h-9 md:w-12 md:h-12 rounded-xl md:rounded-2xl bg-gradient-to-br from-sky-400/32 via-indigo-400/22 to-amber-400/22 border border-sky-300/45 text-sky-100 shadow-[0_10px_24px_-8px_rgba(56,189,248,0.45)] shrink-0">
                      <Globe className="w-5 h-5 md:w-6 md:h-6" />
                    </div>
                    <h2 className="font-display font-bold text-base sm:text-lg md:text-2xl tracking-tight text-white leading-tight whitespace-nowrap truncate">
                      {t('menu.mpTitle')}
                    </h2>
                  </div>

                  <span
                    data-testid="menu-mp-status-badge"
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 md:px-2.5 md:py-1 text-[10px] md:text-[11px] font-bold tracking-wide whitespace-nowrap shrink-0 ${
                      isCloudOnline
                        ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200'
                        : 'bg-sky-500/18 border-sky-300/35 text-sky-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 md:w-2 md:h-2 rounded-full ${
                        isCloudOnline ? 'bg-emerald-400 animate-pulse' : 'bg-sky-400'
                      }`}
                    />
                    <span>{isCloudOnline ? t('common.cloudShort') : t('common.localShort')}</span>
                  </span>
                </div>

                {/* Description (Desktop only) + Compact Feature Pills + Prominent Gold CTA */}
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-2.5 md:gap-4">
                  <div className="space-y-0 md:space-y-3 min-w-0 flex-1">
                    <p className="hidden md:block text-sm text-slate-200/85 leading-relaxed max-w-xl">
                      {t('menu.mpHeroDesc')}
                    </p>

                    <div className="grid grid-cols-4 gap-1.5 md:flex md:flex-wrap md:items-center md:gap-1.5">
                      <span className="inline-flex items-center justify-center gap-1 rounded-full bg-white/[0.08] border border-white/14 px-1.5 py-0.5 md:px-2.5 md:py-1 text-[11px] font-semibold text-slate-100 whitespace-nowrap">
                        <span aria-hidden="true">💬</span>
                        <span className="md:hidden">{t('menu.mpPillChatShort')}</span>
                        <span className="hidden md:inline">{t('menu.mpPillChat')}</span>
                      </span>
                      <span className="inline-flex items-center justify-center gap-1 rounded-full bg-white/[0.08] border border-white/14 px-1.5 py-0.5 md:px-2.5 md:py-1 text-[11px] font-semibold text-slate-100 whitespace-nowrap">
                        <span aria-hidden="true">🎙️</span>
                        <span className="md:hidden">{t('menu.mpPillVoiceShort')}</span>
                        <span className="hidden md:inline">{t('menu.mpPillVoice')}</span>
                      </span>
                      <span className="inline-flex items-center justify-center gap-1 rounded-full bg-white/[0.08] border border-white/14 px-1.5 py-0.5 md:px-2.5 md:py-1 text-[11px] font-semibold text-slate-100 whitespace-nowrap">
                        <span aria-hidden="true">⏱️</span>
                        <span className="md:hidden">{t('menu.mpPillTimerShort')}</span>
                        <span className="hidden md:inline">{t('menu.mpPillTimer')}</span>
                      </span>
                      <span className="inline-flex items-center justify-center gap-1 rounded-full bg-white/[0.08] border border-white/14 px-1.5 py-0.5 md:px-2.5 md:py-1 text-[11px] font-semibold text-slate-100 whitespace-nowrap">
                        <span aria-hidden="true">🔗</span>
                        <span className="md:hidden">{t('menu.mpPillShareShort')}</span>
                        <span className="hidden md:inline">{t('menu.mpPillShare')}</span>
                      </span>
                    </div>
                  </div>

                  <span className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 md:px-5 md:py-3 rounded-xl md:rounded-full font-display font-bold text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 group-hover:from-amber-200 group-hover:to-amber-300 shadow-[0_12px_28px_-8px_rgba(245,185,66,0.65),inset_0_1px_0_rgba(255,255,255,0.65)] transition-all duration-200 whitespace-nowrap shrink-0">
                    <span>{t('menu.mpPlayCta')}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </div>
            </button>

            {/* 2×2 Bento Grid (all 4 secondary modes: 2 cols on smallest mobile, 2 cols on desktop) */}
            <div
              data-testid="menu-bento-grid"
              className="w-full grid grid-cols-2 gap-2.5 md:gap-4 mt-0 md:mt-4"
            >
              {/* Card 1: Campaign VS AI */}
              <button
                type="button"
                data-start="true"
                onClick={onOpenCampaign}
                data-testid="menu-campaign-card"
                aria-label={t('menu.campaignAria')}
                className="group relative flex flex-col justify-between text-left p-3 md:p-5 rounded-2xl md:rounded-3xl backdrop-blur-md bg-white/[0.07] hover:bg-white/[0.11] border border-amber-300/30 hover:border-amber-300/60 shadow-lg ios-glass-card transition-all duration-200 active:scale-[0.98] cursor-pointer min-w-0"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center justify-center w-8 h-8 md:w-11 md:h-11 rounded-xl md:rounded-2xl bg-gradient-to-br from-amber-400/28 to-amber-500/10 border border-amber-300/35 text-amber-300 shadow-inner shrink-0">
                      <Swords className="w-4 h-4 md:w-5 md:h-5" />
                    </div>
                    <span className="inline-flex items-center justify-center w-6 h-6 md:w-8 md:h-8 rounded-full bg-white/10 border border-white/10 text-amber-300 group-hover:translate-x-0.5 transition-all duration-200 shrink-0">
                      <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    </span>
                  </div>

                  <h2 className="mt-2.5 md:mt-3.5 font-display font-bold text-sm md:text-xl tracking-tight text-white leading-snug">
                    {t('menu.campaignTitle')}
                  </h2>
                  <p className="hidden md:block mt-1 text-sm text-slate-300/80 leading-relaxed">
                    {t('menu.campaignDesc')}
                  </p>
                </div>

                {/* Mobile: 1 compact summary badge */}
                <div className="mt-2 md:hidden">
                  <span
                    data-testid="menu-campaign-badge-mobile"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-300/25 px-2 py-0.5 text-[10px] font-semibold text-amber-200 tabular-nums whitespace-nowrap"
                  >
                    <span>
                      {clearedStages}/{totalStages}
                    </span>
                    <span aria-hidden="true">•</span>
                    <span className="text-amber-300">★</span>
                    <span>
                      {totalStars}/{maxStars}
                    </span>
                  </span>
                </div>

                {/* Desktop: full badges */}
                <div className="hidden md:flex mt-4 flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-300/25 px-3 py-1 text-xs font-semibold text-amber-300 tabular-nums">
                    {t('common.clearedCount', { cleared: clearedStages, total: totalStages })}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-3 py-1 text-xs font-medium text-slate-200 tabular-nums">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {totalStars}/{maxStars}
                  </span>
                </div>
              </button>

              {/* Card 2: Pass & Play */}
              <div
                role="button"
                tabIndex={0}
                onClick={handlePassPlayCardClick}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handlePassPlayCardClick();
                  }
                }}
                aria-label={t('menu.passPlayAria')}
                data-testid="menu-passplay-card"
                className="group relative flex flex-col justify-between text-left p-3 md:p-5 rounded-2xl md:rounded-3xl backdrop-blur-md bg-white/[0.06] hover:bg-white/[0.1] border border-white/12 hover:border-white/25 shadow-lg ios-glass-card transition-all duration-200 active:scale-[0.99] cursor-pointer min-w-0"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center justify-center w-8 h-8 md:w-11 md:h-11 rounded-xl md:rounded-2xl bg-gradient-to-br from-sky-400/24 to-teal-400/12 border border-sky-300/30 text-sky-200 shadow-inner shrink-0">
                      <Users className="w-4 h-4 md:w-5 md:h-5" />
                    </div>
                    <span className="inline-flex items-center justify-center w-6 h-6 md:w-8 md:h-8 rounded-full bg-white/10 border border-white/10 text-slate-200 group-hover:translate-x-0.5 transition-all duration-200 shrink-0">
                      <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    </span>
                  </div>

                  <h2 className="mt-2.5 md:mt-3.5 font-display font-bold text-sm md:text-xl tracking-tight text-white leading-snug">
                    {t('menu.passPlayTitle')}
                  </h2>
                  <p className="hidden md:block mt-1 text-sm text-slate-300/80 leading-relaxed">
                    {t('menu.passPlayDesc')}
                  </p>
                </div>

                {/* Mobile: 1 compact dynamic timer badge (tapping card opens Quick Timer Sheet) */}
                <div className="mt-2 md:hidden">
                  <span
                    data-testid="menu-passplay-badge-mobile"
                    className="inline-flex items-center gap-1 rounded-full bg-sky-400/14 border border-sky-300/25 px-2 py-0.5 text-[10px] font-semibold text-sky-100 tabular-nums whitespace-nowrap"
                  >
                    {mobilePassPlayBadge}
                  </span>
                </div>

                {/* Desktop: inline segmented timer selector + badges */}
                <div className="hidden md:block mt-3.5 space-y-2">
                  <div
                    role="group"
                    aria-label={t('timer.label')}
                    data-testid="passplay-timer-selector"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                    className="flex items-center gap-1 p-1 rounded-full bg-black/25 border border-white/10"
                  >
                    <Clock className="w-3.5 h-3.5 text-sky-300/90 ml-1.5 mr-0.5 shrink-0" />
                    <div className="grid grid-cols-5 gap-0.5 flex-1">
                      {TIME_CONTROL_OPTIONS.map((sec) => {
                        const label = formatTimeControlLabel(sec);
                        const selected = passPlayTimeControlSec === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            aria-pressed={selected}
                            aria-label={t('timer.ariaSelect', {
                              label: sec === 0 ? t('timer.noTimer') : label,
                            })}
                            data-testid={`passplay-timer-opt-${sec}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onPassPlayTimeControlChange(sec);
                            }}
                            className={`py-1 rounded-full font-mono text-[11px] font-bold tabular-nums transition-all duration-150 active:scale-[0.95] cursor-pointer ${
                              selected
                                ? 'bg-amber-400 text-slate-950 shadow-sm'
                                : 'text-slate-200/85 hover:bg-white/10'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-white/10 border border-white/10 px-3 py-1 text-xs font-medium text-slate-200">
                      {t('menu.twoLocalPlayers')}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-white/[0.06] border border-white/10 px-3 py-1 text-xs font-medium text-slate-300/80">
                      {t('menu.offline')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 3: Tactics Puzzle */}
              <button
                type="button"
                onClick={onOpenPuzzles}
                data-testid="menu-puzzle-card"
                aria-label={t('menu.puzzleAria')}
                className="group flex flex-col justify-between text-left p-3 md:p-5 rounded-2xl md:rounded-3xl backdrop-blur-md bg-gradient-to-br from-amber-400/[0.10] via-white/[0.06] to-white/[0.04] hover:from-amber-400/[0.16] hover:via-white/[0.09] hover:to-white/[0.07] border border-amber-300/30 hover:border-amber-300/60 shadow-lg ios-glass-card transition-all duration-200 active:scale-[0.98] cursor-pointer min-w-0"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center justify-center w-8 h-8 md:w-11 md:h-11 rounded-xl md:rounded-2xl bg-gradient-to-br from-amber-400/28 to-orange-500/15 border border-amber-300/40 text-amber-300 shadow-inner shrink-0">
                      <Zap className="w-4 h-4 md:w-5 md:h-5" />
                    </div>
                    <span className="inline-flex items-center justify-center w-6 h-6 md:w-8 md:h-8 rounded-full bg-white/10 border border-white/10 text-amber-300 group-hover:translate-x-0.5 transition-all duration-200 shrink-0">
                      <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    </span>
                  </div>

                  <h2 className="mt-2.5 md:mt-3.5 font-display font-bold text-sm md:text-xl tracking-tight text-white leading-snug">
                    {t('menu.puzzleTitle')}
                  </h2>
                  <p className="hidden md:block mt-1 text-sm text-slate-300/80 leading-relaxed">
                    {t('menu.puzzleDesc')}
                  </p>
                </div>

                {/* Mobile: 1 compact progress badge */}
                <div className="mt-2 md:hidden">
                  <span
                    data-testid="menu-puzzle-badge-mobile"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-400/18 border border-amber-300/35 px-2 py-0.5 text-[10px] font-bold text-amber-200 tabular-nums whitespace-nowrap"
                  >
                    <span>
                      {puzzleSolvedCount}/{puzzleTotalCount}
                    </span>
                    <span aria-hidden="true">•</span>
                    <span>🔥 {puzzleStreak}</span>
                  </span>
                </div>

                {/* Desktop: full progress pill */}
                <div className="hidden md:flex mt-4 items-center gap-2">
                  <span
                    data-testid="menu-puzzle-progress"
                    className="inline-flex items-center rounded-full bg-amber-400/18 border border-amber-300/35 px-3 py-1 text-xs font-bold text-amber-200 tabular-nums whitespace-nowrap"
                  >
                    {t('menu.puzzleProgress', {
                      solved: puzzleSolvedCount,
                      total: puzzleTotalCount,
                      streak: puzzleStreak,
                    })}
                  </span>
                </div>
              </button>

              {/* Card 4: Profile & Leaderboard */}
              <button
                type="button"
                onClick={onOpenProfile}
                data-testid="menu-profile-card"
                aria-label={t('menu.profileAriaCard')}
                className="group flex flex-col justify-between text-left p-3 md:p-5 rounded-2xl md:rounded-3xl backdrop-blur-md bg-white/[0.07] hover:bg-white/[0.11] border border-white/14 hover:border-emerald-300/45 shadow-lg ios-glass-card transition-all duration-200 active:scale-[0.98] cursor-pointer min-w-0"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    {profile ? (
                      <div className="shrink-0">
                        <span className="md:hidden inline-flex">
                          <PlayerAvatar avatarId={profile.avatarId} size="xs" selected />
                        </span>
                        <span className="hidden md:inline-flex">
                          <PlayerAvatar avatarId={profile.avatarId} size="md" selected />
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center w-8 h-8 md:w-11 md:h-11 rounded-xl md:rounded-2xl bg-gradient-to-br from-emerald-400/24 to-teal-400/12 border border-emerald-300/30 text-emerald-200 shrink-0">
                        <Trophy className="w-4 h-4 md:w-5 md:h-5" />
                      </div>
                    )}
                    <span className="inline-flex items-center justify-center w-6 h-6 md:w-8 md:h-8 rounded-full bg-white/10 border border-white/10 text-slate-200 group-hover:translate-x-0.5 transition-all duration-200 shrink-0">
                      <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    </span>
                  </div>

                  <h2 className="mt-2.5 md:mt-3.5 font-display font-bold text-sm md:text-xl tracking-tight text-white leading-snug">
                    <span className="md:hidden">{t('menu.profileTitleShort')}</span>
                    <span className="hidden md:inline">{t('menu.profileTitle')}</span>
                  </h2>

                  {/* Desktop profile details */}
                  {profile ? (
                    <div className="hidden md:flex mt-1.5 flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate max-w-[140px]">
                        {profile.displayName}
                      </span>
                      <span className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                        {formatShortElo(profile.elo)} {t('common.elo')}
                      </span>
                      <RankBadge elo={profile.elo} size="sm" />
                    </div>
                  ) : (
                    <p className="hidden md:block mt-1 text-sm text-slate-300/80 leading-relaxed">
                      {t('menu.profileDescGuest')}
                    </p>
                  )}
                </div>

                {/* Mobile: 1 compact info row */}
                <div className="mt-2 md:hidden flex flex-wrap items-center gap-1 min-w-0">
                  {profile ? (
                    <>
                      <span className="text-[10px] font-mono font-bold text-amber-300 tabular-nums whitespace-nowrap">
                        {formatShortElo(profile.elo)}
                      </span>
                      <RankBadge elo={profile.elo} size="sm" />
                    </>
                  ) : (
                    <span
                      data-testid="menu-profile-badge-mobile"
                      className="inline-flex items-center rounded-full bg-white/10 border border-white/12 px-2 py-0.5 text-[10px] font-medium text-slate-200 whitespace-nowrap"
                    >
                      {t('menu.profileGuestShort')}
                    </span>
                  )}
                </div>

                {/* Desktop: full badge */}
                <div className="hidden md:flex mt-4 items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-white/10 border border-white/12 px-3 py-1 text-xs font-medium text-slate-200">
                    {t('menu.profileSubNew')}
                  </span>
                </div>
              </button>
            </div>

            <PWAInstallBanner
              iosGuideOpen={iosGuideOpen}
              onIosGuideOpenChange={onIosGuideOpenChange}
            />
          </div>

          {/* Slim MARK ONE Footer */}
          <div className="flex justify-center pt-2 pb-1 md:pt-6 md:pb-0 shrink-0">
            <MarkOneSignatureBadge onClick={onOpenAboutMarkOne} />
          </div>
        </div>
      </main>

      {/* Mobile Quick Timer Sheet for Pass & Play */}
      {isTimerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={t('menu.passPlaySheetTitle')}
          data-testid="passplay-timer-modal"
          onClick={() => setTimerModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl backdrop-blur-xl bg-[#162034]/95 border border-white/18 p-5 shadow-[0_32px_72px_-16px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.22)] animate-modal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-2xl bg-sky-400/18 border border-sky-300/35 text-sky-200 shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-base text-white tracking-tight">
                    {t('menu.passPlaySheetTitle')}
                  </h2>
                  <p className="text-xs text-slate-300/80 leading-snug">
                    {t('menu.passPlaySheetSubtitle')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTimerModalOpen(false)}
                aria-label={t('common.close')}
                data-testid="passplay-sheet-close-btn"
                className="flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 border border-white/12 text-slate-200 transition-all cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              role="group"
              aria-label={t('timer.label')}
              className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-black/30 border border-white/10"
            >
              <Clock className="w-4 h-4 text-sky-300/90 ml-1.5 shrink-0" />
              <div className="grid grid-cols-5 gap-1 flex-1">
                {TIME_CONTROL_OPTIONS.map((sec) => {
                  const label = formatTimeControlLabel(sec);
                  const selected = passPlayTimeControlSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      aria-pressed={selected}
                      aria-label={t('timer.ariaSelect', {
                        label: sec === 0 ? t('timer.noTimer') : label,
                      })}
                      data-testid={`passplay-sheet-timer-opt-${sec}`}
                      onClick={() => onPassPlayTimeControlChange(sec)}
                      className={`py-2 rounded-xl font-mono text-xs font-bold tabular-nums transition-all duration-150 active:scale-[0.95] cursor-pointer ${
                        selected
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : 'text-slate-200/90 hover:bg-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmPassPlayFromSheet}
              data-testid="passplay-sheet-start-btn"
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl font-display font-bold text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_12px_28px_-8px_rgba(245,185,66,0.6),inset_0_1px_0_rgba(255,255,255,0.65)] transition-all active:scale-[0.98] cursor-pointer"
            >
              <span>{t('menu.passPlayStartBtn')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
