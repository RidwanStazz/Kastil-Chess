import {
  ChevronLeft,
  Flag,
  FlipVertical2,
  History,
  Palette,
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
import { ConfirmGlassModal } from './components/ConfirmGlassModal';
import { GameOverModal } from './components/GameOverModal';
import { MainMenu } from './components/MainMenu';
import { AboutMarkOneModal, StudioSplash } from './components/MarkOneBrand';
import { MoveHistoryPanel } from './components/MoveHistoryPanel';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { PlayerStrip } from './components/PlayerStrip';
import { ProfilePage } from './components/ProfilePage';
import { PromotionModal } from './components/PromotionModal';
import { ServerUrlModal } from './components/ServerUrlModal';
import { applyEloUpdate } from './game/accountLogic';
import {
  buildCurrentHistoryUrl,
  getCapacitorAppPlugin,
  hasNativeCapacitorBackListener,
  resolveSystemBackAction,
  type BackNavigationSnapshot,
} from './game/backNavigationLogic';
import { getStageById } from './game/campaignConfig';
import { useCustomization } from './game/CustomizationContext';
import {
  getDifficultyTranslation,
  getOutcomeTranslation,
} from './i18n/i18nLogic';
import { useLanguage } from './i18n/LanguageContext';
import {
  buildSearchWithoutRoomParam,
  extractInviteRoomCodeFromSearch,
  getOpponentInfoInRoom,
  getPlayerColorInRoom,
} from './game/multiplayerLogic';
import {
  applyCampaignMatchResult,
  getCampaignSummaryStats,
  loadCampaignProgress,
  saveCampaignProgress,
} from './game/progressStore';
import {
  useChessGame,
  type CampaignMatchOutcomeMeta,
  type OnlineMoveEmitPayload,
} from './hooks/useChessGame';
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
  resetCloudCooldown,
  updatePlayerProfile,
  upgradeGuestAccount,
  verifyCloudSession,
} from './services/accountService';
import {
  computeSimulatedFriendReply,
  createRoom,
  fetchOpenRooms,
  fetchRoomByCode,
  joinRoom,
  resignOrCancelRoom,
  simulateFriendJoin,
  submitOnlineMove,
  subscribeRoomBroadcast,
} from './services/multiplayerService';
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
  MatchOutcome,
  PieceColor,
} from './types/chess';
import type { MultiplayerRoom } from './types/multiplayer';

