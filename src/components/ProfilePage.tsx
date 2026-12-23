import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Crown,
  Edit3,
  Globe,
  History,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
  User,
} from 'lucide-react';
import { calculateWinRate, formatShortElo } from '../game/accountLogic';
import { AVATAR_OPTIONS } from '../game/avatars';
import {
  formatShortHistoryDate,
  getOpponentNameFromRecord,
  type MatchHistoryRecord,
} from '../game/matchHistory';
import { getRankTier } from '../game/rankTier';
import { translateServiceMessage } from '../i18n/i18nLogic';
import { useLanguage } from '../i18n/LanguageContext';
import type { TranslationKey } from '../i18n/types';
import type {
  AuthModalMode,
  AvatarId,
  ConnectionMode,
  LeaderboardEntry,
  PlayerProfile,
} from '../types/account';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MarkOneSignatureBadge } from './MarkOneBrand';
import { PlayerAvatar } from './PlayerAvatar';
import { RankBadge } from './RankBadge';

interface ProfilePageProps {
  profile: PlayerProfile | null;
  connectionMode: ConnectionMode;
  totalStars: number;
  maxStars: number;
  clearedStages: number;
  totalStages: number;
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  matchHistory: MatchHistoryRecord[];
  onOpenReplay: (record: MatchHistoryRecord) => void;
  onBack: () => void;
  onOpenAuth: (mode: AuthModalMode) => void;
  onOpenServerSettings?: () => void;
  onOpenAboutMarkOne?: () => void;
  onUpdateProfile: (patch: { displayName?: string; avatarId?: AvatarId }) => Promise<string | null>;
  onLogout: () => void;
  onRefreshLeaderboard: () => void;
}

