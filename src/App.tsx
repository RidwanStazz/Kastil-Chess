import {
  ChevronLeft,
  Flag,
  FlipVertical2,
  History,
  RotateCcw,
  Star,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { CampaignSelect } from './components/CampaignSelect';
import { ChessBoard } from './components/ChessBoard';
import { GameOverModal } from './components/GameOverModal';
import { MainMenu } from './components/MainMenu';
import { MoveHistoryPanel } from './components/MoveHistoryPanel';
import { PlayerStrip } from './components/PlayerStrip';
import { ProfilePage } from './components/ProfilePage';
import { PromotionModal } from './components/PromotionModal';
import { applyEloUpdate } from './game/accountLogic';
import { getStageById } from './game/campaignConfig';
import { getOutcomeLabelId } from './game/chessRules';
import {
  applyCampaignMatchResult,
  getCampaignSummaryStats,
  loadCampaignProgress,
  saveCampaignProgress,
} from './game/progressStore';
import { useChessGame, type CampaignMatchOutcomeMeta } from './hooks/useChessGame';
import {
  fetchLeaderboard,
  getConnectionMode,
  loadActiveLocalProfile,
  loginAccount,
  loginAsGuest,
  logoutAccount,
  probeCloudConnection,
  recordMatchOutcome,
  registerAccount,
  updatePlayerProfile,
  upgradeGuestAccount,
} from './services/accountService';
import type {
  AuthModalMode,
  AvatarId,
  ConnectionMode,
  LeaderboardEntry,
  PlayerProfile,
} from './types/account';
import type {
  AppScreen,
  CampaignProgressState,
  CampaignStageConfig,
  ColorPreference,
} from './types/chess';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return 'playing';
      }
      if (params.get('screen') === 'campaign') {
        return 'campaign';
      }
      if (params.get('screen') === 'profile') {
        return 'profile';
      }
    }
    return 'menu';
  });

  const [progress, setProgress] = useState<CampaignProgressState>(() =>
    loadCampaignProgress()
  );
  const progressRef = useRef<CampaignProgressState>(progress);
  progressRef.current = progress;

  const [profile, setProfile] = useState<PlayerProfile | null>(() =>
    loadActiveLocalProfile()
  );
  const profileRef = useRef<PlayerProfile | null>(profile);
  profileRef.current = profile;

  const [connectionMode, setConnectionMode] = useState<ConnectionMode>(() =>
    getConnectionMode()
  );
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const [lastSelectedStageId, setLastSelectedStageId] = useState(1);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  const refreshLeaderboard = useCallback(async (activeProf?: PlayerProfile | null) => {
    setLeaderboardLoading(true);
    try {
      const target = activeProf !== undefined ? activeProf : profileRef.current;
      const res = await fetchLeaderboard(target);
      setLeaderboard(res.entries);
      setConnectionMode(res.connectionMode);
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void probeCloudConnection().then((mode) => {
      if (active) setConnectionMode(mode);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleCampaignMatchEnd = useCallback(
    (params: {
      stageId: number;
      result: 'win' | 'draw' | 'loss';
      totalPlies: number;
      materialDiffForPlayer: number;
    }): CampaignMatchOutcomeMeta => {
      const updated = applyCampaignMatchResult(progressRef.current, params);
      progressRef.current = updated.state;
      saveCampaignProgress(updated.state);
      setProgress(updated.state);

      let eloDelta: number | undefined;
      let newElo: number | undefined;

      const currentProfile = profileRef.current;
      if (currentProfile) {
        const stage = getStageById(params.stageId);
        const optimistic = applyEloUpdate(
          currentProfile.elo,
          stage.ratingEstimate,
          params.result
        );
        eloDelta = optimistic.eloDelta;
        newElo = optimistic.newElo;

        void recordMatchOutcome(currentProfile, {
          result: params.result,
          opponentElo: stage.ratingEstimate,
          campaignProgress: updated.state,
        }).then((res) => {
          setConnectionMode(res.connectionMode);
          if (res.ok && res.profile) {
            profileRef.current = res.profile;
            setProfile(res.profile);
          }
        });
      }

      return {
        stageCleared: params.result === 'win',
        newlyUnlockedStageId: updated.newlyUnlockedStageId,
        starsEarned: updated.starsEarned,
        eloDelta,
        newElo,
      };
    },
    []
  );

  const game = useChessGame({ onCampaignMatchEnd: handleCampaignMatchEnd });
  const campaignStats = getCampaignSummaryStats(progress);

  useEffect(() => {
    if (screen === 'menu') {
      document.body.dataset.state = 'menu';
    } else if (screen === 'campaign') {
      document.body.dataset.state = 'campaign';
    } else {
      document.body.dataset.state = game.phase;
    }
  }, [game.phase, screen]);

  useEffect(() => {
    if (screen !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (game.pendingPromotion && e.key === 'Escape') {
        game.cancelPromotion();
        return;
      }
      if (e.key.toLowerCase() === 'm') {
        game.toggleSound();
      } else if (e.key.toLowerCase() === 'f') {
        game.flipBoard();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        game.undoMove();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game, screen]);

  const handleOpenCampaign = useCallback(() => {
    game.stopSession();
    setScreen('campaign');
  }, [game]);

  const handleStartPassAndPlay = useCallback(() => {
    game.startMatch({ mode: 'pass-and-play' });
    setScreen('playing');
  }, [game]);

  const handleStartStage = useCallback(
    (stage: CampaignStageConfig, colorPreference: ColorPreference) => {
      setLastSelectedStageId(stage.id);
      game.startMatch({ mode: 'ai', stage, colorPreference });
      setScreen('playing');
    },
    [game]
  );

  const handleBackToMenu = useCallback(() => {
    game.stopSession();
    setMobileHistoryOpen(false);
    setScreen('menu');
  }, [game]);

  const handleNextStage = useCallback(
    (nextStageId: number) => {
      const nextStage = getStageById(nextStageId);
      setLastSelectedStageId(nextStage.id);
      game.startMatch({
        mode: 'ai',
        stage: nextStage,
        colorPreference: game.playerColor,
      });
    },
    [game]
  );

  const handleOpenProfile = useCallback(() => {
    game.stopSession();
    setScreen('profile');
    void refreshLeaderboard();
  }, [game, refreshLeaderboard]);

  const handleAuthSuccess = useCallback(
    (nextProfile: PlayerProfile, nextProgress?: CampaignProgressState) => {
      profileRef.current = nextProfile;
      setProfile(nextProfile);
      if (nextProgress) {
        progressRef.current = nextProgress;
        setProgress(nextProgress);
      }
      void refreshLeaderboard(nextProfile);
    },
    [refreshLeaderboard]
  );

  const handleLogin = useCallback(
    async (username: string, password: string): Promise<string | null> => {
      const res = await loginAccount({ username, password });
      setConnectionMode(res.connectionMode);
      if (!res.ok || !res.profile) return res.error ?? 'Gagal masuk akun.';
      handleAuthSuccess(res.profile, res.campaignProgress);
      return null;
    },
    [handleAuthSuccess]
  );

  const handleRegister = useCallback(
    async (
      username: string,
      displayName: string,
      password: string
    ): Promise<string | null> => {
      const res = await registerAccount({ username, displayName, password });
      setConnectionMode(res.connectionMode);
      if (!res.ok || !res.profile) return res.error ?? 'Gagal mendaftar akun.';
      handleAuthSuccess(res.profile, res.campaignProgress);
      return null;
    },
    [handleAuthSuccess]
  );

  const handleGuestLogin = useCallback(async (): Promise<string | null> => {
    const res = await loginAsGuest();
    setConnectionMode(res.connectionMode);
    if (!res.ok || !res.profile) return res.error ?? 'Gagal membuat profil tamu.';
    handleAuthSuccess(res.profile, res.campaignProgress);
    setScreen('profile');
    return null;
  }, [handleAuthSuccess]);

  const handleUpgradeGuest = useCallback(
    async (
      username: string,
      displayName: string,
      password: string
    ): Promise<string | null> => {
      const current = profileRef.current;
      if (!current) return 'Profil tamu tidak ditemukan.';
      const res = await upgradeGuestAccount(current, { username, displayName, password });
      setConnectionMode(res.connectionMode);
      if (!res.ok || !res.profile) return res.error ?? 'Gagal upgrade akun.';
      handleAuthSuccess(res.profile, res.campaignProgress);
      return null;
    },
    [handleAuthSuccess]
  );

  const handleUpdateProfile = useCallback(
    async (patch: { displayName?: string; avatarId?: AvatarId }): Promise<string | null> => {
      const current = profileRef.current;
      if (!current) return 'Silakan masuk terlebih dahulu.';
      const res = await updatePlayerProfile(current, patch);
      setConnectionMode(res.connectionMode);
      if (!res.ok || !res.profile) return res.error ?? 'Gagal memperbarui profil.';
      profileRef.current = res.profile;
      setProfile(res.profile);
      void refreshLeaderboard(res.profile);
      return null;
    },
    [refreshLeaderboard]
  );

  const handleLogout = useCallback(() => {
    logoutAccount();
    profileRef.current = null;
    setProfile(null);
    void refreshLeaderboard(null);
  }, [refreshLeaderboard]);

  const authModalNode = authModalMode ? (
    <AuthModal
      initialMode={authModalMode}
      connectionMode={connectionMode}
      guestProfile={profile}
      onClose={() => setAuthModalMode(null)}
      onLogin={handleLogin}
      onRegister={handleRegister}
      onGuest={handleGuestLogin}
      onUpgradeGuest={handleUpgradeGuest}
    />
  ) : null;

  if (screen === 'menu') {
    return (
      <>
        <MainMenu
          clearedStages={campaignStats.clearedCount}
          totalStages={campaignStats.totalStages}
          totalStars={campaignStats.totalStars}
          maxStars={campaignStats.maxStars}
          profile={profile}
          connectionMode={connectionMode}
          onOpenCampaign={handleOpenCampaign}
          onStartPassAndPlay={handleStartPassAndPlay}
          onOpenProfile={handleOpenProfile}
          onOpenAuth={() => setAuthModalMode('login')}
        />
        {authModalNode}
      </>
    );
  }

  if (screen === 'profile') {
    return (
      <>
        <ProfilePage
          profile={profile}
          connectionMode={connectionMode}
          totalStars={campaignStats.totalStars}
          maxStars={campaignStats.maxStars}
          clearedStages={campaignStats.clearedCount}
          totalStages={campaignStats.totalStages}
          leaderboard={leaderboard}
          leaderboardLoading={leaderboardLoading}
          onBack={handleBackToMenu}
          onOpenAuth={(mode) => setAuthModalMode(mode)}
          onUpdateProfile={handleUpdateProfile}
          onLogout={handleLogout}
          onRefreshLeaderboard={() => void refreshLeaderboard()}
        />
        {authModalNode}
      </>
    );
  }

  if (screen === 'campaign') {
    return (
      <>
        <CampaignSelect
          progress={progress}
          initialStageId={lastSelectedStageId}
          onBack={handleBackToMenu}
          onStartStage={handleStartStage}
        />
        {authModalNode}
      </>
    );
  }

  const whiteAdvantage = Math.max(0, game.capturedSummary.materialDiff);
  const blackAdvantage = Math.max(0, -game.capturedSummary.materialDiff);

  const topColor = game.flipped ? 'w' : 'b';
  const bottomColor = game.flipped ? 'b' : 'w';

  const statusText =
    game.outcome !== 'ongoing'
      ? getOutcomeLabelId(game.outcome, game.winner)
      : game.inCheck
        ? 'Skak!'
        : game.totalPlies === 0
          ? 'Siap dimulai'
          : `Langkah ke-${Math.ceil(game.totalPlies / 2)}`;

  const renderPlayerStrip = (side: 'w' | 'b') => {
    const isWhite = side === 'w';
    const isAiSide = game.mode === 'ai' && game.activeStage && side !== game.playerColor;

    const label = isAiSide
      ? game.activeStage!.name
      : game.mode === 'ai'
        ? profile
          ? profile.displayName
          : `Kamu (${isWhite ? 'Putih' : 'Hitam'})`
        : isWhite
          ? 'Putih'
          : 'Hitam';

    const subtitle = isAiSide
      ? `Stage ${game.activeStage!.id} • ${game.activeStage!.difficultyLabel}`
      : game.mode === 'ai' && profile
        ? `${profile.elo} ELO`
        : undefined;

    return (
      <PlayerStrip
        color={side}
        label={label}
        subtitle={subtitle}
        avatarUrl={isAiSide ? game.activeStage!.portraitUrl : undefined}
        playerAvatarId={!isAiSide && game.mode === 'ai' && profile ? profile.avatarId : undefined}
        capturedPieces={
          isWhite ? game.capturedSummary.byWhite : game.capturedSummary.byBlack
        }
        advantage={isWhite ? whiteAdvantage : blackAdvantage}
        isActive={game.phase === 'playing' && game.turn === side}
        isInCheck={game.outcome === 'ongoing' && game.inCheck && game.turn === side}
        isWinner={game.outcome !== 'ongoing' && game.winner === side}
        isThinking={Boolean(isAiSide && game.aiThinking && game.phase === 'playing')}
      />
    );
  };

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col overflow-x-hidden">
      {/* Subtle ambient glow backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[620px] h-[300px] rounded-full bg-sky-500/12 blur-[120px]" />
        <div className="absolute bottom-[-60px] right-[-60px] w-[360px] h-[260px] rounded-full bg-amber-400/7 blur-[110px]" />
      </div>

      {/* Sticky Frosted Glass Top Navigation Bar (Desktop & Mobile) */}
      <header className="sticky top-0 z-30 safe-area-top pb-2.5 px-3 sm:px-6 backdrop-blur-xl bg-white/[0.06] border-b border-white/10">
        <div className="max-w-5xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={handleBackToMenu}
              aria-label="Kembali ke menu utama"
              className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium text-white transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 -ml-1 shrink-0" />
              <span className="hidden sm:inline">Menu Utama</span>
              <span className="sm:hidden">Menu</span>
            </button>
          </div>

          <h1 className="font-display font-bold text-sm sm:text-base tracking-tight text-white whitespace-nowrap text-center">
            {game.mode === 'ai' && game.activeStage
              ? `Stage ${game.activeStage.id} • ${game.activeStage.name}`
              : 'Kastil Chess'}
          </h1>

          <div className="flex items-center justify-end gap-1.5 sm:gap-2">
            <div className="hidden sm:flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-3 py-1 text-xs font-semibold text-slate-100 tabular-nums whitespace-nowrap">
                <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  {campaignStats.clearedCount}/{campaignStats.totalStages} Selesai
                </span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-3 py-1 text-xs font-semibold text-slate-100 tabular-nums whitespace-nowrap">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                <span>
                  {campaignStats.totalStars}/{campaignStats.maxStars} Bintang
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              aria-label="Lihat riwayat langkah"
              className="lg:hidden inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-3 py-1 text-xs font-semibold text-white transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span className="tabular-nums font-mono">{game.totalPlies}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Arena */}
      <main className="relative z-10 flex-1 w-full flex flex-col lg:flex-row items-center justify-center px-2.5 sm:px-5 lg:px-8 py-3 lg:py-5 safe-area-bottom">
        <div className="w-full max-w-[1060px] flex flex-col lg:flex-row items-center justify-center gap-2.5 lg:gap-7">
          {/* Center Board Column */}
          <section
            aria-label="Arena papan catur"
            className="w-full max-w-[min(95vw,calc(100dvh-270px),640px)] lg:max-w-[min(calc(100dvh-225px),640px)] flex flex-col gap-2 sm:gap-2.5 shrink-0"
          >
            {renderPlayerStrip(topColor)}

            <ChessBoard
              cells={game.boardCells}
              flipped={game.flipped}
              selectedSquare={game.selectedSquare}
              legalTargets={game.legalTargets}
              lastMove={game.lastMove}
              checkKingSquare={game.checkKingSquare}
              activeSlide={game.activeSlide}
              impactFlashSquare={game.impactFlashSquare}
              impactEvent={game.impactEvent}
              interactive={game.isPlayerTurnAllowed}
              onSquareClick={game.handleSquareClick}
            />

            {renderPlayerStrip(bottomColor)}
          </section>

          {/* Desktop Frosted Glass Side Panel */}
          <MoveHistoryPanel
            mode={game.mode}
            activeStage={game.activeStage}
            aiThinking={game.aiThinking}
            turn={game.turn}
            inCheck={game.inCheck}
            isGameOver={game.outcome !== 'ongoing'}
            statusText={statusText}
            movePairs={game.movePairs}
            totalCaptures={game.totalCaptures}
            canUndo={game.canUndo}
            soundEnabled={game.soundEnabled}
            onFlip={game.flipBoard}
            onUndo={game.undoMove}
            onReset={game.resetGame}
            onResign={game.resignGame}
            onToggleSound={game.toggleSound}
          />

          {/* Mobile Frosted Glass Pill Control Bar */}
          <div
            aria-label="Kontrol permainan"
            className={`w-full max-w-[min(95vw,calc(100dvh-270px),640px)] lg:hidden grid gap-1.5 pt-1 ${
              game.mode === 'ai' && game.outcome === 'ongoing'
                ? 'grid-cols-5'
                : 'grid-cols-4'
            }`}
          >
            <button
              type="button"
              onClick={game.undoMove}
              disabled={!game.canUndo}
              aria-label="Urungkan langkah terakhir"
              className="flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-2xl backdrop-blur-md bg-white/[0.08] text-white border border-white/12 transition-all duration-200 active:scale-[0.98] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
              <span className="text-[10px] font-semibold whitespace-nowrap">Undo</span>
            </button>

            <button
              type="button"
              onClick={game.flipBoard}
              aria-label="Putar papan catur"
              className="flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-2xl backdrop-blur-md bg-white/[0.08] text-white border border-white/12 transition-all duration-200 active:scale-[0.98] cursor-pointer"
            >
              <FlipVertical2 className="w-4 h-4" />
              <span className="text-[10px] font-semibold whitespace-nowrap">Putar</span>
            </button>

            <button
              type="button"
              onClick={game.toggleSound}
              aria-label={game.soundEnabled ? 'Matikan suara' : 'Nyalakan suara'}
              aria-pressed={game.soundEnabled}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-2xl backdrop-blur-md border transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                game.soundEnabled
                  ? 'bg-amber-400/18 text-amber-300 border-amber-300/35'
                  : 'bg-white/[0.05] text-slate-300/75 border-white/10'
              }`}
            >
              {game.soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
              <span className="text-[10px] font-semibold whitespace-nowrap">
                {game.soundEnabled ? 'Suara' : 'Bisu'}
              </span>
            </button>

            {game.mode === 'ai' && game.outcome === 'ongoing' && (
              <button
                type="button"
                onClick={game.resignGame}
                aria-label="Menyerah dari pertandingan"
                className="flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-2xl backdrop-blur-md bg-white/[0.07] text-rose-200 border border-white/12 transition-all duration-200 active:scale-[0.98] cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                <span className="text-[10px] font-semibold whitespace-nowrap">Nyerah</span>
              </button>
            )}

            <button
              type="button"
              onClick={game.resetGame}
              aria-label="Mulai ulang permainan"
              className="flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-2xl backdrop-blur-md bg-rose-500/18 text-rose-200 border border-rose-400/30 transition-all duration-200 active:scale-[0.98] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="text-[10px] font-semibold whitespace-nowrap">Reset</span>
            </button>
          </div>
        </div>
      </main>

      {/* Mobile Frosted Glass Move History Sheet */}
      {mobileHistoryOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end justify-center bg-slate-950/60 backdrop-blur-sm p-3 safe-area-bottom"
          role="dialog"
          aria-modal="true"
          aria-label="Riwayat langkah"
          onClick={() => setMobileHistoryOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[65dvh] flex flex-col rounded-3xl backdrop-blur-xl bg-[#162034]/92 border border-white/18 shadow-2xl overflow-hidden animate-modal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <h2 className="font-display font-bold text-base text-white tracking-tight">
                Riwayat Langkah
              </h2>
              <button
                type="button"
                onClick={() => setMobileHistoryOpen(false)}
                aria-label="Tutup riwayat langkah"
                className="flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 transition-all duration-200 active:scale-[0.98] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto arena-scroll p-4">
              {game.movePairs.length === 0 ? (
                <p className="text-sm text-slate-300/80 text-center py-6">
                  Belum ada langkah dimainkan.
                </p>
              ) : (
                <ol className="space-y-1 text-sm font-mono tabular-nums">
                  {game.movePairs.map((pair) => (
                    <li
                      key={pair.moveNumber}
                      className="grid grid-cols-[2.5rem_1fr_1fr] items-center px-3 py-1.5 rounded-xl bg-white/[0.06] border border-white/[0.06]"
                    >
                      <span className="text-xs text-slate-400">{pair.moveNumber}.</span>
                      <span className="font-semibold text-white">{pair.white}</span>
                      <span className="font-semibold text-slate-200">{pair.black ?? ''}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pawn Promotion Picker Modal */}
      {game.pendingPromotion && (
        <PromotionModal
          color={game.pendingPromotion.color}
          onSelect={game.confirmPromotion}
          onCancel={game.cancelPromotion}
        />
      )}

      {/* Match Result / Stage Cleared Modal */}
      {game.phase === 'gameover' && game.gameEndSnapshot && (
        <GameOverModal
          snapshot={game.gameEndSnapshot}
          onPlayAgain={game.resetGame}
          onNextStage={handleNextStage}
          onBackToMenu={handleBackToMenu}
          onUndo={game.undoMove}
        />
      )}
    </div>
  );
}
