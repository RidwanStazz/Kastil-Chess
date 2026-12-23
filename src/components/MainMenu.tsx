import { ChevronRight, Globe, Star, Swords, Trophy, User, Users } from 'lucide-react';
import { formatShortElo } from '../game/accountLogic';
import type { ConnectionMode, PlayerProfile } from '../types/account';
import { PlayerAvatar } from './PlayerAvatar';
import { PWAInstallBanner } from './PWAInstallBanner';

interface MainMenuProps {
  clearedStages: number;
  totalStages: number;
  totalStars: number;
  maxStars: number;
  profile: PlayerProfile | null;
  connectionMode: ConnectionMode;
  onOpenCampaign: () => void;
  onStartPassAndPlay: () => void;
  onOpenProfile: () => void;
  onOpenMultiplayer: () => void;
  onOpenAuth: () => void;
}

export function MainMenu({
  clearedStages,
  totalStages,
  totalStars,
  maxStars,
  profile,
  connectionMode,
  onOpenCampaign,
  onStartPassAndPlay,
  onOpenProfile,
  onOpenMultiplayer,
  onOpenAuth,
}: MainMenuProps) {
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
              aria-label={profile ? `Buka profil ${profile.displayName}` : 'Masuk atau daftar akun'}
              className="inline-flex items-center gap-2 rounded-full bg-white/[0.1] hover:bg-white/[0.16] border border-white/15 pl-1.5 pr-3 py-1 text-xs font-medium text-white transition-all duration-200 active:scale-[0.98] max-w-full cursor-pointer"
            >
              {profile ? (
                <>
                  <PlayerAvatar avatarId={profile.avatarId} size="xs" />
                  <span className="truncate max-w-[78px] sm:max-w-[120px] font-semibold">
                    {profile.displayName}
                  </span>
                  <span className="hidden sm:inline-flex rounded-full bg-amber-400/18 border border-amber-300/30 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300 tabular-nums shrink-0">
                    {formatShortElo(profile.elo)}
                  </span>
                </>
              ) : (
                <>
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-white/12 text-amber-300 shrink-0">
                    <User className="w-3.5 h-3.5" />
                  </span>
                  <span className="whitespace-nowrap font-semibold">Masuk</span>
                  <span className="hidden sm:inline text-[11px] text-slate-300/80 whitespace-nowrap">
                    / Tamu
                  </span>
                </>
              )}
            </button>
          </div>

          <span className="font-display font-bold text-sm sm:text-base tracking-tight text-white whitespace-nowrap text-center">
            Kastil Chess
          </span>

          <div className="flex items-center justify-end gap-1.5 sm:gap-2">
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold text-slate-100 tabular-nums whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                {clearedStages}/{totalStages}
              </span>
              <span className="font-medium text-slate-300/85">Selesai</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold text-slate-100 tabular-nums whitespace-nowrap">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
              <span>
                {totalStars}/{maxStars}
              </span>
              <span className="hidden sm:inline font-medium text-slate-300/85">Bintang</span>
            </span>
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
            Kastil Chess
          </h1>
          <p className="mt-2.5 text-sm sm:text-[15px] text-slate-300/80 text-center max-w-md">
            Pengalaman catur kompetitif bergaya modern dengan efek benturan 2D dan lima lawan AI berjenjang.
          </p>

          {/* Primary Play Mode Cards (Vertical sleek iOS stack on mobile, 2 balanced glass cards on desktop) */}
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-8">
            <button
              type="button"
              data-start="true"
              onClick={onOpenCampaign}
              aria-label="Buka mode Campaign VS AI"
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
                  Campaign VS AI
                </h2>
                <p className="mt-1.5 text-sm text-slate-300/80 leading-relaxed">
                  Tantang 5 karakter AI dari Rookie Bot hingga Grandmaster Boss.
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-300/25 px-3 py-1 text-xs font-semibold text-amber-300 tabular-nums">
                  {clearedStages}/{totalStages} Selesai
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-3 py-1 text-xs font-medium text-slate-200 tabular-nums">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  {totalStars}/{maxStars}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={onStartPassAndPlay}
              aria-label="Mulai mode Pass and Play 2 pemain lokal"
              className="group relative flex flex-col justify-between text-left p-5 rounded-3xl backdrop-blur-md bg-white/[0.06] hover:bg-white/[0.1] border border-white/12 hover:border-white/25 shadow-lg ios-glass-card transition-all duration-200 active:scale-[0.98] cursor-pointer"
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
                  Pass &amp; Play
                </h2>
                <p className="mt-1.5 text-sm text-slate-300/80 leading-relaxed">
                  Main bergantian 2 pemain dalam satu layar secara lokal &amp; offline.
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-white/10 border border-white/10 px-3 py-1 text-xs font-medium text-slate-200">
                  2 Pemain Lokal
                </span>
                <span className="inline-flex items-center rounded-full bg-white/[0.06] border border-white/10 px-3 py-1 text-xs font-medium text-slate-300/80">
                  Offline
                </span>
              </div>
            </button>
          </div>

          {/* Secondary Modes: Unlocked Profil & Peringkat + Upcoming Multiplayer */}
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3.5">
            <button
              type="button"
              onClick={onOpenProfile}
              data-testid="menu-profile-card"
              aria-label="Buka Profil dan Peringkat Leaderboard"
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
                    Profil &amp; Peringkat
                  </p>
                  <p className="text-xs text-slate-300/80 truncate">
                    {profile
                      ? `${profile.displayName} · ${formatShortElo(profile.elo)} ELO`
                      : connectionMode === 'cloud'
                        ? 'Cloud D1 · Avatar & Leaderboard'
                        : 'Avatar, Statistik & Leaderboard'}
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
              aria-label="Buka Lobby Multiplayer Online"
              className="group flex items-center justify-between gap-3 px-4 py-3.5 rounded-3xl backdrop-blur-md bg-white/[0.07] hover:bg-white/[0.11] border border-white/14 hover:border-sky-300/50 shadow-lg ios-glass-card text-left transition-all duration-200 active:scale-[0.98] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-400/28 to-sky-400/14 border border-sky-300/35 text-sky-200 shrink-0">
                  <Globe className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    Multiplayer Online
                  </p>
                  <p className="text-xs text-slate-300/80 truncate">
                    {connectionMode === 'cloud'
                      ? 'Mabar Room Code · Cloud D1'
                      : 'Mabar Room Code · Siap Uji'}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 border border-white/10 text-sky-200 group-hover:translate-x-0.5 transition-all duration-200 shrink-0">
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          </div>

          <PWAInstallBanner />
        </div>
      </main>
    </div>
  );
}