export function ProfilePage({
  profile,
  connectionMode,
  totalStars,
  maxStars,
  clearedStages,
  totalStages,
  leaderboard,
  leaderboardLoading,
  matchHistory,
  onOpenReplay,
  onBack,
  onOpenAuth,
  onOpenServerSettings,
  onOpenAboutMarkOne,
  onUpdateProfile,
  onLogout,
  onRefreshLeaderboard,
}: ProfilePageProps) {
  const { lang, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'profile' | 'leaderboard' | 'history'>('profile');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile?.displayName ?? '');
  const [saveMessageKey, setSaveMessageKey] = useState<
    'profile.nameSaved' | 'profile.avatarSaved' | null
  >(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNameDraft(profile?.displayName ?? '');
  }, [profile?.displayName]);

  const handleSaveName = async () => {
    if (!profile) return;
    setSaveError(null);
    setSaveMessageKey(null);
    setSaving(true);
    try {
      const err = await onUpdateProfile({ displayName: nameDraft });
      if (err) {
        setSaveError(err);
      } else {
        setEditingName(false);
        setSaveMessageKey('profile.nameSaved');
        globalThis.setTimeout(() => setSaveMessageKey(null), 2200);
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePickAvatar = async (avatarId: AvatarId) => {
    if (!profile || profile.avatarId === avatarId) return;
    setSaveError(null);
    const err = await onUpdateProfile({ avatarId });
    if (err) {
      setSaveError(err);
    } else {
      setSaveMessageKey('profile.avatarSaved');
      globalThis.setTimeout(() => setSaveMessageKey(null), 1800);
    }
  };

  const winRate = profile ? calculateWinRate(profile.wins, profile.draws, profile.losses) : 0;
  const totalGames = profile ? profile.wins + profile.draws + profile.losses : 0;
  const localizedSaveError = translateServiceMessage(lang, saveError);
  const rankTierInfo = getRankTier(profile?.elo ?? 800);

  return (
    <div
      className="relative min-h-[100dvh] w-full flex flex-col overflow-x-hidden"
      data-testid="profile-page"
    >
      {/* Ambient radial backdrop glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[340px] rounded-full bg-sky-500/14 blur-[110px]" />
        <div className="absolute bottom-16 right-[-80px] w-[360px] h-[280px] rounded-full bg-amber-400/8 blur-[100px]" />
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
            {t('profile.title')}
          </h1>

          <div className="flex items-center justify-end gap-1.5">
            <span
              data-testid="connection-status-badge"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 sm:px-3 py-1 text-[10px] sm:text-xs font-semibold whitespace-nowrap ${
                connectionMode === 'cloud'
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-sky-500/15 border-sky-400/30 text-sky-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  connectionMode === 'cloud' ? 'bg-emerald-400' : 'bg-sky-400'
                }`}
              />
              <span className="hidden sm:inline">
                {connectionMode === 'cloud' ? t('common.cloudConnected') : t('common.localPreview')}
              </span>
              <span className="sm:hidden">
                {connectionMode === 'cloud' ? t('common.cloudShort') : t('common.localShort')}
              </span>
            </span>

            {onOpenServerSettings && (
              <button
                type="button"
                onClick={onOpenServerSettings}
                aria-label={t('mp.serverSettingsAria')}
                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 border border-white/15 text-slate-200 transition-all duration-200 active:scale-[0.98] cursor-pointer shrink-0"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full px-3.5 sm:px-6 py-5 sm:py-7 safe-area-bottom">
        <div className="max-w-2xl mx-auto space-y-4">
          {/* Segmented Pill Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-full backdrop-blur-md bg-white/[0.08] border border-white/12">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              aria-pressed={activeTab === 'profile'}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-4 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">{t('profile.tabProfile')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('leaderboard');
                onRefreshLeaderboard();
              }}
              aria-pressed={activeTab === 'leaderboard'}
              data-testid="leaderboard-tab-btn"
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-4 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                activeTab === 'leaderboard'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate whitespace-nowrap">
                {t('profile.tabLeaderboard')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              aria-pressed={activeTab === 'history'}
              data-testid="history-tab-btn"
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-4 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <History className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate whitespace-nowrap">
                {t('profile.tabHistory')}
              </span>
            </button>
          </div>

          {activeTab === 'profile' ? (
            <div className="space-y-4">
              {/* Identity Hero Card */}
              {profile ? (
                <section className="rounded-3xl backdrop-blur-md bg-white/[0.07] border border-white/12 p-5 shadow-lg ios-glass-card">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <PlayerAvatar avatarId={profile.avatarId} size="xl" selected />

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <RankBadge elo={profile.elo} size="md" />
                        {profile.isGuest ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/15 border border-sky-300/30 px-2.5 py-0.5 text-[11px] font-medium text-sky-200">
                            <Sparkles className="w-3 h-3" />
                            {t('profile.guestBadge')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 border border-emerald-300/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                            <Shield className="w-3 h-3" />
                            {t('profile.registeredBadge')}
                          </span>
                        )}
                      </div>

                      {editingName ? (
                        <div className="flex items-center gap-2 mt-1.5">
                          <input
                            type="text"
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            maxLength={32}
                            aria-label={t('profile.editNameInputAria')}
                            className="flex-1 min-w-0 rounded-full bg-white/[0.08] border border-amber-300/50 focus:outline-none px-3.5 py-1.5 text-sm font-semibold text-white"
                          />
                          <button
                            type="button"
                            onClick={handleSaveName}
                            disabled={saving}
                            aria-label={t('profile.saveNameAria')}
                            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-amber-400 text-slate-950 hover:bg-amber-300 transition-all active:scale-[0.98] cursor-pointer shrink-0"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h2 className="font-display font-bold text-2xl text-white tracking-tight truncate">
                            {profile.displayName}
                          </h2>
                          <button
                            type="button"
                            onClick={() => setEditingName(true)}
                            aria-label={t('profile.editNameAria')}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/10 hover:bg-white/18 border border-white/10 text-slate-200 transition-all active:scale-[0.98] cursor-pointer shrink-0"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <p className="text-xs text-slate-300/75 font-mono mt-0.5">
                        @{profile.username}
                      </p>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-white/10">
                    {profile.isGuest && (
                      <button
                        type="button"
                        onClick={() => onOpenAuth('upgrade')}
                        data-testid="upgrade-guest-btn"
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full font-display font-bold text-xs sm:text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_8px_22px_-8px_rgba(245,185,66,0.55)] transition-all duration-200 active:scale-[0.98] cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{t('profile.upgradeGuest')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/15 text-white transition-all duration-200 active:scale-[0.98] cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>{t('profile.switchAccount')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/22 border border-rose-400/25 text-rose-200 transition-all duration-200 active:scale-[0.98] cursor-pointer ml-auto"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{t('profile.logout')}</span>
                    </button>
                  </div>

                  {saveMessageKey && (
                    <p className="mt-3 text-xs font-medium text-emerald-300">
                      {t(saveMessageKey)}
                    </p>
                  )}
                  {localizedSaveError && (
                    <p role="alert" className="mt-3 text-xs font-medium text-rose-300">
                      {localizedSaveError}
                    </p>
                  )}
                </section>
              ) : (
                <section className="rounded-3xl backdrop-blur-md bg-white/[0.07] border border-white/12 p-6 text-center shadow-lg ios-glass-card">
                  <div className="mx-auto flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400/25 to-amber-500/10 border border-amber-300/35 text-amber-300 mb-3">
                    <User className="w-8 h-8" />
                  </div>
                  <h2 className="font-display font-bold text-xl text-white tracking-tight">
                    {t('profile.notLoggedInTitle')}
                  </h2>
                  <p className="text-sm text-slate-300/80 mt-1 max-w-sm mx-auto">
                    {t('profile.notLoggedInDesc')}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full font-display font-bold text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_10px_24px_-8px_rgba(245,185,66,0.55)] transition-all duration-200 active:scale-[0.98] cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>{t('profile.loginRegisterGuest')}</span>
                    </button>
                  </div>
                </section>
              )}

              {/* Rank Tier Progress Bar Card */}
              <section
                data-testid="rank-progress-card"
                className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-4 sm:p-5 shadow-lg space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {t('rank.tierHeader')}
                    </p>
                    <p className="font-display font-bold text-sm sm:text-base text-white mt-0.5">
                      {rankTierInfo.isMaxTier
                        ? t('rank.maxTier')
                        : t('rank.progressToNext', {
                            needed: rankTierInfo.eloToNext,
                            tier: t(`rank.tier.${rankTierInfo.nextTier!.id}` as TranslationKey),
                          })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                      {formatShortElo(rankTierInfo.elo)} {t('common.elo')}
                    </span>
                    <RankBadge elo={rankTierInfo.elo} size="sm" />
                  </div>
                </div>

                <div
                  role="progressbar"
                  aria-valuenow={rankTierInfo.progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={
                    rankTierInfo.isMaxTier
                      ? t('rank.maxTier')
                      : t('rank.progressAria', {
                          tier: t(`rank.tier.${rankTierInfo.nextTier!.id}` as TranslationKey),
                          pct: rankTierInfo.progressPct,
                        })
                  }
                  className={`h-2.5 w-full rounded-full border overflow-hidden ${rankTierInfo.barTrackClass}`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${rankTierInfo.barClass}`}
                    style={{ width: `${rankTierInfo.progressPct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                  <span>{t(`rank.tier.${rankTierInfo.id}` as TranslationKey)}</span>
                  <span>
                    {rankTierInfo.isMaxTier
                      ? t('rank.maxTierSub')
                      : `${rankTierInfo.progressPct}% • ${formatShortElo(rankTierInfo.nextTier!.minElo)} ELO`}
                  </span>
                </div>
              </section>

              {/* App Language Settings Card (iOS Frosted Glass) */}
              <section
                data-testid="profile-language-card"
                className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-4 sm:p-5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center justify-center w-10 h-10 rounded-2xl bg-sky-400/14 border border-sky-300/25 text-sky-300 shrink-0">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-sm sm:text-base text-white tracking-tight">
                      {t('lang.settingsTitle')}
                    </h3>
                    <p className="text-xs text-slate-300/75 leading-snug">
                      {t('lang.settingsSubtitle')}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 self-end sm:self-center">
                  <LanguageSwitcher />
                </div>
              </section>

              {/* 4 iOS Stat Cards */}
              <section
                aria-label={t('profile.statsAria')}
                className="grid grid-cols-2 sm:grid-cols-4 gap-3"
              >
                <div className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-4 shadow-lg">
                  <div className="flex items-center justify-between text-amber-300 mb-2">
                    <TrendingUp className="w-4 h-4" />
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-300/75">
                      {t('common.elo')}
                    </span>
                  </div>
                  <p className="font-display font-bold text-2xl text-white tabular-nums leading-none">
                    {formatShortElo(profile?.elo ?? 800)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">{t('profile.eloSubtitle')}</p>
                </div>

                <div className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-4 shadow-lg">
                  <div className="flex items-center justify-between text-sky-300 mb-2">
                    <Trophy className="w-4 h-4" />
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-300/75">
                      {t('profile.wdlHeader')}
                    </span>
                  </div>
                  <p className="font-display font-bold text-xl sm:text-2xl text-white tabular-nums leading-none">
                    {profile ? `${profile.wins}/${profile.draws}/${profile.losses}` : '0/0/0'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {t('profile.totalMatch', { count: totalGames })}
                  </p>
                </div>

                <div className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-4 shadow-lg">
                  <div className="flex items-center justify-between text-emerald-300 mb-2">
                    <Crown className="w-4 h-4" />
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-300/75">
                      {t('profile.winRateHeader')}
                    </span>
                  </div>
                  <p className="font-display font-bold text-2xl text-white tabular-nums leading-none">
                    {winRate}%
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">{t('profile.winRateSub')}</p>
                </div>

                <div className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-4 shadow-lg">
                  <div className="flex items-center justify-between text-amber-400 mb-2">
                    <Star className="w-4 h-4 fill-amber-400" />
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-300/75">
                      {t('profile.campaignHeader')}
                    </span>
                  </div>
                  <p className="font-display font-bold text-2xl text-white tabular-nums leading-none">
                    {totalStars}/{maxStars}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {t('profile.campaignSub', { cleared: clearedStages, total: totalStages })}
                  </p>
                </div>
              </section>

              {/* Avatar Picker Grid (6 Premium Chess/Royal Avatars) */}
              {profile && (
                <section className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-5 shadow-lg">
                  <div className="flex items-center justify-between mb-3.5">
                    <div>
                      <h3 className="font-display font-bold text-base text-white tracking-tight">
                        {t('profile.avatarPickerTitle')}
                      </h3>
                      <p className="text-xs text-slate-300/75">
                        {t('profile.avatarPickerSub')}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {AVATAR_OPTIONS.map((option) => {
                      const active = profile.avatarId === option.id;
                      const avatarTitle = t(`avatar.${option.id}.title` as TranslationKey);
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handlePickAvatar(option.id)}
                          aria-pressed={active}
                          aria-label={t('profile.avatarPickAria', { label: option.label })}
                          className={`flex flex-col sm:flex-row items-center text-center sm:text-left gap-2 sm:gap-3 p-3 rounded-2xl border transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                            active
                              ? 'bg-white/[0.13] border-amber-300/75 shadow-[0_10px_24px_-12px_rgba(245,185,66,0.45)]'
                              : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/10'
                          }`}
                        >
                          <PlayerAvatar avatarId={option.id} size="md" selected={active} />
                          <div className="min-w-0 w-full">
                            <p className="text-xs font-bold text-white leading-tight">
                              {option.label}
                            </p>
                            <p className="text-[11px] text-slate-300/75 leading-tight mt-0.5">
                              {avatarTitle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          ) : activeTab === 'leaderboard' ? (
            /* Leaderboard Top Players Tab */
            <section className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-4 sm:p-5 shadow-lg">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="font-display font-bold text-lg text-white tracking-tight">
                    {t('profile.leaderboardTitle')}
                  </h2>
                  <p className="text-xs text-slate-300/75">
                    {connectionMode === 'cloud'
                      ? t('profile.leaderboardSubCloud')
                      : t('profile.leaderboardSubLocal')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onRefreshLeaderboard}
                  aria-label={t('profile.refreshLeaderboardAria')}
                  disabled={leaderboardLoading}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 border border-white/12 text-white transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-4 h-4 ${leaderboardLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {leaderboard.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-300/75">
                  {t('profile.leaderboardEmpty')}
                </div>
              ) : (
                <ol className="space-y-2">
                  {leaderboard.map((entry) => {
                    const isMe = profile?.id === entry.id;
                    const rankBadgeClass =
                      entry.rank === 1
                        ? 'bg-amber-400/25 border-amber-300/60 text-amber-200'
                        : entry.rank === 2
                          ? 'bg-slate-200/20 border-slate-200/45 text-slate-100'
                          : entry.rank === 3
                            ? 'bg-orange-500/20 border-orange-300/45 text-orange-200'
                            : 'bg-white/[0.08] border-white/10 text-slate-300';

                    return (
                      <li
                        key={entry.id}
                        className={`flex items-center gap-2.5 sm:gap-3 px-3 py-2.5 rounded-2xl border transition-all ${
                          isMe
                            ? 'bg-amber-400/12 border-amber-300/50 shadow-[0_8px_22px_-12px_rgba(245,185,66,0.4)]'
                            : 'bg-white/[0.04] border-white/[0.08]'
                        }`}
                      >
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-full border text-xs font-mono font-bold tabular-nums shrink-0 ${rankBadgeClass}`}
                        >
                          {entry.rank}
                        </span>

                        <PlayerAvatar
                          avatarId={entry.avatarId}
                          size="sm"
                          selected={isMe || entry.rank === 1}
                        />

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-bold text-white truncate max-w-[140px] sm:max-w-none">
                              {entry.displayName}
                            </p>
                            <RankBadge elo={entry.elo} size="sm" />
                            {isMe && (
                              <span className="rounded-full bg-amber-400/25 border border-amber-300/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 shrink-0">
                                {t('common.you')}
                              </span>
                            )}
                            {entry.isGuest && (
                              <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300 shrink-0">
                                {t('common.guest')}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono tabular-nums text-slate-300/75 mt-0.5">
                            {entry.wins}
                            {t('common.winsShort')} · {entry.draws}
                            {t('common.drawsShort')} · {entry.losses}
                            {t('common.lossesShort')}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="inline-flex items-center rounded-full bg-white/10 border border-white/12 px-2.5 py-1 text-xs font-mono font-bold text-amber-300 tabular-nums">
                            {formatShortElo(entry.elo)} {t('common.elo')}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          ) : (
            /* Match History Tab */
            <section
              data-testid="match-history-section"
              className="rounded-3xl backdrop-blur-md bg-white/[0.06] border border-white/10 p-4 sm:p-5 shadow-lg"
            >
              <div className="mb-4">
                <h2 className="font-display font-bold text-lg text-white tracking-tight">
                  {t('history.title')}
                </h2>
                <p className="text-xs text-slate-300/75">{t('history.subtitle')}</p>
              </div>

              {matchHistory.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                  <History className="w-8 h-8 text-slate-400/70 mx-auto mb-2.5" />
                  <p className="text-sm font-semibold text-white">{t('history.emptyTitle')}</p>
                  <p className="text-xs text-slate-300/75 mt-1 max-w-xs mx-auto">
                    {t('history.emptySub')}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {matchHistory.map((rec) => {
                    const opponentLabel =
                      rec.mode === 'pass_play'
                        ? `${rec.whiteName} vs ${rec.blackName}`
                        : t('history.vsLabel', { name: getOpponentNameFromRecord(rec) });
                    const modeLabel = t(`history.mode.${rec.mode}` as TranslationKey);
                    const resultLabel = t(`history.result.${rec.result}` as TranslationKey);
                    const resultClass =
                      rec.result === 'win'
                        ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200'
                        : rec.result === 'loss'
                          ? 'bg-rose-500/18 border-rose-400/40 text-rose-200'
                          : 'bg-slate-200/12 border-white/20 text-slate-200';
                    const shortDate = formatShortHistoryDate(rec.dateIso, lang);

                    return (
                      <li
                        key={rec.id}
                        data-testid={`history-row-${rec.id}`}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.08] border border-white/10 transition-colors"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${resultClass}`}
                            >
                              {resultLabel}
                            </span>
                            <span className="inline-flex items-center rounded-full bg-white/[0.08] border border-white/12 px-2 py-0.5 text-[10px] font-medium text-slate-200 whitespace-nowrap">
                              {modeLabel}
                            </span>
                            {typeof rec.eloDelta === 'number' && (
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-mono font-bold tabular-nums whitespace-nowrap ${
                                  rec.eloDelta > 0
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : rec.eloDelta < 0
                                      ? 'bg-rose-500/15 text-rose-300'
                                      : 'bg-white/10 text-slate-300'
                                }`}
                              >
                                {rec.eloDelta > 0 ? `+${rec.eloDelta}` : rec.eloDelta} {t('common.elo')}
                              </span>
                            )}
                          </div>

                          <p className="font-display font-bold text-sm text-white truncate">
                            {opponentLabel}
                          </p>

                          <p className="text-[11px] font-mono text-slate-300/75 tabular-nums">
                            {shortDate} • {t('history.movesCount', { count: rec.moveCount })}
                          </p>
                        </div>

                        <button
                          type="button"
                          data-testid={`history-replay-btn-${rec.id}`}
                          onClick={() => onOpenReplay(rec)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full font-display font-bold text-xs bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_8px_20px_-8px_rgba(245,185,66,0.5)] transition-all active:scale-[0.98] cursor-pointer shrink-0 self-end sm:self-center"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{t('history.replayBtn')}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          <div className="pt-2 pb-4 flex justify-center">
            <MarkOneSignatureBadge onClick={onOpenAboutMarkOne} />
          </div>
        </div>
      </main>
    </div>
  );
}