export default function App() {
  const { lang, t } = useLanguage();
  const {
    openSheet: openCustomization,
    closeSheet: closeCustomization,
    isSheetOpen: isCustomizationSheetOpen,
  } = useCustomization();
  const [screen, setScreen] = useState<AppScreen>(() => {
    if (typeof window !== 'undefined') {
      if (extractInviteRoomCodeFromSearch(window.location.search)) {
        return 'multiplayer';
      }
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
      if (params.get('screen') === 'multiplayer') {
        return 'multiplayer';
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
  const [serverUrlModalOpen, setServerUrlModalOpen] = useState(false);
  const [aboutMarkOneOpen, setAboutMarkOneOpen] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [leaveMatchModalOpen, setLeaveMatchModalOpen] = useState(false);
  const [exitAppModalOpen, setExitAppModalOpen] = useState(false);
  const [gameOverDismissed, setGameOverDismissed] = useState(false);
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (extractInviteRoomCodeFromSearch(window.location.search)) return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return false;
    try {
      return window.sessionStorage.getItem('kastil_chess_splash_shown') !== '1';
    } catch {
      return false;
    }
  });
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [sessionToast, setSessionToast] = useState<string | null>(null);
  const sessionToastTimerRef = useRef<number | null>(null);
  const lastSessionVerifyAtRef = useRef(0);
  const sessionVerifiedOnceRef = useRef(false);

  const handleSplashDone = useCallback(() => {
    try {
      window.sessionStorage.setItem('kastil_chess_splash_shown', '1');
    } catch {
      // Ignore storage errors inside restricted WebViews
    }
    setShowSplash(false);
  }, []);

  // Stage 4 Multiplayer Online state
  const [waitingRoom, setWaitingRoom] = useState<MultiplayerRoom | null>(null);
  const waitingRoomRef = useRef<MultiplayerRoom | null>(null);
  waitingRoomRef.current = waitingRoom;

  const [activeRoom, setActiveRoom] = useState<MultiplayerRoom | null>(null);
  const activeRoomRef = useRef<MultiplayerRoom | null>(null);
  activeRoomRef.current = activeRoom;

  const [openRooms, setOpenRooms] = useState<MultiplayerRoom[]>([]);
  const [openRoomsLoading, setOpenRoomsLoading] = useState(false);
  const [mpActionLoading, setMpActionLoading] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [autoJoinRoomCode, setAutoJoinRoomCode] = useState<string | null>(null);
  const deepLinkHandledRef = useRef(false);

  const lastAppliedMoveCountRef = useRef(0);
  const simReplyTimerRef = useRef<number | null>(null);
  const onlineFinishedRoomRef = useRef<string | null>(null);
  const onlineMyColorRef = useRef<PieceColor>('w');
  const remoteResignFlagRef = useRef(false);

  const [lastSelectedStageId, setLastSelectedStageId] = useState(1);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  const clearSimReplyTimer = useCallback(() => {
    if (simReplyTimerRef.current !== null) {
      window.clearTimeout(simReplyTimerRef.current);
      simReplyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearSimReplyTimer();
    };
  }, [clearSimReplyTimer]);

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

  const showSessionExpiredToast = useCallback(
    (customMessage?: string) => {
      const msg = customMessage || t('auth.sessionExpiredToast');
      setSessionToast(msg);
      if (sessionToastTimerRef.current !== null) {
        window.clearTimeout(sessionToastTimerRef.current);
      }
      sessionToastTimerRef.current = window.setTimeout(() => {
        sessionToastTimerRef.current = null;
        setSessionToast(null);
      }, 4500);
    },
    [t]
  );

  useEffect(() => {
    return () => {
      if (sessionToastTimerRef.current !== null) {
        window.clearTimeout(sessionToastTimerRef.current);
      }
    };
  }, []);

  const handleUnauthorizedSession = useCallback(
    (opts?: { openLogin?: boolean; setMpErr?: boolean }) => {
      profileRef.current = null;
      setProfile(null);
      if (waitingRoomRef.current) {
        waitingRoomRef.current = null;
        setWaitingRoom(null);
      }
      const msg = t('auth.sessionExpiredToast');
      if (opts?.setMpErr) {
        setMpError(msg);
      }
      showSessionExpiredToast(msg);
      if (opts?.openLogin) {
        setAuthModalMode('login');
      }
    },
    [showSessionExpiredToast, t]
  );

  const syncRefreshedGuestProfile = useCallback((refreshed?: PlayerProfile) => {
    if (!refreshed) return;
    profileRef.current = refreshed;
    setProfile(refreshed);
  }, []);

  const runSessionVerification = useCallback(async () => {
    lastSessionVerifyAtRef.current = Date.now();
    const res = await verifyCloudSession();
    if (res.status === 'none') {
      const mode = await probeCloudConnection();
      setConnectionMode(mode);
      sessionVerifiedOnceRef.current = true;
      return;
    }
    setConnectionMode(res.connectionMode);
    sessionVerifiedOnceRef.current = true;

    if (res.status === 'valid' || res.status === 'guest_refreshed') {
      if (res.profile) {
        profileRef.current = res.profile;
        setProfile(res.profile);
      }
      if (res.campaignProgress) {
        progressRef.current = res.campaignProgress;
        setProgress(res.campaignProgress);
      }
      return;
    }

    if (res.status === 'expired') {
      handleUnauthorizedSession({ openLogin: false, setMpErr: false });
    }
    // 'offline': intentionally keep local profile so Campaign VS AI remains playable offline
  }, [handleUnauthorizedSession]);

  useEffect(() => {
    void runSessionVerification();
  }, [runSessionVerification]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const elapsed = Date.now() - lastSessionVerifyAtRef.current;
      if (sessionVerifiedOnceRef.current && elapsed < 15_000) return;
      void runSessionVerification();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [runSessionVerification]);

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

  const gameRef = useRef<ReturnType<typeof useChessGame> | null>(null);

  const scheduleSimulatedReply = useCallback(
    (room: MultiplayerRoom, myColor: PieceColor) => {
      if (!room.isSimulated || room.status !== 'playing' || room.turn === myColor) {
        return;
      }
      clearSimReplyTimer();
      simReplyTimerRef.current = window.setTimeout(() => {
        simReplyTimerRef.current = null;
        void computeSimulatedFriendReply(room).then((replyRoom) => {
          if (!replyRoom || !replyRoom.lastMove) return;
          if (activeRoomRef.current?.roomCode !== replyRoom.roomCode) return;
          if (replyRoom.moveCount <= lastAppliedMoveCountRef.current) return;

          lastAppliedMoveCountRef.current = replyRoom.moveCount;
          activeRoomRef.current = replyRoom;
          setActiveRoom(replyRoom);
          gameRef.current?.applyRemoteMove({
            from: replyRoom.lastMove.from,
            to: replyRoom.lastMove.to,
            promotion: replyRoom.lastMove.promotion,
          });
        });
      }, 950);
    },
    [clearSimReplyTimer]
  );

  const handleOnlineMove = useCallback(
    (payload: OnlineMoveEmitPayload) => {
      const currentRoom = activeRoomRef.current;
      if (!currentRoom) return;

      const isOver = payload.outcome !== 'ongoing';
      const roomWinner: PieceColor | 'draw' | null = isOver
        ? payload.winner ?? 'draw'
        : null;
      const endReason = isOver ? payload.outcome : null;

      // Optimistically mark local move count so concurrent 1.5s poll won't re-trigger
      lastAppliedMoveCountRef.current += 1;

      void submitOnlineMove(currentRoom.roomCode, {
        fen: payload.fen,
        pgn: payload.pgn,
        turn: payload.turn,
        lastMove: {
          from: payload.from,
          to: payload.to,
          promotion: payload.promotion,
          captured: payload.captured,
          san: payload.san,
        },
        status: isOver ? 'finished' : 'playing',
        winner: roomWinner,
        endReason,
      }).then((res) => {
        setConnectionMode(res.connectionMode);
        syncRefreshedGuestProfile(res.guestRefreshedProfile);
        if (res.unauthorized) {
          handleUnauthorizedSession({ openLogin: true, setMpErr: true });
          return;
        }
        if (!res.ok) {
          setMpError(res.error ?? t('err.syncMove'));
          return;
        }
        if (res.room) {
          activeRoomRef.current = res.room;
          lastAppliedMoveCountRef.current = Math.max(
            lastAppliedMoveCountRef.current,
            res.room.moveCount
          );
          setActiveRoom(res.room);
          scheduleSimulatedReply(res.room, onlineMyColorRef.current);
        }
      });
    },
    [handleUnauthorizedSession, scheduleSimulatedReply, syncRefreshedGuestProfile, t]
  );

  const handleOnlineMatchEnd = useCallback(
    (params: {
      result: 'win' | 'draw' | 'loss';
      outcome: MatchOutcome;
      winner: PieceColor | null;
    }): { eloDelta?: number; newElo?: number; roomCode?: string } => {
      const currentRoom = activeRoomRef.current;
      if (!currentRoom) return {};

      clearSimReplyTimer();

      if (onlineFinishedRoomRef.current === currentRoom.roomCode) {
        return { roomCode: currentRoom.roomCode };
      }
      onlineFinishedRoomRef.current = currentRoom.roomCode;

      const myColor = onlineMyColorRef.current;
      const isLocalResign =
        params.outcome === 'resign' && !remoteResignFlagRef.current;
      remoteResignFlagRef.current = false;

      if (isLocalResign) {
        void resignOrCancelRoom(currentRoom.roomCode, 'resign', myColor).then((res) => {
          setConnectionMode(res.connectionMode);
          syncRefreshedGuestProfile(res.guestRefreshedProfile);
          if (res.unauthorized) {
            handleUnauthorizedSession({ openLogin: true, setMpErr: true });
            return;
          }
          if (res.room) {
            activeRoomRef.current = res.room;
            setActiveRoom(res.room);
          }
        });
      }

      const currentProfile = profileRef.current;
      let eloDelta: number | undefined;
      let newElo: number | undefined;

      if (currentProfile) {
        const opponent = getOpponentInfoInRoom(currentRoom, currentProfile.id);
        const opponentElo = opponent?.elo ?? 800;
        const optimistic = applyEloUpdate(
          currentProfile.elo,
          opponentElo,
          params.result
        );
        eloDelta = optimistic.eloDelta;
        newElo = optimistic.newElo;

        if (getConnectionMode() === 'local' || currentRoom.isSimulated) {
          void recordMatchOutcome(currentProfile, {
            result: params.result,
            opponentElo,
          }).then((res) => {
            setConnectionMode(res.connectionMode);
            if (res.ok && res.profile) {
              profileRef.current = res.profile;
              setProfile(res.profile);
            }
          });
        } else {
          // Cloud endpoint /api/rooms already updates D1 ELO for both players; mirror locally
          const nextProfile: PlayerProfile = {
            ...currentProfile,
            elo: optimistic.newElo,
            wins: currentProfile.wins + (params.result === 'win' ? 1 : 0),
            draws: currentProfile.draws + (params.result === 'draw' ? 1 : 0),
            losses: currentProfile.losses + (params.result === 'loss' ? 1 : 0),
          };
          profileRef.current = nextProfile;
          setProfile(nextProfile);
          void refreshLeaderboard(nextProfile);
        }
      }

      return { eloDelta, newElo, roomCode: currentRoom.roomCode };
    },
    [clearSimReplyTimer, handleUnauthorizedSession, refreshLeaderboard, syncRefreshedGuestProfile]
  );

  const game = useChessGame({
    onCampaignMatchEnd: handleCampaignMatchEnd,
    onOnlineMove: handleOnlineMove,
    onOnlineMatchEnd: handleOnlineMatchEnd,
  });
  gameRef.current = game;

  const campaignStats = getCampaignSummaryStats(progress);

  const refreshOpenRooms = useCallback(async () => {
    setOpenRoomsLoading(true);
    try {
      const res = await fetchOpenRooms();
      setConnectionMode(res.connectionMode);
      setOpenRooms(res.rooms);
    } finally {
      setOpenRoomsLoading(false);
    }
  }, []);

  const ensureActiveProfile = useCallback(async (): Promise<PlayerProfile | null> => {
    if (profileRef.current) return profileRef.current;
    const res = await loginAsGuest();
    setConnectionMode(res.connectionMode);
    if (res.ok && res.profile) {
      profileRef.current = res.profile;
      setProfile(res.profile);
      return res.profile;
    }
    return null;
  }, []);

  const startOnlineSession = useCallback(
    (room: MultiplayerRoom) => {
      clearSimReplyTimer();
      const myColor =
        getPlayerColorInRoom(room, profileRef.current?.id) ?? room.hostColor;
      onlineMyColorRef.current = myColor;
      onlineFinishedRoomRef.current = null;
      remoteResignFlagRef.current = false;
      lastAppliedMoveCountRef.current = room.moveCount;
      activeRoomRef.current = room;
      setActiveRoom(room);
      waitingRoomRef.current = null;
      setWaitingRoom(null);
      setMpError(null);
      setMobileHistoryOpen(false);
      game.startMatch({
        mode: 'online',
        onlineColor: myColor,
        initialFen: room.fen,
        initialPgn: room.pgn,
      });
      setScreen('playing');
      scheduleSimulatedReply(room, myColor);
    },
    [clearSimReplyTimer, game, scheduleSimulatedReply]
  );

  const applyIncomingRoomUpdate = useCallback(
    (room: MultiplayerRoom) => {
      const currentWaiting = waitingRoomRef.current;
      if (currentWaiting && room.roomCode === currentWaiting.roomCode) {
        if (room.status === 'playing' && room.guestId) {
          startOnlineSession(room);
          return;
        }
        if (room.status === 'cancelled') {
          waitingRoomRef.current = null;
          setWaitingRoom(null);
          void refreshOpenRooms();
          return;
        }
        waitingRoomRef.current = room;
        setWaitingRoom(room);
      }

      const currentActive = activeRoomRef.current;
      if (currentActive && room.roomCode === currentActive.roomCode) {
        activeRoomRef.current = room;
        setActiveRoom(room);

        if (room.moveCount > lastAppliedMoveCountRef.current && room.lastMove) {
          lastAppliedMoveCountRef.current = room.moveCount;
          if (room.fen !== game.fen) {
            const applied = game.applyRemoteMove({
              from: room.lastMove.from,
              to: room.lastMove.to,
              promotion: room.lastMove.promotion,
            });
            if (!applied) {
              game.syncPositionFromRoom(room.fen, room.pgn);
            }
          }
        }

        if (room.status === 'finished' && game.phase !== 'gameover') {
          const endOutcome: MatchOutcome =
            room.endReason === 'resign'
              ? 'resign'
              : room.endReason === 'checkmate'
                ? 'checkmate'
                : room.endReason === 'stalemate'
                  ? 'stalemate'
                  : room.endReason === 'draw-insufficient'
                    ? 'draw-insufficient'
                    : room.endReason === 'draw-repetition'
                      ? 'draw-repetition'
                      : room.endReason === 'draw-50move'
                        ? 'draw-50move'
                        : 'draw-agreement';
          const endWinner: PieceColor | null =
            room.winner === 'w' || room.winner === 'b' ? room.winner : null;
          if (endOutcome === 'resign') {
            remoteResignFlagRef.current = true;
          }
          game.applyRemoteGameEnd(endOutcome, endWinner);
        }
      }
    },
    [game, refreshOpenRooms, startOnlineSession]
  );

  // Sync waiting room / active online match via 1.5s polling + BroadcastChannel
  useEffect(() => {
    const targetCode =
      waitingRoom?.roomCode ??
      (screen === 'playing' && game.mode === 'online' ? activeRoom?.roomCode : null);

    if (!targetCode) return;

    const unsubscribe = subscribeRoomBroadcast((room) => {
      if (room.roomCode === targetCode) {
        applyIncomingRoomUpdate(room);
      }
    });

    const intervalId = window.setInterval(() => {
      void fetchRoomByCode(targetCode).then((res) => {
        if (res.ok && res.room) {
          setConnectionMode(res.connectionMode);
          applyIncomingRoomUpdate(res.room);
        }
      });
    }, 1500);

    return () => {
      unsubscribe();
      window.clearInterval(intervalId);
    };
  }, [
    activeRoom?.roomCode,
    applyIncomingRoomUpdate,
    game.mode,
    screen,
    waitingRoom?.roomCode,
  ]);

  useEffect(() => {
    if (screen === 'menu') {
      document.body.dataset.state = 'menu';
    } else if (screen === 'campaign') {
      document.body.dataset.state = 'campaign';
    } else if (screen === 'multiplayer') {
      document.body.dataset.state = 'multiplayer';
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
      } else if (
        game.mode !== 'online' &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'z'
      ) {
        e.preventDefault();
        game.undoMove();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game, screen]);

  const handleOpenCampaign = useCallback(() => {
    clearSimReplyTimer();
    game.stopSession();
    setScreen('campaign');
  }, [clearSimReplyTimer, game]);

  const handleStartPassAndPlay = useCallback(() => {
    clearSimReplyTimer();
    activeRoomRef.current = null;
    setActiveRoom(null);
    game.startMatch({ mode: 'pass-and-play' });
    setScreen('playing');
  }, [clearSimReplyTimer, game]);

  const handleStartStage = useCallback(
    (stage: CampaignStageConfig, colorPreference: ColorPreference) => {
      clearSimReplyTimer();
      activeRoomRef.current = null;
      setActiveRoom(null);
      setLastSelectedStageId(stage.id);
      game.startMatch({ mode: 'ai', stage, colorPreference });
      setScreen('playing');
    },
    [clearSimReplyTimer, game]
  );

  const handleOpenMultiplayer = useCallback(() => {
    clearSimReplyTimer();
    game.stopSession();
    activeRoomRef.current = null;
    setActiveRoom(null);
    setMpError(null);
    setScreen('multiplayer');
    void refreshOpenRooms();
    if (!profileRef.current) {
      void ensureActiveProfile();
    }
  }, [clearSimReplyTimer, ensureActiveProfile, game, refreshOpenRooms]);

  const handleCreateRoom = useCallback(
    async (colorPref: ColorPreference) => {
      setMpActionLoading(true);
      setMpError(null);
      try {
        const activeProf = await ensureActiveProfile();
        if (!activeProf) {
          setMpError(t('err.needAuthCreateRoom'));
          setAuthModalMode('login');
          return;
        }
        const res = await createRoom(activeProf, colorPref);
        setConnectionMode(res.connectionMode);
        syncRefreshedGuestProfile(res.guestRefreshedProfile);
        if (res.unauthorized) {
          handleUnauthorizedSession({ openLogin: true, setMpErr: true });
          return;
        }
        if (!res.ok || !res.room) {
          setMpError(res.error ?? t('err.createRoom'));
          return;
        }
        waitingRoomRef.current = res.room;
        setWaitingRoom(res.room);
        void refreshOpenRooms();
      } finally {
        setMpActionLoading(false);
      }
    },
    [ensureActiveProfile, handleUnauthorizedSession, refreshOpenRooms, syncRefreshedGuestProfile, t]
  );

  const handleJoinRoom = useCallback(
    async (code: string) => {
      setMpActionLoading(true);
      setMpError(null);
      try {
        const activeProf = await ensureActiveProfile();
        if (!activeProf) {
          setMpError(t('err.needAuthJoinRoom'));
          setAuthModalMode('login');
          return;
        }
        const res = await joinRoom(activeProf, code);
        setConnectionMode(res.connectionMode);
        syncRefreshedGuestProfile(res.guestRefreshedProfile);
        if (res.unauthorized) {
          handleUnauthorizedSession({ openLogin: true, setMpErr: true });
          return;
        }
        if (!res.ok || !res.room) {
          setMpError(res.error ?? t('err.joinRoom'));
          return;
        }
        if (res.room.status === 'playing') {
          startOnlineSession(res.room);
        } else {
          waitingRoomRef.current = res.room;
          setWaitingRoom(res.room);
        }
      } finally {
        setMpActionLoading(false);
      }
    },
    [ensureActiveProfile, handleUnauthorizedSession, startOnlineSession, syncRefreshedGuestProfile, t]
  );

  // Auto-join when app is opened via deep link ?room=XXXXXX
  useEffect(() => {
    if (deepLinkHandledRef.current || typeof window === 'undefined') return;
    const inviteCode = extractInviteRoomCodeFromSearch(window.location.search);
    if (!inviteCode) return;

    deepLinkHandledRef.current = true;
    const cleanSearch = buildSearchWithoutRoomParam(window.location.search);
    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${cleanSearch}${window.location.hash}`
      );
    } catch {
      // Ignore history API restrictions in embedded frames
    }

    setShowSplash(false);
    setScreen('multiplayer');
    setMpError(null);
    setAutoJoinRoomCode(inviteCode);
    setMpActionLoading(true);

    void (async () => {
      try {
        const activeProf = await ensureActiveProfile();
        if (!activeProf) {
          setMpError(t('err.needAuthJoinRoom'));
          setAuthModalMode('login');
          return;
        }
        const res = await joinRoom(activeProf, inviteCode);
        setConnectionMode(res.connectionMode);
        syncRefreshedGuestProfile(res.guestRefreshedProfile);
        if (res.unauthorized) {
          handleUnauthorizedSession({ openLogin: true, setMpErr: true });
          return;
        }
        if (!res.ok || !res.room) {
          setMpError(
            res.error ?? t('mp.inviteInvalidOrExpired', { code: inviteCode })
          );
          void refreshOpenRooms();
          return;
        }
        if (res.room.status === 'playing') {
          startOnlineSession(res.room);
        } else {
          waitingRoomRef.current = res.room;
          setWaitingRoom(res.room);
        }
      } finally {
        setAutoJoinRoomCode(null);
        setMpActionLoading(false);
      }
    })();
  }, [ensureActiveProfile, handleUnauthorizedSession, refreshOpenRooms, startOnlineSession, syncRefreshedGuestProfile, t]);

  const handleCancelRoom = useCallback(async () => {
    const current = waitingRoomRef.current;
    if (!current) return;
    setMpActionLoading(true);
    setMpError(null);
    try {
      const res = await resignOrCancelRoom(current.roomCode, 'cancel');
      setConnectionMode(res.connectionMode);
      syncRefreshedGuestProfile(res.guestRefreshedProfile);
      if (res.unauthorized) {
        handleUnauthorizedSession({ openLogin: true, setMpErr: true });
        return;
      }
      waitingRoomRef.current = null;
      setWaitingRoom(null);
      void refreshOpenRooms();
    } finally {
      setMpActionLoading(false);
    }
  }, [handleUnauthorizedSession, refreshOpenRooms, syncRefreshedGuestProfile]);

  const handleSimulateFriendJoin = useCallback(() => {
    const current = waitingRoomRef.current;
    if (!current) return;
    const started = simulateFriendJoin(current.roomCode);
    if (!started) {
      setMpError(t('err.simJoin'));
      return;
    }
    startOnlineSession(started);
  }, [startOnlineSession, t]);

  const handleBackToLobby = useCallback(() => {
    clearSimReplyTimer();
    game.stopSession();
    activeRoomRef.current = null;
    setActiveRoom(null);
    waitingRoomRef.current = null;
    setWaitingRoom(null);
    setMobileHistoryOpen(false);
    setLeaveMatchModalOpen(false);
    setGameOverDismissed(false);
    setMpError(null);
    setScreen('multiplayer');
    void refreshOpenRooms();
  }, [clearSimReplyTimer, game, refreshOpenRooms]);

  const handleBackToMenu = useCallback(() => {
    clearSimReplyTimer();
    game.stopSession();
    activeRoomRef.current = null;
    setActiveRoom(null);
    setMobileHistoryOpen(false);
    setLeaveMatchModalOpen(false);
    setGameOverDismissed(false);
    setScreen('menu');
  }, [clearSimReplyTimer, game]);

  // Reset Game Over dismiss flag whenever a fresh match begins
  useEffect(() => {
    if (game.phase === 'playing') {
      setGameOverDismissed(false);
    }
  }, [game.phase]);

  // Keep fresh refs for handleSystemBack so hardware back & popstate never hit stale closures
  const screenRef = useRef<AppScreen>(screen);
  screenRef.current = screen;

  const backStateRef = useRef<BackNavigationSnapshot>({
    screen,
    gamePhase: game.phase,
    gameMode: game.mode,
    hasWaitingRoom: Boolean(waitingRoom),
    hasAuthModal: Boolean(authModalMode),
    hasCustomizationSheet: isCustomizationSheetOpen,
    hasAboutModal: aboutMarkOneOpen,
    hasIosGuideModal: iosGuideOpen,
    hasServerUrlModal: serverUrlModalOpen,
    hasLeaveMatchModal: leaveMatchModalOpen,
    hasExitAppModal: exitAppModalOpen,
    hasMobileHistory: mobileHistoryOpen,
    hasPromotionModal: Boolean(game.pendingPromotion),
    hasGameOverModal:
      game.phase === 'gameover' && Boolean(game.gameEndSnapshot) && !gameOverDismissed,
  });
  backStateRef.current = {
    screen,
    gamePhase: game.phase,
    gameMode: game.mode,
    hasWaitingRoom: Boolean(waitingRoom),
    hasAuthModal: Boolean(authModalMode),
    hasCustomizationSheet: isCustomizationSheetOpen,
    hasAboutModal: aboutMarkOneOpen,
    hasIosGuideModal: iosGuideOpen,
    hasServerUrlModal: serverUrlModalOpen,
    hasLeaveMatchModal: leaveMatchModalOpen,
    hasExitAppModal: exitAppModalOpen,
    hasMobileHistory: mobileHistoryOpen,
    hasPromotionModal: Boolean(game.pendingPromotion),
    hasGameOverModal:
      game.phase === 'gameover' && Boolean(game.gameEndSnapshot) && !gameOverDismissed,
  };

  const backActionsRef = useRef({
    closeCustomization,
    cancelPromotion: game.cancelPromotion,
    cancelWaitingRoom: handleCancelRoom,
    backToLobby: handleBackToLobby,
    backToMenu: handleBackToMenu,
  });
  backActionsRef.current = {
    closeCustomization,
    cancelPromotion: game.cancelPromotion,
    cancelWaitingRoom: handleCancelRoom,
    backToLobby: handleBackToLobby,
    backToMenu: handleBackToMenu,
  };

  const handleSystemBack = useCallback(() => {
    const action = resolveSystemBackAction(backStateRef.current);
    switch (action) {
      case 'close_exit_app_modal':
        setExitAppModalOpen(false);
        return;
      case 'close_leave_match_modal':
        setLeaveMatchModalOpen(false);
        return;
      case 'close_server_url_modal':
        setServerUrlModalOpen(false);
        return;
      case 'close_auth_modal':
        setAuthModalMode(null);
        return;
      case 'close_customization_sheet':
        backActionsRef.current.closeCustomization();
        return;
      case 'close_about_modal':
        setAboutMarkOneOpen(false);
        return;
      case 'close_ios_guide_modal':
        setIosGuideOpen(false);
        return;
      case 'close_promotion_modal':
        backActionsRef.current.cancelPromotion();
        return;
      case 'close_mobile_history':
        setMobileHistoryOpen(false);
        return;
      case 'close_game_over_modal':
        setGameOverDismissed(true);
        return;
      case 'prompt_leave_match':
        setLeaveMatchModalOpen(true);
        return;
      case 'cancel_waiting_room':
        void backActionsRef.current.cancelWaitingRoom();
        return;
      case 'go_to_lobby_after_game':
        suppressNextPushRef.current = true;
        backActionsRef.current.backToLobby();
        return;
      case 'go_to_menu':
        suppressNextPushRef.current = true;
        backActionsRef.current.backToMenu();
        return;
      case 'prompt_exit_app':
        setExitAppModalOpen(true);
        return;
    }
  }, []);

  const handleConfirmLeaveMatch = useCallback(() => {
    const isOnline = backStateRef.current.gameMode === 'online';
    setLeaveMatchModalOpen(false);
    if (isOnline) {
      backActionsRef.current.backToLobby();
    } else {
      backActionsRef.current.backToMenu();
    }
  }, []);

  const handleConfirmExitApp = useCallback(() => {
    setExitAppModalOpen(false);
    getCapacitorAppPlugin()?.exitApp?.();
  }, []);

  // Native Capacitor Android hardware Back listener (NO window.history.back() inside)
  useEffect(() => {
    if (typeof window === 'undefined' || !hasNativeCapacitorBackListener()) return;
    const capApp = getCapacitorAppPlugin();
    if (!capApp?.addListener) return;

    let disposed = false;
    let removeHandle: (() => void) | null = null;

    const result = capApp.addListener('backButton', () => {
      handleSystemBack();
    });

    if (result && typeof (result as Promise<{ remove: () => void }>).then === 'function') {
      void (result as Promise<{ remove: () => void }>).then((handle) => {
        if (disposed) {
          handle?.remove?.();
        } else {
          removeHandle = () => handle?.remove?.();
        }
      });
    } else if (result && typeof (result as { remove: () => void }).remove === 'function') {
      removeHandle = () => (result as { remove: () => void }).remove();
    }

    return () => {
      disposed = true;
      removeHandle?.();
    };
  }, [handleSystemBack]);

  // Web / WebAPK Browser History & swipe-back integration
  const historyInitializedRef = useRef(false);
  const lastHistoryScreenRef = useRef<AppScreen>(screen);
  const suppressNextPushRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || hasNativeCapacitorBackListener()) return;

    if (!historyInitializedRef.current) {
      historyInitializedRef.current = true;
      try {
        const currentUrl = buildCurrentHistoryUrl();
        window.history.replaceState(
          { kastilBase: true, kastilScreen: screenRef.current },
          '',
          currentUrl
        );
        window.history.pushState(
          { kastilGuard: true, kastilScreen: screenRef.current },
          '',
          currentUrl
        );
      } catch {
        // Ignore restricted history API in sandboxed frames
      }
    }

    const onPopState = () => {
      try {
        window.history.pushState(
          { kastilGuard: true, kastilScreen: screenRef.current },
          '',
          buildCurrentHistoryUrl()
        );
      } catch {
        // Ignore restricted history API
      }
      handleSystemBack();
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [handleSystemBack]);

  useEffect(() => {
    if (typeof window === 'undefined' || hasNativeCapacitorBackListener()) return;
    if (!historyInitializedRef.current) return;

    if (suppressNextPushRef.current) {
      suppressNextPushRef.current = false;
      lastHistoryScreenRef.current = screen;
      return;
    }

    if (screen !== lastHistoryScreenRef.current) {
      lastHistoryScreenRef.current = screen;
      try {
        window.history.pushState(
          { kastilScreen: screen },
          '',
          buildCurrentHistoryUrl()
        );
      } catch {
        // Ignore restricted history API
      }
    }
  }, [screen]);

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
    clearSimReplyTimer();
    game.stopSession();
    setScreen('profile');
    void refreshLeaderboard();
  }, [clearSimReplyTimer, game, refreshLeaderboard]);

  const handleServerUrlSaved = useCallback(() => {
    resetCloudCooldown();
    void probeCloudConnection().then((mode) => {
      setConnectionMode(mode);
      void refreshOpenRooms();
      void refreshLeaderboard();
    });
  }, [refreshLeaderboard, refreshOpenRooms]);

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
      if (!res.ok || !res.profile) return res.error ?? t('err.loginFailed');
      handleAuthSuccess(res.profile, res.campaignProgress);
      return null;
    },
    [handleAuthSuccess, t]
  );

  const handleRegister = useCallback(
    async (
      username: string,
      displayName: string,
      password: string
    ): Promise<string | null> => {
      const res = await registerAccount({ username, displayName, password });
      setConnectionMode(res.connectionMode);
      if (!res.ok || !res.profile) return res.error ?? t('err.registerFailed');
      handleAuthSuccess(res.profile, res.campaignProgress);
      return null;
    },
    [handleAuthSuccess, t]
  );

  const handleGuestLogin = useCallback(async (): Promise<string | null> => {
    const res = await loginAsGuest();
    setConnectionMode(res.connectionMode);
    if (!res.ok || !res.profile) return res.error ?? t('err.guestFailed');
    handleAuthSuccess(res.profile, res.campaignProgress);
    setScreen((prev) => (prev === 'multiplayer' ? 'multiplayer' : 'profile'));
    return null;
  }, [handleAuthSuccess, t]);

  const handleUpgradeGuest = useCallback(
    async (
      username: string,
      displayName: string,
      password: string
    ): Promise<string | null> => {
      const current = profileRef.current;
      if (!current) return t('err.guestNotFound');
      const res = await upgradeGuestAccount(current, { username, displayName, password });
      setConnectionMode(res.connectionMode);
      if (!res.ok || !res.profile) return res.error ?? t('err.upgradeFailed');
      handleAuthSuccess(res.profile, res.campaignProgress);
      return null;
    },
    [handleAuthSuccess, t]
  );

  const handleUpdateProfile = useCallback(
    async (patch: { displayName?: string; avatarId?: AvatarId }): Promise<string | null> => {
      const current = profileRef.current;
      if (!current) return t('err.needLogin');
      const res = await updatePlayerProfile(current, patch);
      setConnectionMode(res.connectionMode);
      if (res.unauthorized) {
        handleUnauthorizedSession({ openLogin: true, setMpErr: false });
        return t('auth.sessionExpiredToast');
      }
      if (!res.ok || !res.profile) return res.error ?? t('err.updateProfile');
      profileRef.current = res.profile;
      setProfile(res.profile);
      void refreshLeaderboard(res.profile);
      return null;
    },
    [handleUnauthorizedSession, refreshLeaderboard, t]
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

  const serverUrlModalNode = serverUrlModalOpen ? (
    <ServerUrlModal
      onClose={() => setServerUrlModalOpen(false)}
      onSaved={handleServerUrlSaved}
    />
  ) : null;

  const aboutMarkOneNode = aboutMarkOneOpen ? (
    <AboutMarkOneModal onClose={() => setAboutMarkOneOpen(false)} />
  ) : null;

  const splashNode = showSplash ? <StudioSplash onDone={handleSplashDone} /> : null;

  const sessionToastNode = sessionToast ? (
    <div
      role="status"
      aria-live="polite"
      data-testid="session-expired-toast"
      onClick={() => setSessionToast(null)}
      className="fixed top-[72px] left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-2rem)] max-w-md cursor-pointer rounded-2xl backdrop-blur-xl bg-amber-500/20 border border-amber-300/40 px-4 py-3 text-center text-xs sm:text-sm font-semibold text-amber-100 shadow-[0_12px_36px_rgba(0,0,0,0.45)] animate-modal-pop"
    >
      {sessionToast}
    </div>
  ) : null;

  const leaveMatchModalNode = leaveMatchModalOpen ? (
    <ConfirmGlassModal
      variant="leave-match"
      title={t('back.leaveMatchTitle')}
      subtitle={t('back.leaveMatchSubtitle')}
      cancelLabel={t('back.leaveMatchCancel')}
      confirmLabel={t('back.leaveMatchConfirm')}
      testIdPrefix="leave-match"
      onCancel={() => setLeaveMatchModalOpen(false)}
      onConfirm={handleConfirmLeaveMatch}
    />
  ) : null;

  const exitAppModalNode = exitAppModalOpen ? (
    <ConfirmGlassModal
      variant="exit-app"
      title={t('back.exitAppTitle')}
      subtitle={t('back.exitAppSubtitle')}
      cancelLabel={t('back.exitAppCancel')}
      confirmLabel={t('back.exitAppConfirm')}
      testIdPrefix="exit-app"
      onCancel={() => setExitAppModalOpen(false)}
      onConfirm={handleConfirmExitApp}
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
          onOpenMultiplayer={handleOpenMultiplayer}
          onOpenAuth={() => setAuthModalMode('login')}
          onOpenAboutMarkOne={() => setAboutMarkOneOpen(true)}
          iosGuideOpen={iosGuideOpen}
          onIosGuideOpenChange={setIosGuideOpen}
        />
        {authModalNode}
        {serverUrlModalNode}
        {aboutMarkOneNode}
        {exitAppModalNode}
        {sessionToastNode}
        {splashNode}
      </>
    );
  }

  if (screen === 'multiplayer') {
    return (
      <>
        <MultiplayerLobby
          profile={profile}
          connectionMode={connectionMode}
          waitingRoom={waitingRoom}
          openRooms={openRooms}
          openRoomsLoading={openRoomsLoading}
          actionLoading={mpActionLoading}
          autoJoinRoomCode={autoJoinRoomCode}
          error={mpError}
          onBack={handleBackToMenu}
          onOpenServerSettings={() => setServerUrlModalOpen(true)}
          onOpenAuth={() => setAuthModalMode('login')}
          onCreateRoom={(pref) => void handleCreateRoom(pref)}
          onJoinRoom={(code) => void handleJoinRoom(code)}
          onCancelRoom={() => void handleCancelRoom()}
          onRefreshOpenRooms={() => void refreshOpenRooms()}
          onSimulateFriendJoin={handleSimulateFriendJoin}
        />
        {authModalNode}
        {serverUrlModalNode}
        {aboutMarkOneNode}
        {sessionToastNode}
        {splashNode}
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
          onOpenServerSettings={() => setServerUrlModalOpen(true)}
          onOpenAboutMarkOne={() => setAboutMarkOneOpen(true)}
          onUpdateProfile={handleUpdateProfile}
          onLogout={handleLogout}
          onRefreshLeaderboard={() => void refreshLeaderboard()}
        />
        {authModalNode}
        {serverUrlModalNode}
        {aboutMarkOneNode}
        {sessionToastNode}
        {splashNode}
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
        {serverUrlModalNode}
        {sessionToastNode}
      </>
    );
  }

  const whiteAdvantage = Math.max(0, game.capturedSummary.materialDiff);
  const blackAdvantage = Math.max(0, -game.capturedSummary.materialDiff);

  const topColor = game.flipped ? 'w' : 'b';
  const bottomColor = game.flipped ? 'b' : 'w';

  const statusText =
    game.outcome !== 'ongoing'
      ? getOutcomeTranslation(lang, game.outcome, game.winner)
      : game.inCheck
        ? t('arena.check')
        : game.totalPlies === 0
          ? t('arena.ready')
          : t('arena.moveNumber', { num: Math.ceil(game.totalPlies / 2) });

  const isOnlineMode = game.mode === 'online';
  const isMyOnlineTurn = isOnlineMode && game.turn === game.playerColor;

  const renderPlayerStrip = (side: 'w' | 'b') => {
    const isWhite = side === 'w';
    const isAiSide = game.mode === 'ai' && game.activeStage && side !== game.playerColor;

    if (isOnlineMode && activeRoom) {
      const isMe = side === game.playerColor;
      const opponent = getOpponentInfoInRoom(activeRoom, profile?.id);
      const label = isMe
        ? profile?.displayName ?? t('common.you')
        : opponent?.name ?? t('common.opponent');
      const subtitle = isMe
        ? `${profile?.elo ?? 800} ${t('common.elo')}`
        : `${opponent?.elo ?? 800} ${t('common.elo')}`;
      const avatarId = isMe ? profile?.avatarId : opponent?.avatarId;

      return (
        <PlayerStrip
          color={side}
          label={label}
          subtitle={subtitle}
          playerAvatarId={avatarId}
          capturedPieces={
            isWhite ? game.capturedSummary.byWhite : game.capturedSummary.byBlack
          }
          advantage={isWhite ? whiteAdvantage : blackAdvantage}
          isActive={game.phase === 'playing' && game.turn === side}
          isInCheck={game.outcome === 'ongoing' && game.inCheck && game.turn === side}
          isWinner={game.outcome !== 'ongoing' && game.winner === side}
          activeStatusText={isMe ? t('arena.yourTurn') : t('arena.waitingShort')}
        />
      );
    }

    const label = isAiSide
      ? game.activeStage!.name
      : game.mode === 'ai'
        ? profile
          ? profile.displayName
          : t('arena.youWithColor', {
              color: isWhite ? t('common.white') : t('common.black'),
            })
        : isWhite
          ? t('common.white')
          : t('common.black');

    const subtitle = isAiSide
      ? `Stage ${game.activeStage!.id} • ${getDifficultyTranslation(lang, game.activeStage!.id)}`
      : game.mode === 'ai' && profile
        ? `${profile.elo} ${t('common.elo')}`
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
              onClick={isOnlineMode ? handleBackToLobby : handleBackToMenu}
              aria-label={
                isOnlineMode ? t('arena.backToLobbyAria') : t('common.backToMenuAria')
              }
              className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium text-white transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 -ml-1 shrink-0" />
              <span className="hidden sm:inline">
                {isOnlineMode ? t('arena.lobbyBtn') : t('common.menuMain')}
              </span>
              <span className="sm:hidden">
                {isOnlineMode ? t('arena.lobbyShort') : t('common.menuShort')}
              </span>
            </button>
          </div>

          <h1 className="font-display font-bold text-sm sm:text-base tracking-tight text-white whitespace-nowrap text-center">
            {isOnlineMode && activeRoom
              ? t('arena.roomTitle', { code: activeRoom.roomCode })
              : game.mode === 'ai' && game.activeStage
                ? `Stage ${game.activeStage.id} • ${game.activeStage.name}`
                : t('app.name')}
          </h1>

          <div className="flex items-center justify-end gap-1.5 sm:gap-2">
            <div className="hidden sm:flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-3 py-1 text-xs font-semibold text-slate-100 tabular-nums whitespace-nowrap">
                <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  {campaignStats.clearedCount}/{campaignStats.totalStages}{' '}
                  {t('common.clearedShort')}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-3 py-1 text-xs font-semibold text-slate-100 tabular-nums whitespace-nowrap">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                <span>
                  {campaignStats.totalStars}/{campaignStats.maxStars}{' '}
                  {t('common.starsShort')}
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={openCustomization}
              data-testid="open-customization-btn-arena"
              aria-label={t('custom.openAria')}
              title={t('custom.openTitle')}
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 border border-white/15 text-amber-300 transition-all duration-200 active:scale-[0.95] shrink-0 cursor-pointer"
            >
              <Palette className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              aria-label={t('arena.viewHistoryAria')}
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
            aria-label={t('arena.boardSectionAria')}
            className="w-full max-w-[min(95vw,calc(100dvh-270px),640px)] lg:max-w-[min(calc(100dvh-265px),640px)] flex flex-col gap-2 sm:gap-2.5 shrink-0"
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
            roomCode={activeRoom?.roomCode ?? null}
            isMyTurn={isMyOnlineTurn}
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
            aria-label={t('arena.controlsAria')}
            className={`w-full max-w-[min(95vw,calc(100dvh-270px),640px)] lg:hidden grid gap-1.5 pt-1 ${
              isOnlineMode
                ? game.outcome === 'ongoing'
                  ? 'grid-cols-3'
                  : 'grid-cols-2'
                : game.mode === 'ai' && game.outcome === 'ongoing'
                  ? 'grid-cols-5'
                  : 'grid-cols-4'
            }`}
          >
            {!isOnlineMode && (
              <button
                type="button"
                onClick={game.undoMove}
                disabled={!game.canUndo}
                aria-label={t('arena.undoAria')}
                className="flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-2xl backdrop-blur-md bg-white/[0.08] text-white border border-white/12 transition-all duration-200 active:scale-[0.98] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
                <span className="text-[10px] font-semibold whitespace-nowrap">
                  {t('arena.undo')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={game.flipBoard}
              aria-label={t('arena.flipAria')}
              className="flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-2xl backdrop-blur-md bg-white/[0.08] text-white border border-white/12 transition-all duration-200 active:scale-[0.98] cursor-pointer"
            >
              <FlipVertical2 className="w-4 h-4" />
              <span className="text-[10px] font-semibold whitespace-nowrap">
                {t('arena.flipShort')}
              </span>
            </button>

            <button
              type="button"
              onClick={game.toggleSound}
              aria-label={
                game.soundEnabled ? t('arena.soundOffAria') : t('arena.soundOnAria')
              }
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
                {game.soundEnabled ? t('arena.soundShortOn') : t('arena.soundShortOff')}
              </span>
            </button>

            {(game.mode === 'ai' || isOnlineMode) && game.outcome === 'ongoing' && (
              <button
                type="button"
                onClick={game.resignGame}
                aria-label={t('arena.resignAria')}
                className="flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-2xl backdrop-blur-md bg-rose-500/18 text-rose-200 border border-rose-400/30 transition-all duration-200 active:scale-[0.98] cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                <span className="text-[10px] font-semibold whitespace-nowrap">
                  {t('arena.resignShort')}
                </span>
              </button>
            )}

            {!isOnlineMode && (
              <button
                type="button"
                onClick={game.resetGame}
                aria-label={t('arena.resetAria')}
                className="flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-2xl backdrop-blur-md bg-rose-500/18 text-rose-200 border border-rose-400/30 transition-all duration-200 active:scale-[0.98] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span className="text-[10px] font-semibold whitespace-nowrap">
                  {t('arena.reset')}
                </span>
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Frosted Glass Move History Sheet */}
      {mobileHistoryOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end justify-center bg-slate-950/60 backdrop-blur-sm p-3 safe-area-bottom"
          role="dialog"
          aria-modal="true"
          aria-label={t('arena.moveHistory')}
          onClick={() => setMobileHistoryOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[65dvh] flex flex-col rounded-3xl backdrop-blur-xl bg-[#162034]/92 border border-white/18 shadow-2xl overflow-hidden animate-modal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <h2 className="font-display font-bold text-base text-white tracking-tight">
                {t('arena.moveHistory')}
              </h2>
              <button
                type="button"
                onClick={() => setMobileHistoryOpen(false)}
                aria-label={t('arena.closeHistoryAria')}
                className="flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 transition-all duration-200 active:scale-[0.98] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto arena-scroll p-4">
              {game.movePairs.length === 0 ? (
                <p className="text-sm text-slate-300/80 text-center py-6">
                  {t('arena.noMovesPlayed')}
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
      {game.phase === 'gameover' && game.gameEndSnapshot && !gameOverDismissed && (
        <GameOverModal
          snapshot={game.gameEndSnapshot}
          onPlayAgain={isOnlineMode ? handleBackToLobby : game.resetGame}
          onNextStage={handleNextStage}
          onBackToMenu={handleBackToMenu}
          onBackToLobby={isOnlineMode ? handleBackToLobby : undefined}
          onUndo={game.undoMove}
        />
      )}

      {authModalNode}
      {serverUrlModalNode}
      {leaveMatchModalNode}
      {sessionToastNode}
    </div>
  );
}
