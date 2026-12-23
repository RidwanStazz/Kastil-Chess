import { ChevronRight, Clock, Globe, Palette, Star, Swords, Trophy, User, Users, Zap } from 'lucide-react';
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
}: MainMenuProps) {
  const { t } = useLanguage();
  const { openSheet: openCustomization } = useCustomization();

  return (
    <div
      className="relative min-h-[100dvh] w-full flex flex-col overflow-x-hidden"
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
      <header className="sticky top-0 z-30 safe-area-top pb-3 px-3 sm:px-6 backdrop-blur-xl bg-white/[0.06] border-b border-white/10">
        <div className="max-w-4xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2">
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
              className="inline-flex items-center gap-2 rounded-full bg-white/[0.1] hover:bg-white/[0.16] border border-white/15 pl-1.5 pr-3 py-1 text-xs font-medium text-white transition-all duration-200 active:scale-[0.98] max-w-full cursor-pointer"
            >
              {profile ? (
                <>
                  <PlayerAvatar avatarId={profile.avatarId} size="xs" />
                  <span className="truncate max-w-[74px] sm:max-w-[120px] font-semibold">
                    {profile.displayName}
                  </span>
                  <span className="hidden md:inline-flex rounded-full bg-amber-400/18 border border-amber-300/30 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300 tabular-nums shrink-0">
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

          <span className="font-display font-bold text-sm sm:text-base tracking-tight text-white whitespace-nowrap text-center">
            {t('app.name')}
          </span>

          <div className="flex items-center justify-end gap-1.5 sm:gap-2">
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
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-8 sm:py-12 safe-area-bottom">
        <div className="w-full max-w-2xl flex flex-col items-center">
          {/* App Icon Emblem (Apple Arcade Rounded Squircle Style) */}
          <div className="flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 rounded-[26px] backdrop-blur-xl bg-gradient-to-b from-white/16 to-white/[0.05] border border-white/20 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.3)] mb-5">
            <svg
              viewBox="0 0 88 88"
              className="w-14 h-14 sm:w-16 sm:h-16 drop-shadow-[0_6px_16px_rgba(245,185,66,0.32)]"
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

          <h1
            className="font-display font-bold text-white tracking-tight leading-none text-center"
            style={{ fontSize: 'clamp(2.35rem, 6vw, 3.6rem)', textWrap: 'balance' }}
          >
            {t('app.name')}
          </h1>
          <p className="mt-2.5 text-sm sm:text-[15px] text-slate-300/80 text-center max-w-md">
            {t('menu.heroSubtitle')}
          </p>

          {/* Primary Play Mode Cards */}
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-8">
            <button
              type="button"
              data-start="true"
              onClick={onOpenCampaign}
              aria-label={t('menu.campaignAria')}
              className="group relative flex flex-col justify-between text-left p-5 rounded-3xl backdrop-blur-md bg-white/[0.08] hover:bg-white/[0.11] border border-amber-300/35 hover:border-amber-300/65 shadow-lg ios-glass-card transition-all duration-200 active:scale-[0.98] cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400/28 to-amber-500/10 border border-amber-300/35 text-amber-300 shadow-inner">
                    <Swords className="w-6 h-6" />
                  </div>
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 border border-white/10 text-amber-300 group-hover:translate-x-0.5 transition-all duration-200">
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>

                <h2 className="mt-4 font-display font-bold text-xl tracking-tight text-white">
                  {t('menu.campaignTitle')}
                </h2>
                <p className="mt-1.5 text-sm text-slate-300/80 leading-relaxed">
                  {t('menu.campaignDesc')}
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-300/25 px-3 py-1 text-xs font-semibold text-amber-300 tabular-nums">
                  {t('common.clearedCount', { cleared: clearedStages, total: totalStages })}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-3 py-1 text-xs font-medium text-slate-200 tabular-nums">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  {totalStars}/{maxStars}
                </span>
              </div>
            </button>

            <div
              role="button"
              tabIndex={0}
              onClick={onStartPassAndPlay}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onStartPassAndPlay();
                }
              }}
              aria-label={t('menu.passPlayAria')}
              data-testid="menu-passplay-card"
              className="group relative flex flex-col justify-between text-left p-5 rounded-3xl backdrop-blur-md bg-white/[0.06] hover:bg-white/[0.1] border border-white/12 hover:border-white/25 shadow-lg ios-glass-card transition-all duration-200 active:scale-[0.99] cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-400/24 to-teal-400/12 border border-sky-300/30 text-sky-200 shadow-inner">
                    <Users className="w-6 h-6" />
                  </div>
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 border border-white/10 text-slate-200 group-hover:translate-x-0.5 transition-all duration-200">
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>

                <h2 className="mt-4 font-display font-bold text-xl tracking-tight text-white">
                  {t('menu.passPlayTitle')}
                </h2>
                <p className="mt-1.5 text-sm text-slate-300/80 leading-relaxed">
                  {t('menu.passPlayDesc')}
                </p>
              </div>

              <div className="mt-4 space-y-2.5">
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
          </div>

          {/* Tactics Puzzle Featured Glass Card */}
          <button
            type="button"
            onClick={onOpenPuzzles}
            data-testid="menu-puzzle-card"
            aria-label={t('menu.puzzleAria')}
            className="group w-full mt-3.5 flex items-center justify-between gap-3.5 px-5 py-4 rounded-3xl backdrop-blur-md bg-gradient-to-r from-amber-400/[0.11] via-white/[0.07] to-white/[0.05] hover:from-amber-400/[0.17] hover:via-white/[0.1] hover:to-white/[0.08] border border-amber-300/35 hover:border-amber-300/65 shadow-lg ios-glass-card text-left transition-all duration-200 active:scale-[0.98] cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400/30 to-orange-500/15 border border-amber-300/40 text-amber-300 shrink-0 shadow-inner">
                <Zap className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display font-bold text-base sm:text-lg text-white tracking-tight">
                    {t('menu.puzzleTitle')}
                  </p>
                  <span
                    data-testid="menu-puzzle-progress"
                    className="inline-flex items-center rounded-full bg-amber-400/18 border border-amber-300/35 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 tabular-nums whitespace-nowrap"
                  >
                    {t('menu.puzzleProgress', {
                      solved: puzzleSolvedCount,
                      total: puzzleTotalCount,
                      streak: puzzleStreak,
                    })}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300/80 mt-0.5 leading-snug">
                  {t('menu.puzzleDesc')}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 border border-white/10 text-amber-300 group-hover:translate-x-0.5 transition-all duration-200 shrink-0">
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>

          {/* Secondary Modes */}
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3.5">
            <button
              type="button"
              onClick={onOpenProfile}
              data-testid="menu-profile-card"
              aria-label={t('menu.profileAriaCard')}
              className="group flex items-center justify-between gap-3 px-4 py-3.5 rounded-3xl backdrop-blur-md bg-white/[0.07] hover:bg-white/[0.11] border border-white/14 hover:border-amber-300/45 shadow-lg ios-glass-card text-left transition-all duration-200 active:scale-[0.98] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                {profile ? (
                  <PlayerAvatar avatarId={profile.avatarId} size="sm" />
                ) : (
                  <div className="flex items-center justify-center w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400/24 to-teal-400/12 border border-emerald-300/30 text-emerald-200 shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    {t('menu.profileTitle')}
                  </p>
                  <p className="text-xs text-slate-300/80 truncate">
                    {profile
                      ? `${profile.displayName} · ${formatShortElo(profile.elo)} ${t('common.elo')}`
                      : connectionMode === 'cloud'
                        ? t('menu.profileSubCloud')
                        : t('menu.profileSubLocal')}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 border border-white/10 text-slate-200 group-hover:translate-x-0.5 transition-all duration-200 shrink-0">
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenMultiplayer}
              data-testid="menu-multiplayer-card"
              aria-label={t('menu.mpAriaCard')}
              className="group flex items-center justify-between gap-3 px-4 py-3.5 rounded-3xl backdrop-blur-md bg-white/[0.07] hover:bg-white/[0.11] border border-white/14 hover:border-sky-300/50 shadow-lg ios-glass-card text-left transition-all duration-200 active:scale-[0.98] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-400/28 to-sky-400/14 border border-sky-300/35 text-sky-200 shrink-0">
                  <Globe className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    {t('menu.mpTitle')}
                  </p>
                  <p className="text-xs text-slate-300/80 truncate">
                    {connectionMode === 'cloud'
                      ? t('menu.mpSubCloud')
                      : t('menu.mpSubLocal')}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 border border-white/10 text-sky-200 group-hover:translate-x-0.5 transition-all duration-200 shrink-0">
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          </div>

          <PWAInstallBanner
            iosGuideOpen={iosGuideOpen}
            onIosGuideOpenChange={onIosGuideOpenChange}
          />

          <div className="mt-6 flex justify-center">
            <MarkOneSignatureBadge onClick={onOpenAboutMarkOne} />
          </div>
        </div>
      </main>
    </div>
  );
}
