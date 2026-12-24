import {
  ChevronLeft,
  Flag,
  FlipVertical2,
  Handshake,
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
import { LiveChatSheet } from './components/LiveChatSheet';
import { MainMenu } from './components/MainMenu';
import { AboutMarkOneModal, StudioSplash } from './components/MarkOneBrand';
import { MatchReplayScreen } from './components/MatchReplayScreen';
import { MoveHistoryPanel } from './components/MoveHistoryPanel';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { PlayerStrip } from './components/PlayerStrip';
import { ProfilePage } from './components/ProfilePage';
import { PromotionModal } from './components/PromotionModal';
import { PuzzlePage } from './components/PuzzlePage';
import { ServerUrlModal } from './components/ServerUrlModal';
import { VoiceRecordingOverlay } from './components/VoiceRecordingOverlay';
import { CURATED_PUZZLES } from './data/puzzles';
import { applyEloUpdate } from './game/accountLogic';
import {
  loadPuzzleProgress,
  markPuzzleSolved,
  resetPuzzleStreak,
  savePuzzleProgress,
  type PuzzleProgressState,
} from './game/puzzleLogic';
import {
  appendMatchHistory,
  loadMatchHistory,
  type MatchHistoryMode,
  type MatchHistoryRecord,
  type MatchHistoryResult,
} from './game/matchHistory';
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
import { audioEngine } from './game/audioEngine';
import {
  buildSearchWithoutRoomParam,
  canSendChatMessage,
  canSendEmote,
  CHAT_COOLDOWN_MS,
  CHAT_PREVIEW_DISPLAY_MS,
  computeRemainingClocks,
  DEFAULT_TIME_CONTROL_SEC,
  EMOTE_COOLDOWN_MS,
  EMOTE_DISPLAY_MS,
  extractInviteRoomCodeFromSearch,
  getOpponentInfoInRoom,
  getPlayerColorInRoom,
  LOW_TIME_WARNING_MS,
  mergeRoomChatMessages,
  mergeRoomVoiceNotes,
  VOICE_COOLDOWN_MS,
  VOICE_PREVIEW_AUTOPLAY_MS,
  VOICE_PREVIEW_BLOCKED_MS,
} from './game/multiplayerLogic';
import { detectIsIOSDevice } from './game/pwaInstallLogic';
import { voiceAudioPlayer } from './game/voiceAudioPlayer';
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
import { useVoiceRecorder, type VoiceRecorderErrorReason } from './hooks/useVoiceRecorder';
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
  claimTimeout,
  computeSimulatedFriendReply,
  createRoom,
  fetchOpenRooms,
  fetchRoomByCode,
  getLocalRoomChatMessages,
  getLocalRoomVoiceNotes,
  joinRoom,
  offerDraw,
  requestRematch,
  resignOrCancelRoom,
  respondDraw,
  sendEmote,
  sendRoomChat,
  sendRoomVoice,
  simulateFriendAcceptRematch,
  simulateFriendChatReply,
  simulateFriendEmote,
  simulateFriendJoin,
  submitOnlineMove,
  subscribeRoomBroadcast,
  subscribeRoomChatBroadcast,
  subscribeRoomVoiceBroadcast,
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
import type {
  MultiplayerRoom,
  RoomChatMessage,
  RoomVoiceNote,
  TimeControlSec,
} from './types/multiplayer';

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
  const [passPlayTimerModalOpen, setPassPlayTimerModalOpen] = useState(false);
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
  const simEmoteTimerRef = useRef<number | null>(null);
  const simRematchTimerRef = useRef<number | null>(null);
  const onlineFinishedRoomRef = useRef<string | null>(null);
  const onlineMyColorRef = useRef<PieceColor>('w');
  const remoteResignFlagRef = useRef(false);
  const timeoutSentRoomRef = useRef<string | null>(null);
  const lastLowTimeTickSecRef = useRef<number | null>(null);
  const lastSeenEmoteIdRef = useRef<string | null>(null);
  const emoteBubbleClearTimerRef = useRef<number | null>(null);
  const lastSentEmoteAtRef = useRef<number | null>(null);
  const emoteCooldownTimerRef = useRef<number | null>(null);

  const [passPlayTimeControlSec, setPassPlayTimeControlSec] =
    useState<TimeControlSec>(DEFAULT_TIME_CONTROL_SEC);
  const [localClockMs, setLocalClockMs] = useState<{ whiteMs: number; blackMs: number } | null>(
    null
  );
  const localClockRef = useRef<{
    whiteMs: number;
    blackMs: number;
    lastTickAt: number;
    active: boolean;
  } | null>(null);
  const [onlineClockMs, setOnlineClockMs] = useState<{ whiteMs: number; blackMs: number } | null>(
    null
  );
  const [drawActionLoading, setDrawActionLoading] = useState(false);
  const [rematchActionLoading, setRematchActionLoading] = useState(false);
  const [emoteCooldownActive, setEmoteCooldownActive] = useState(false);
  const [activeEmoteBubble, setActiveEmoteBubble] = useState<{
    id: string;
    color: PieceColor;
    content: string;
  } | null>(null);

  // In-Game Live Chat state (Multiplayer Online)
  const [chatOpen, setChatOpen] = useState(false);
  const chatOpenRef = useRef(false);
  chatOpenRef.current = chatOpen;
  const [chatMessages, setChatMessages] = useState<RoomChatMessage[]>([]);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [chatMuted, setChatMuted] = useState(false);
  const chatMutedRef = useRef(false);
  chatMutedRef.current = chatMuted;
  const [chatCooldownActive, setChatCooldownActive] = useState(false);
  const [chatPreview, setChatPreview] = useState<{
    id: string;
    senderName: string;
    text: string;
  } | null>(null);
  const lastSentChatAtRef = useRef<number | null>(null);
  const chatCooldownTimerRef = useRef<number | null>(null);
  const chatPreviewTimerRef = useRef<number | null>(null);
  const simChatTimerRef = useRef<number | null>(null);
  const seenOpponentChatIdsRef = useRef<Set<string>>(new Set());
  const chatInitializedRoomRef = useRef<string | null>(null);

  // Walkie-Talkie / Push-to-Talk Voice Note state (Multiplayer Online)
  const [voiceNotes, setVoiceNotes] = useState<RoomVoiceNote[]>([]);
  const voiceNotesRef = useRef<RoomVoiceNote[]>([]);
  voiceNotesRef.current = voiceNotes;
  const [autoPlayVoice, setAutoPlayVoice] = useState(true);
  const autoPlayVoiceRef = useRef(true);
  autoPlayVoiceRef.current = autoPlayVoice;
  const [voiceCooldownActive, setVoiceCooldownActive] = useState(false);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [playingProgress, setPlayingProgress] = useState(0);
  const [voicePreview, setVoicePreview] = useState<{
    id: string;
    senderName: string;
    durationMs: number;
    isPlaying: boolean;
    blockedAutoplay: boolean;
  } | null>(null);
  const [isVoiceAudioUnlocked, setIsVoiceAudioUnlocked] = useState<boolean>(() =>
    voiceAudioPlayer.isUnlocked()
  );
  const [isIOSDevice] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') return false;
    return detectIsIOSDevice(navigator.userAgent || '', navigator.maxTouchPoints || 0);
  });
  const lastSentVoiceAtRef = useRef<number | null>(null);
  const voiceCooldownTimerRef = useRef<number | null>(null);
  const voicePreviewTimerRef = useRef<number | null>(null);
  const seenOpponentVoiceIdsRef = useRef<Set<string>>(new Set());
  const voiceInitializedRoomRef = useRef<string | null>(null);
  const cancelVoiceRecorderRef = useRef<() => void>(() => {});

  useEffect(() => {
    return voiceAudioPlayer.subscribeUnlock(setIsVoiceAudioUnlocked);
  }, []);

  const [lastSelectedStageId, setLastSelectedStageId] = useState(1);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  // Match History & Replay Mode state
  const [matchHistory, setMatchHistory] = useState<MatchHistoryRecord[]>(() =>
    loadMatchHistory()
  );
  const [replayRecord, setReplayRecord] = useState<MatchHistoryRecord | null>(null);
  const savedCurrentMatchRef = useRef(false);
  const lastFinishedRecordRef = useRef<MatchHistoryRecord | null>(null);

  // Tactics Puzzle Mode state
  const [puzzleProgress, setPuzzleProgress] = useState<PuzzleProgressState>(() =>
    loadPuzzleProgress()
  );
  const [activePuzzleId, setActivePuzzleId] = useState<string | null>(null);
  const [puzzlePromotionOpen, setPuzzlePromotionOpen] = useState(false);
  const [puzzleCancelPromoTick, setPuzzleCancelPromoTick] = useState(0);

  const handlePuzzleSolved = useCallback((puzzleId: string) => {
    setPuzzleProgress((prev) => {
      const next = markPuzzleSolved(prev, puzzleId);
      savePuzzleProgress(next);
      return next;
    });
  }, []);

  const handlePuzzleWrongMove = useCallback(() => {
    setPuzzleProgress((prev) => {
      const next = resetPuzzleStreak(prev);
      if (next !== prev) {
        savePuzzleProgress(next);
      }
      return next;
    });
  }, []);

  const handleOpenPuzzles = useCallback(() => {
    setPuzzlePromotionOpen(false);
    setActivePuzzleId(null);
    setScreen('puzzle');
  }, []);

  const clearSimReplyTimer = useCallback(() => {
    if (simReplyTimerRef.current !== null) {
      window.clearTimeout(simReplyTimerRef.current);
      simReplyTimerRef.current = null;
    }
    if (simEmoteTimerRef.current !== null) {
      window.clearTimeout(simEmoteTimerRef.current);
      simEmoteTimerRef.current = null;
    }
    if (simRematchTimerRef.current !== null) {
      window.clearTimeout(simRematchTimerRef.current);
      simRematchTimerRef.current = null;
    }
  }, []);

  const stopVoicePlayback = useCallback(() => {
    voiceAudioPlayer.stop();
    setPlayingVoiceId(null);
    setPlayingProgress(0);
    setVoicePreview((prev) => (prev ? { ...prev, isPlaying: false } : prev));
  }, []);

  const resetChatTimersAndState = useCallback(
    (clearRoomSeed = true) => {
      cancelVoiceRecorderRef.current();
      stopVoicePlayback();
      if (chatCooldownTimerRef.current !== null) {
        window.clearTimeout(chatCooldownTimerRef.current);
        chatCooldownTimerRef.current = null;
      }
      if (chatPreviewTimerRef.current !== null) {
        window.clearTimeout(chatPreviewTimerRef.current);
        chatPreviewTimerRef.current = null;
      }
      if (simChatTimerRef.current !== null) {
        window.clearTimeout(simChatTimerRef.current);
        simChatTimerRef.current = null;
      }
      if (voiceCooldownTimerRef.current !== null) {
        window.clearTimeout(voiceCooldownTimerRef.current);
        voiceCooldownTimerRef.current = null;
      }
      if (voicePreviewTimerRef.current !== null) {
        window.clearTimeout(voicePreviewTimerRef.current);
        voicePreviewTimerRef.current = null;
      }
      lastSentChatAtRef.current = null;
      lastSentVoiceAtRef.current = null;
      setChatCooldownActive(false);
      setVoiceCooldownActive(false);
      setChatPreview(null);
      setVoicePreview(null);
      setChatUnreadCount(0);
      setChatOpen(false);
      chatOpenRef.current = false;
      setChatMessages([]);
      setVoiceNotes([]);
      if (clearRoomSeed) {
        seenOpponentChatIdsRef.current = new Set();
        chatInitializedRoomRef.current = null;
        seenOpponentVoiceIdsRef.current = new Set();
        voiceInitializedRoomRef.current = null;
      }
    },
    [stopVoicePlayback]
  );

  useEffect(() => {
    return () => {
      clearSimReplyTimer();
      stopVoicePlayback();
      if (emoteBubbleClearTimerRef.current !== null) {
        window.clearTimeout(emoteBubbleClearTimerRef.current);
      }
      if (emoteCooldownTimerRef.current !== null) {
        window.clearTimeout(emoteCooldownTimerRef.current);
      }
      if (chatCooldownTimerRef.current !== null) {
        window.clearTimeout(chatCooldownTimerRef.current);
      }
      if (chatPreviewTimerRef.current !== null) {
        window.clearTimeout(chatPreviewTimerRef.current);
      }
      if (simChatTimerRef.current !== null) {
        window.clearTimeout(simChatTimerRef.current);
      }
      if (voiceCooldownTimerRef.current !== null) {
        window.clearTimeout(voiceCooldownTimerRef.current);
      }
      if (voicePreviewTimerRef.current !== null) {
        window.clearTimeout(voicePreviewTimerRef.current);
      }
    };
  }, [clearSimReplyTimer, stopVoicePlayback]);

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

  // Dual-unlock HTMLAudioElement & AudioContext on first touch/click inside Multiplayer Arena
  useEffect(() => {
    if (screen !== 'playing' || game.mode !== 'online' || !activeRoom) return;
    if (isVoiceAudioUnlocked) return;

    const handleFirstGesture = () => {
      voiceAudioPlayer.unlockAudioForIOS();
    };

    document.addEventListener('touchstart', handleFirstGesture, { passive: true });
    document.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    return () => {
      document.removeEventListener('touchstart', handleFirstGesture);
      document.removeEventListener('pointerdown', handleFirstGesture);
    };
  }, [activeRoom, game.mode, isVoiceAudioUnlocked, screen]);

  // Auto-save finished match record (Campaign, Pass & Play, Multiplayer Online)
  useEffect(() => {
    if (game.phase !== 'gameover' || !game.gameEndSnapshot) {
      savedCurrentMatchRef.current = false;
      return;
    }
    if (savedCurrentMatchRef.current) return;
    const snap = game.gameEndSnapshot;
    savedCurrentMatchRef.current = true;

    const historyMode: MatchHistoryMode =
      snap.mode === 'online'
        ? 'multiplayer'
        : snap.mode === 'ai'
          ? 'campaign'
          : 'pass_play';

    const playerColor: PieceColor = snap.playerColor ?? 'w';
    let result: MatchHistoryResult = 'draw';
    if (snap.winner !== null) {
      result = snap.winner === playerColor ? 'win' : 'loss';
    }

    let whiteName = t('common.white');
    let blackName = t('common.black');
    if (historyMode === 'multiplayer' && activeRoomRef.current) {
      const opp = getOpponentInfoInRoom(activeRoomRef.current, profileRef.current?.id);
      const myName = profileRef.current?.displayName ?? t('common.you');
      const oppName = opp?.name ?? t('common.opponent');
      whiteName = playerColor === 'w' ? myName : oppName;
      blackName = playerColor === 'b' ? myName : oppName;
    } else if (historyMode === 'campaign' && game.activeStage) {
      const myName = profileRef.current?.displayName ?? t('common.you');
      const aiName = game.activeStage.name;
      whiteName = playerColor === 'w' ? myName : aiName;
      blackName = playerColor === 'b' ? myName : aiName;
    }

    const recordId =
      historyMode === 'multiplayer' && snap.roomCode
        ? `mp-${snap.roomCode}`
        : `${historyMode}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const record: MatchHistoryRecord = {
      id: recordId,
      dateIso: new Date().toISOString(),
      mode: historyMode,
      whiteName,
      blackName,
      playerColor,
      result,
      endReason: snap.outcome,
      pgn: game.pgn,
      movesSan: [...game.historySan],
      moveCount: Math.ceil(game.historySan.length / 2),
      eloDelta: snap.eloDelta,
    };

    lastFinishedRecordRef.current = record;
    setMatchHistory(appendMatchHistory(record));
  }, [game.phase, game.gameEndSnapshot, game.activeStage, game.historySan, game.pgn, t]);

  const handleOpenReviewFromGameOver = useCallback(() => {
    const rec = lastFinishedRecordRef.current;
    if (rec) {
      setReplayRecord(rec);
    }
  }, []);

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

  const showEmoteBubbleForRoom = useCallback(
    (room: MultiplayerRoom, emote: { id: string; senderId: string; content: string }) => {
      if (lastSeenEmoteIdRef.current === emote.id) return;
      lastSeenEmoteIdRef.current = emote.id;
      const senderColor: PieceColor =
        getPlayerColorInRoom(room, emote.senderId) ??
        (emote.senderId === room.hostId ? room.hostColor : room.hostColor === 'w' ? 'b' : 'w');

      setActiveEmoteBubble({
        id: emote.id,
        color: senderColor,
        content: emote.content,
      });
      audioEngine.playEmotePop();

      if (emoteBubbleClearTimerRef.current !== null) {
        window.clearTimeout(emoteBubbleClearTimerRef.current);
      }
      emoteBubbleClearTimerRef.current = window.setTimeout(() => {
        emoteBubbleClearTimerRef.current = null;
        setActiveEmoteBubble((prev) => (prev && prev.id === emote.id ? null : prev));
      }, EMOTE_DISPLAY_MS);
    },
    []
  );

  const syncIncomingChatMessages = useCallback(
    (incoming: readonly RoomChatMessage[] | undefined, roomCode: string, notifyIfNew: boolean) => {
      if (!incoming) return;
      if (activeRoomRef.current?.roomCode !== roomCode) return;

      setChatMessages((prev) => mergeRoomChatMessages(prev, incoming));

      const myId = profileRef.current?.id;
      const newOpponentMsgs: RoomChatMessage[] = [];
      for (const msg of incoming) {
        if (msg.senderId === myId) continue;
        if (!seenOpponentChatIdsRef.current.has(msg.id)) {
          seenOpponentChatIdsRef.current.add(msg.id);
          newOpponentMsgs.push(msg);
        }
      }

      if (newOpponentMsgs.length === 0) return;

      if (!notifyIfNew || chatOpenRef.current) {
        return;
      }

      setChatUnreadCount((c) => c + newOpponentMsgs.length);
      const latest = newOpponentMsgs[newOpponentMsgs.length - 1];

      if (!chatMutedRef.current) {
        if (gameRef.current?.soundEnabled) {
          audioEngine.playChatPop();
        }
        setChatPreview({
          id: latest.id,
          senderName: latest.senderName,
          text: latest.text,
        });
        if (chatPreviewTimerRef.current !== null) {
          window.clearTimeout(chatPreviewTimerRef.current);
        }
        chatPreviewTimerRef.current = window.setTimeout(() => {
          chatPreviewTimerRef.current = null;
          setChatPreview((prev) => (prev && prev.id === latest.id ? null : prev));
        }, CHAT_PREVIEW_DISPLAY_MS);
      }
    },
    []
  );

  const scheduleVoicePreviewClear = useCallback((noteId: string, delayMs: number) => {
    if (voicePreviewTimerRef.current !== null) {
      window.clearTimeout(voicePreviewTimerRef.current);
    }
    voicePreviewTimerRef.current = window.setTimeout(() => {
      voicePreviewTimerRef.current = null;
      setVoicePreview((prev) => (prev && prev.id === noteId ? null : prev));
    }, delayMs);
  }, []);

  const playVoiceNote = useCallback(
    (note: RoomVoiceNote, isAutoPlayAttempt = false) => {
      if (!isAutoPlayAttempt) {
        voiceAudioPlayer.unlockAudioForIOS();
      }

      setPlayingVoiceId(note.id);
      setPlayingProgress(0);
      setVoicePreview((prev) =>
        prev && prev.id === note.id
          ? { ...prev, isPlaying: true, blockedAutoplay: false }
          : prev
      );

      void voiceAudioPlayer.play(note.audioData, note.durationMs, isAutoPlayAttempt, {
        onStart: () => {
          setPlayingVoiceId(note.id);
          setVoicePreview((prev) =>
            prev && prev.id === note.id
              ? { ...prev, isPlaying: true, blockedAutoplay: false }
              : prev
          );
          scheduleVoicePreviewClear(
            note.id,
            Math.max(VOICE_PREVIEW_AUTOPLAY_MS, note.durationMs + 1500)
          );
        },
        onProgress: (progress) => {
          setPlayingProgress(progress);
        },
        onEnded: () => {
          setPlayingVoiceId(null);
          setPlayingProgress(0);
          setVoicePreview((prev) =>
            prev && prev.id === note.id ? { ...prev, isPlaying: false } : prev
          );
          scheduleVoicePreviewClear(note.id, 1200);
        },
        onBlocked: () => {
          setPlayingVoiceId(null);
          setPlayingProgress(0);
          setVoicePreview({
            id: note.id,
            senderName: note.senderName,
            durationMs: note.durationMs,
            isPlaying: false,
            blockedAutoplay: true,
          });
          scheduleVoicePreviewClear(note.id, VOICE_PREVIEW_BLOCKED_MS);
        },
        onError: () => {
          setPlayingVoiceId(null);
          setPlayingProgress(0);
          setVoicePreview((prev) =>
            prev && prev.id === note.id ? { ...prev, isPlaying: false } : prev
          );
        },
      });
    },
    [scheduleVoicePreviewClear]
  );

  const handleTogglePlayVoice = useCallback(
    (note: RoomVoiceNote) => {
      if (playingVoiceId === note.id) {
        stopVoicePlayback();
        return;
      }
      playVoiceNote(note, false);
    },
    [playVoiceNote, playingVoiceId, stopVoicePlayback]
  );

  const syncIncomingVoiceNotes = useCallback(
    (incoming: readonly RoomVoiceNote[] | undefined, roomCode: string, notifyIfNew: boolean) => {
      if (!incoming) return;
      if (activeRoomRef.current?.roomCode !== roomCode) return;

      setVoiceNotes((prev) => mergeRoomVoiceNotes(prev, incoming));

      const myId = profileRef.current?.id;
      const newOpponentNotes: RoomVoiceNote[] = [];
      for (const note of incoming) {
        if (note.senderId === myId) continue;
        if (!seenOpponentVoiceIdsRef.current.has(note.id)) {
          seenOpponentVoiceIdsRef.current.add(note.id);
          newOpponentNotes.push(note);
        }
      }

      if (newOpponentNotes.length === 0 || !notifyIfNew) return;

      if (!chatOpenRef.current) {
        setChatUnreadCount((c) => c + newOpponentNotes.length);
      }

      if (chatMutedRef.current) return;

      const latest = newOpponentNotes[newOpponentNotes.length - 1];
      const shouldAutoPlay =
        autoPlayVoiceRef.current && (gameRef.current?.soundEnabled ?? true);

      setVoicePreview({
        id: latest.id,
        senderName: latest.senderName,
        durationMs: latest.durationMs,
        isPlaying: false,
        blockedAutoplay: false,
      });

      if (shouldAutoPlay) {
        playVoiceNote(latest, true);
      } else {
        scheduleVoicePreviewClear(latest.id, VOICE_PREVIEW_AUTOPLAY_MS);
      }
    },
    [playVoiceNote, scheduleVoicePreviewClear]
  );

  const startOnlineSession = useCallback(
    (room: MultiplayerRoom) => {
      clearSimReplyTimer();
      resetChatTimersAndState(true);
      const existingLocalChat = getLocalRoomChatMessages(room.roomCode);
      if (existingLocalChat.length > 0) {
        setChatMessages(existingLocalChat);
        const myId = profileRef.current?.id;
        for (const msg of existingLocalChat) {
          if (msg.senderId !== myId) {
            seenOpponentChatIdsRef.current.add(msg.id);
          }
        }
      }
      chatInitializedRoomRef.current = room.roomCode;

      const existingLocalVoice = getLocalRoomVoiceNotes(room.roomCode);
      if (existingLocalVoice.length > 0) {
        setVoiceNotes(existingLocalVoice);
        const myId = profileRef.current?.id;
        for (const note of existingLocalVoice) {
          if (note.senderId !== myId) {
            seenOpponentVoiceIdsRef.current.add(note.id);
          }
        }
      }
      voiceInitializedRoomRef.current = room.roomCode;

      const myColor =
        getPlayerColorInRoom(room, profileRef.current?.id) ?? room.hostColor;
      onlineMyColorRef.current = myColor;
      onlineFinishedRoomRef.current = null;
      remoteResignFlagRef.current = false;
      timeoutSentRoomRef.current = null;
      lastLowTimeTickSecRef.current = null;
      lastSeenEmoteIdRef.current = room.meta?.lastEmote?.id ?? null;
      setActiveEmoteBubble(null);
      setDrawActionLoading(false);
      setRematchActionLoading(false);
      lastAppliedMoveCountRef.current = room.moveCount;
      activeRoomRef.current = room;
      setActiveRoom(room);
      waitingRoomRef.current = null;
      setWaitingRoom(null);
      setMpError(null);
      setMobileHistoryOpen(false);
      const initialClocks = computeRemainingClocks(
        room.meta,
        room.turn,
        room.status === 'playing',
        Date.now()
      );
      setOnlineClockMs(
        initialClocks ? { whiteMs: initialClocks.whiteMs, blackMs: initialClocks.blackMs } : null
      );
      localClockRef.current = null;
      setLocalClockMs(null);
      game.startMatch({
        mode: 'online',
        onlineColor: myColor,
        initialFen: room.fen,
        initialPgn: room.pgn,
      });
      setScreen('playing');
      scheduleSimulatedReply(room, myColor);
    },
    [clearSimReplyTimer, game, resetChatTimersAndState, scheduleSimulatedReply]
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

        if (room.meta?.lastEmote) {
          showEmoteBubbleForRoom(room, room.meta.lastEmote);
        }

        // Auto-transition both players seamlessly into rematch room once created
        if (
          room.status === 'finished' &&
          room.meta?.rematchRoomCode &&
          room.meta.rematchRoomCode !== currentActive.roomCode
        ) {
          const nextCode = room.meta.rematchRoomCode;
          void fetchRoomByCode(nextCode).then((res) => {
            if (res.ok && res.room && activeRoomRef.current?.roomCode === room.roomCode) {
              startOnlineSession(res.room);
            }
          });
          return;
        }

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
              : room.endReason === 'timeout'
                ? 'timeout'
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
    [game, refreshOpenRooms, showEmoteBubbleForRoom, startOnlineSession]
  );

  const applyIncomingRoomUpdateRef = useRef(applyIncomingRoomUpdate);
  applyIncomingRoomUpdateRef.current = applyIncomingRoomUpdate;
  const syncIncomingChatMessagesRef = useRef(syncIncomingChatMessages);
  syncIncomingChatMessagesRef.current = syncIncomingChatMessages;
  const syncIncomingVoiceNotesRef = useRef(syncIncomingVoiceNotes);
  syncIncomingVoiceNotesRef.current = syncIncomingVoiceNotes;

  // Sync waiting room / active online match + live chat & voice notes via 1.5s polling + BroadcastChannel
  useEffect(() => {
    const targetCode =
      waitingRoom?.roomCode ??
      (screen === 'playing' && game.mode === 'online' ? activeRoom?.roomCode : null);

    if (!targetCode) return;

    const unsubscribe = subscribeRoomBroadcast((room) => {
      if (room.roomCode === targetCode) {
        applyIncomingRoomUpdateRef.current(room);
      }
    });

    const unsubscribeChat = subscribeRoomChatBroadcast((code, messages) => {
      if (code === targetCode) {
        syncIncomingChatMessagesRef.current(messages, targetCode, true);
      }
    });

    const unsubscribeVoice = subscribeRoomVoiceBroadcast((code, notes) => {
      if (code === targetCode) {
        syncIncomingVoiceNotesRef.current(notes, targetCode, true);
      }
    });

    const syncNow = () => {
      void fetchRoomByCode(targetCode).then((res) => {
        if (res.ok && res.room) {
          setConnectionMode(res.connectionMode);
          applyIncomingRoomUpdateRef.current(res.room);
          if (res.messages) {
            const isFirstCloudSync = chatInitializedRoomRef.current !== targetCode;
            if (isFirstCloudSync) {
              chatInitializedRoomRef.current = targetCode;
            }
            syncIncomingChatMessagesRef.current(res.messages, targetCode, !isFirstCloudSync);
          }
          if (res.voiceNotes) {
            const isFirstVoiceSync = voiceInitializedRoomRef.current !== targetCode;
            if (isFirstVoiceSync) {
              voiceInitializedRoomRef.current = targetCode;
            }
            syncIncomingVoiceNotesRef.current(res.voiceNotes, targetCode, !isFirstVoiceSync);
          }
        }
      });
    };

    syncNow();
    const intervalId = window.setInterval(syncNow, 1500);

    return () => {
      unsubscribe();
      unsubscribeChat();
      unsubscribeVoice();
      window.clearInterval(intervalId);
    };
  }, [
    activeRoom?.roomCode,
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

  const maybePlayLowTimeTick = useCallback(
    (activeRemainingMs: number) => {
      if (activeRemainingMs <= 0 || activeRemainingMs >= LOW_TIME_WARNING_MS) {
        lastLowTimeTickSecRef.current = null;
        return;
      }
      const wholeSec = Math.ceil(activeRemainingMs / 1000);
      if (lastLowTimeTickSecRef.current !== wholeSec) {
        lastLowTimeTickSecRef.current = wholeSec;
        if (game.soundEnabled) {
          audioEngine.playClockTick();
        }
      }
    },
    [game.soundEnabled]
  );

  // Sync Online chess clock from room meta (turnStartedAt, whiteTimeMs, blackTimeMs)
  useEffect(() => {
    if (screen !== 'playing' || game.mode !== 'online' || !activeRoom) {
      setOnlineClockMs(null);
      return;
    }

    const meta = activeRoom.meta;
    if (!meta || meta.timeControlSec <= 0) {
      setOnlineClockMs(null);
      return;
    }

    const updateClocks = () => {
      const currentRoom = activeRoomRef.current;
      if (!currentRoom) return;
      const isPlaying = currentRoom.status === 'playing' && game.phase === 'playing';
      const calc = computeRemainingClocks(
        currentRoom.meta,
        currentRoom.turn,
        isPlaying,
        Date.now()
      );
      if (!calc) {
        setOnlineClockMs(null);
        return;
      }
      setOnlineClockMs({ whiteMs: calc.whiteMs, blackMs: calc.blackMs });

      if (isPlaying) {
        const activeMs = currentRoom.turn === 'w' ? calc.whiteMs : calc.blackMs;
        maybePlayLowTimeTick(activeMs);

        if (calc.timedOutColor && timeoutSentRoomRef.current !== currentRoom.roomCode) {
          timeoutSentRoomRef.current = currentRoom.roomCode;
          const winnerColor: PieceColor = calc.timedOutColor === 'w' ? 'b' : 'w';
          void claimTimeout(currentRoom.roomCode).then((res) => {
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
          gameRef.current?.applyRemoteGameEnd('timeout', winnerColor);
        }
      }
    };

    updateClocks();
    const id = window.setInterval(updateClocks, 250);
    return () => window.clearInterval(id);
  }, [
    activeRoom,
    game.mode,
    game.phase,
    handleUnauthorizedSession,
    maybePlayLowTimeTick,
    screen,
    syncRefreshedGuestProfile,
  ]);

  // Sync Pass & Play local chess clock
  useEffect(() => {
    if (screen !== 'playing' || game.mode !== 'pass-and-play' || game.phase !== 'playing') {
      return;
    }
    const clockState = localClockRef.current;
    if (!clockState || !clockState.active) return;

    clockState.lastTickAt = Date.now();
    const id = window.setInterval(() => {
      const state = localClockRef.current;
      if (!state || !state.active) return;
      const now = Date.now();
      const elapsed = Math.max(0, now - state.lastTickAt);
      state.lastTickAt = now;

      if (game.turn === 'w') {
        state.whiteMs = Math.max(0, state.whiteMs - elapsed);
      } else {
        state.blackMs = Math.max(0, state.blackMs - elapsed);
      }

      setLocalClockMs({ whiteMs: state.whiteMs, blackMs: state.blackMs });

      const activeMs = game.turn === 'w' ? state.whiteMs : state.blackMs;
      maybePlayLowTimeTick(activeMs);

      if (activeMs <= 0) {
        state.active = false;
        const winnerColor: PieceColor = game.turn === 'w' ? 'b' : 'w';
        gameRef.current?.applyRemoteGameEnd('timeout', winnerColor);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [game.mode, game.phase, game.turn, maybePlayLowTimeTick, screen]);

  const handleOpenCampaign = useCallback(() => {
    clearSimReplyTimer();
    localClockRef.current = null;
    setLocalClockMs(null);
    game.stopSession();
    setScreen('campaign');
  }, [clearSimReplyTimer, game]);

  const handleStartPassAndPlay = useCallback(() => {
    clearSimReplyTimer();
    activeRoomRef.current = null;
    setActiveRoom(null);
    setOnlineClockMs(null);
    lastLowTimeTickSecRef.current = null;
    if (passPlayTimeControlSec > 0) {
      const ms = passPlayTimeControlSec * 1000;
      localClockRef.current = {
        whiteMs: ms,
        blackMs: ms,
        lastTickAt: Date.now(),
        active: true,
      };
      setLocalClockMs({ whiteMs: ms, blackMs: ms });
    } else {
      localClockRef.current = null;
      setLocalClockMs(null);
    }
    game.startMatch({ mode: 'pass-and-play' });
    setScreen('playing');
  }, [clearSimReplyTimer, game, passPlayTimeControlSec]);

  const handleResetGame = useCallback(() => {
    if (game.mode === 'pass-and-play' && passPlayTimeControlSec > 0) {
      const ms = passPlayTimeControlSec * 1000;
      localClockRef.current = {
        whiteMs: ms,
        blackMs: ms,
        lastTickAt: Date.now(),
        active: true,
      };
      setLocalClockMs({ whiteMs: ms, blackMs: ms });
    } else {
      localClockRef.current = null;
      setLocalClockMs(null);
    }
    lastLowTimeTickSecRef.current = null;
    game.resetGame();
  }, [game, passPlayTimeControlSec]);

  const handleStartStage = useCallback(
    (stage: CampaignStageConfig, colorPreference: ColorPreference) => {
      clearSimReplyTimer();
      activeRoomRef.current = null;
      setActiveRoom(null);
      localClockRef.current = null;
      setLocalClockMs(null);
      setOnlineClockMs(null);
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
    async (colorPref: ColorPreference, timeControlSec: TimeControlSec) => {
      setMpActionLoading(true);
      setMpError(null);
      try {
        const activeProf = await ensureActiveProfile();
        if (!activeProf) {
          setMpError(t('err.needAuthCreateRoom'));
          setAuthModalMode('login');
          return;
        }
        const res = await createRoom(activeProf, colorPref, timeControlSec);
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

  const handleOfferDraw = useCallback(async () => {
    const currentRoom = activeRoomRef.current;
    const currentProfile = profileRef.current;
    if (!currentRoom || !currentProfile || currentRoom.status !== 'playing') return;
    if (currentRoom.meta?.drawOfferBy === currentProfile.id) return;

    setDrawActionLoading(true);
    try {
      const res = await offerDraw(currentRoom.roomCode, currentProfile.id);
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
    } finally {
      setDrawActionLoading(false);
    }
  }, [handleUnauthorizedSession, syncRefreshedGuestProfile]);

  const handleRespondDraw = useCallback(
    async (response: 'accept' | 'decline') => {
      const currentRoom = activeRoomRef.current;
      if (!currentRoom || currentRoom.status !== 'playing') return;
      setDrawActionLoading(true);
      try {
        const res = await respondDraw(currentRoom.roomCode, response);
        setConnectionMode(res.connectionMode);
        syncRefreshedGuestProfile(res.guestRefreshedProfile);
        if (res.unauthorized) {
          handleUnauthorizedSession({ openLogin: true, setMpErr: true });
          return;
        }
        if (res.room) {
          activeRoomRef.current = res.room;
          setActiveRoom(res.room);
          if (response === 'accept' && res.room.status === 'finished') {
            gameRef.current?.applyRemoteGameEnd('draw-agreement', null);
          }
        }
      } finally {
        setDrawActionLoading(false);
      }
    },
    [handleUnauthorizedSession, syncRefreshedGuestProfile]
  );

  const handleRequestRematch = useCallback(async () => {
    const currentRoom = activeRoomRef.current;
    const currentProfile = profileRef.current;
    if (!currentRoom || !currentProfile || currentRoom.status !== 'finished') return;

    setRematchActionLoading(true);
    try {
      const res = await requestRematch(currentRoom.roomCode, currentProfile.id);
      setConnectionMode(res.connectionMode);
      syncRefreshedGuestProfile(res.guestRefreshedProfile);
      if (res.unauthorized) {
        handleUnauthorizedSession({ openLogin: true, setMpErr: true });
        return;
      }
      if (res.rematchRoom) {
        startOnlineSession(res.rematchRoom);
        return;
      }
      if (res.room) {
        activeRoomRef.current = res.room;
        setActiveRoom(res.room);
        // Preview simulation helper: bot auto-accepts rematch with swapped colors
        if (res.room.isSimulated) {
          if (simRematchTimerRef.current !== null) {
            window.clearTimeout(simRematchTimerRef.current);
          }
          const oldCode = res.room.roomCode;
          simRematchTimerRef.current = window.setTimeout(() => {
            simRematchTimerRef.current = null;
            const created = simulateFriendAcceptRematch(oldCode);
            if (created && activeRoomRef.current?.roomCode === oldCode) {
              startOnlineSession(created.rematchRoom);
            }
          }, 950);
        }
      }
    } finally {
      setRematchActionLoading(false);
    }
  }, [handleUnauthorizedSession, startOnlineSession, syncRefreshedGuestProfile]);

  const handleSendEmote = useCallback(
    async (content: string) => {
      const currentRoom = activeRoomRef.current;
      const currentProfile = profileRef.current;
      if (!currentRoom || !currentProfile) return;
      const nowMs = Date.now();
      if (!canSendEmote(lastSentEmoteAtRef.current, nowMs, EMOTE_COOLDOWN_MS)) return;

      lastSentEmoteAtRef.current = nowMs;
      setEmoteCooldownActive(true);
      if (emoteCooldownTimerRef.current !== null) {
        window.clearTimeout(emoteCooldownTimerRef.current);
      }
      emoteCooldownTimerRef.current = window.setTimeout(() => {
        emoteCooldownTimerRef.current = null;
        setEmoteCooldownActive(false);
      }, EMOTE_COOLDOWN_MS);

      const res = await sendEmote(currentRoom.roomCode, currentProfile.id, content);
      setConnectionMode(res.connectionMode);
      syncRefreshedGuestProfile(res.guestRefreshedProfile);
      if (res.unauthorized) {
        handleUnauthorizedSession({ openLogin: true, setMpErr: true });
        return;
      }
      if (res.room) {
        activeRoomRef.current = res.room;
        setActiveRoom(res.room);
        if (res.room.meta?.lastEmote) {
          showEmoteBubbleForRoom(res.room, res.room.meta.lastEmote);
        }
        // Preview simulation helper: bot occasionally replies with a fun emote
        if (res.room.isSimulated && res.room.status === 'playing') {
          if (simEmoteTimerRef.current !== null) {
            window.clearTimeout(simEmoteTimerRef.current);
          }
          const targetCode = res.room.roomCode;
          const replyPool = ['🔥', '😂', '👏', 'GG!'];
          const reply = replyPool[Math.floor(Math.random() * replyPool.length)];
          simEmoteTimerRef.current = window.setTimeout(() => {
            simEmoteTimerRef.current = null;
            if (activeRoomRef.current?.roomCode !== targetCode) return;
            const updated = simulateFriendEmote(targetCode, reply);
            if (updated?.meta?.lastEmote) {
              activeRoomRef.current = updated;
              setActiveRoom(updated);
              showEmoteBubbleForRoom(updated, updated.meta.lastEmote);
            }
          }, 1150);
        }
      }
    },
    [handleUnauthorizedSession, showEmoteBubbleForRoom, syncRefreshedGuestProfile]
  );

  const handleOpenChat = useCallback(() => {
    if (chatPreviewTimerRef.current !== null) {
      window.clearTimeout(chatPreviewTimerRef.current);
      chatPreviewTimerRef.current = null;
    }
    setChatPreview(null);
    setChatUnreadCount(0);
    setChatOpen(true);
    chatOpenRef.current = true;
  }, []);

  const handleCloseChat = useCallback(() => {
    setChatOpen(false);
    chatOpenRef.current = false;
  }, []);

  const handleToggleChatMute = useCallback(() => {
    setChatMuted((prev) => {
      const next = !prev;
      chatMutedRef.current = next;
      if (next) {
        if (chatPreviewTimerRef.current !== null) {
          window.clearTimeout(chatPreviewTimerRef.current);
          chatPreviewTimerRef.current = null;
        }
        setChatPreview(null);
      }
      return next;
    });
  }, []);

  const handleSendChat = useCallback(
    async (rawText: string) => {
      const currentRoom = activeRoomRef.current;
      const currentProfile = profileRef.current;
      if (!currentRoom || !currentProfile) return;

      const clean = rawText.trim();
      if (!clean) return;

      const nowMs = Date.now();
      if (!canSendChatMessage(lastSentChatAtRef.current, nowMs, CHAT_COOLDOWN_MS)) {
        return;
      }

      lastSentChatAtRef.current = nowMs;
      setChatCooldownActive(true);
      if (chatCooldownTimerRef.current !== null) {
        window.clearTimeout(chatCooldownTimerRef.current);
      }
      chatCooldownTimerRef.current = window.setTimeout(() => {
        chatCooldownTimerRef.current = null;
        setChatCooldownActive(false);
      }, CHAT_COOLDOWN_MS);

      const clientId = `msg_${nowMs}_${Math.random().toString(36).slice(2, 9)}`;
      const optimisticMsg: RoomChatMessage = {
        id: clientId,
        roomCode: currentRoom.roomCode,
        senderId: currentProfile.id,
        senderName: currentProfile.displayName,
        text: clean.slice(0, 200),
        createdAt: nowMs,
      };
      setChatMessages((prev) => mergeRoomChatMessages(prev, [optimisticMsg]));

      const targetCode = currentRoom.roomCode;
      const isSimulatedRoom = Boolean(currentRoom.isSimulated);

      if (isSimulatedRoom) {
        if (simChatTimerRef.current !== null) {
          window.clearTimeout(simChatTimerRef.current);
        }
        simChatTimerRef.current = window.setTimeout(() => {
          simChatTimerRef.current = null;
          if (activeRoomRef.current?.roomCode !== targetCode) return;
          const simResult = simulateFriendChatReply(targetCode, lang);
          if (simResult) {
            syncIncomingChatMessages(simResult.messages, targetCode, true);
          }
        }, 1200);
      }

      const res = await sendRoomChat(
        targetCode,
        currentProfile.id,
        currentProfile.displayName,
        clean,
        clientId
      );
      setConnectionMode(res.connectionMode);
      syncRefreshedGuestProfile(res.guestRefreshedProfile);
      if (res.unauthorized) {
        handleUnauthorizedSession({ openLogin: true, setMpErr: true });
        return;
      }
      if (res.ok && res.messages) {
        syncIncomingChatMessages(res.messages, targetCode, false);
      }
    },
    [handleUnauthorizedSession, lang, syncIncomingChatMessages, syncRefreshedGuestProfile]
  );

  const handleToggleAutoPlayVoice = useCallback(() => {
    setAutoPlayVoice((prev) => {
      const next = !prev;
      autoPlayVoiceRef.current = next;
      return next;
    });
  }, []);

  const handleSendVoiceNote = useCallback(
    async (audioDataUrl: string, durationMs: number) => {
      const currentRoom = activeRoomRef.current;
      const currentProfile = profileRef.current;
      if (!currentRoom || !currentProfile) return;

      const nowMs = Date.now();
      if (
        lastSentVoiceAtRef.current !== null &&
        nowMs - lastSentVoiceAtRef.current < VOICE_COOLDOWN_MS
      ) {
        showSessionExpiredToast(t('voice.cooldownToast'));
        return;
      }

      lastSentVoiceAtRef.current = nowMs;
      setVoiceCooldownActive(true);
      if (voiceCooldownTimerRef.current !== null) {
        window.clearTimeout(voiceCooldownTimerRef.current);
      }
      voiceCooldownTimerRef.current = window.setTimeout(() => {
        voiceCooldownTimerRef.current = null;
        setVoiceCooldownActive(false);
      }, VOICE_COOLDOWN_MS);

      const noteId = `voice_${nowMs}_${Math.random().toString(36).slice(2, 9)}`;
      const optimisticNote: RoomVoiceNote = {
        id: noteId,
        roomCode: currentRoom.roomCode,
        senderId: currentProfile.id,
        senderName: currentProfile.displayName,
        audioData: audioDataUrl,
        durationMs,
        createdAt: nowMs,
      };
      setVoiceNotes((prev) => mergeRoomVoiceNotes(prev, [optimisticNote]));

      const targetCode = currentRoom.roomCode;
      const res = await sendRoomVoice(
        targetCode,
        currentProfile.id,
        currentProfile.displayName,
        audioDataUrl,
        durationMs,
        noteId
      );
      setConnectionMode(res.connectionMode);
      syncRefreshedGuestProfile(res.guestRefreshedProfile);
      if (res.unauthorized) {
        handleUnauthorizedSession({ openLogin: true, setMpErr: true });
        return;
      }
      if (res.ok && res.voiceNotes) {
        syncIncomingVoiceNotes(res.voiceNotes, targetCode, false);
      } else if (!res.ok) {
        showSessionExpiredToast(res.error || t('voice.sendFailedToast'));
      }
    },
    [
      handleUnauthorizedSession,
      showSessionExpiredToast,
      syncIncomingVoiceNotes,
      syncRefreshedGuestProfile,
      t,
    ]
  );

  const handleVoiceTooShort = useCallback(() => {
    showSessionExpiredToast(t('voice.tooShortToast'));
  }, [showSessionExpiredToast, t]);

  const handleVoiceMicReady = useCallback(() => {
    showSessionExpiredToast(t('voice.micReadyToast'));
  }, [showSessionExpiredToast, t]);

  const handleVoiceRecorderError = useCallback(
    (reason: VoiceRecorderErrorReason, detail?: string) => {
      if (reason === 'permission_denied') {
        showSessionExpiredToast(t('voice.permissionDeniedToast'));
      } else if (reason === 'too_large') {
        showSessionExpiredToast(t('voice.tooLargeToast'));
      } else if (reason === 'empty') {
        showSessionExpiredToast(t('voice.emptyRecordingToast'));
      } else if (reason === 'unsupported') {
        showSessionExpiredToast(t('voice.unsupportedToast'));
      } else if (detail) {
        showSessionExpiredToast(t('voice.sendFailedWithReason', { reason: detail }));
      } else {
        showSessionExpiredToast(t('voice.sendFailedToast'));
      }
    },
    [showSessionExpiredToast, t]
  );

  const voiceRecorder = useVoiceRecorder({
    disabled: screen !== 'playing' || game.mode !== 'online' || !activeRoom || voiceCooldownActive,
    onRecorded: (audioDataUrl, durationMs) => {
      void handleSendVoiceNote(audioDataUrl, durationMs);
    },
    onTooShort: handleVoiceTooShort,
    onMicReady: handleVoiceMicReady,
    onError: handleVoiceRecorderError,
  });
  cancelVoiceRecorderRef.current = voiceRecorder.cancelHold;

  const handleClickVoicePreviewPlay = useCallback(() => {
    voiceAudioPlayer.unlockAudioForIOS();
    if (!voicePreview) return;
    const matched = voiceNotesRef.current.find((n) => n.id === voicePreview.id);
    if (matched) {
      handleTogglePlayVoice(matched);
    } else {
      handleOpenChat();
    }
  }, [handleOpenChat, handleTogglePlayVoice, voicePreview]);

  const handleBackToLobby = useCallback(() => {
    clearSimReplyTimer();
    resetChatTimersAndState(true);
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
  }, [clearSimReplyTimer, game, refreshOpenRooms, resetChatTimersAndState]);

  const handleBackToMenu = useCallback(() => {
    clearSimReplyTimer();
    resetChatTimersAndState(true);
    game.stopSession();
    activeRoomRef.current = null;
    setActiveRoom(null);
    setMobileHistoryOpen(false);
    setLeaveMatchModalOpen(false);
    setGameOverDismissed(false);
    setPuzzlePromotionOpen(false);
    setScreen('menu');
  }, [clearSimReplyTimer, game, resetChatTimersAndState]);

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
    hasPassPlayTimerModal: passPlayTimerModalOpen,
    hasServerUrlModal: serverUrlModalOpen,
    hasLeaveMatchModal: leaveMatchModalOpen,
    hasExitAppModal: exitAppModalOpen,
    hasChatSheet: screen === 'playing' && game.mode === 'online' && chatOpen,
    hasMobileHistory: mobileHistoryOpen,
    hasPromotionModal: Boolean(game.pendingPromotion) || (screen === 'puzzle' && puzzlePromotionOpen),
    hasReplayScreen: Boolean(replayRecord),
    hasPuzzlePlayView: screen === 'puzzle' && Boolean(activePuzzleId),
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
    hasPassPlayTimerModal: passPlayTimerModalOpen,
    hasServerUrlModal: serverUrlModalOpen,
    hasLeaveMatchModal: leaveMatchModalOpen,
    hasExitAppModal: exitAppModalOpen,
    hasChatSheet: screen === 'playing' && game.mode === 'online' && chatOpen,
    hasMobileHistory: mobileHistoryOpen,
    hasPromotionModal: Boolean(game.pendingPromotion) || (screen === 'puzzle' && puzzlePromotionOpen),
    hasReplayScreen: Boolean(replayRecord),
    hasPuzzlePlayView: screen === 'puzzle' && Boolean(activePuzzleId),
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
      case 'close_pass_play_timer_modal':
        setPassPlayTimerModalOpen(false);
        return;
      case 'close_chat_sheet':
        setChatOpen(false);
        chatOpenRef.current = false;
        return;
      case 'close_promotion_modal':
        if (backStateRef.current.screen === 'puzzle') {
          setPuzzleCancelPromoTick((n) => n + 1);
          setPuzzlePromotionOpen(false);
        } else {
          backActionsRef.current.cancelPromotion();
        }
        return;
      case 'close_mobile_history':
        setMobileHistoryOpen(false);
        return;
      case 'close_replay_screen':
        setReplayRecord(null);
        return;
      case 'puzzle_back_to_list':
        setActivePuzzleId(null);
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

  const replayScreenNode = replayRecord ? (
    <MatchReplayScreen
      record={replayRecord}
      onClose={() => setReplayRecord(null)}
    />
  ) : null;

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
    <AboutMarkOneModal
      onClose={() => setAboutMarkOneOpen(false)}
      onSecretOpenServerSettings={() => setServerUrlModalOpen(true)}
    />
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
          passPlayTimeControlSec={passPlayTimeControlSec}
          onPassPlayTimeControlChange={setPassPlayTimeControlSec}
          onOpenCampaign={handleOpenCampaign}
          onStartPassAndPlay={handleStartPassAndPlay}
          onOpenPuzzles={handleOpenPuzzles}
          puzzleSolvedCount={puzzleProgress.solvedIds.length}
          puzzleTotalCount={CURATED_PUZZLES.length}
          puzzleStreak={puzzleProgress.streak}
          onOpenProfile={handleOpenProfile}
          onOpenMultiplayer={handleOpenMultiplayer}
          onOpenAuth={() => setAuthModalMode('login')}
          onOpenAboutMarkOne={() => setAboutMarkOneOpen(true)}
          iosGuideOpen={iosGuideOpen}
          onIosGuideOpenChange={setIosGuideOpen}
          passPlayTimerModalOpen={passPlayTimerModalOpen}
          onPassPlayTimerModalOpenChange={setPassPlayTimerModalOpen}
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
          onOpenAuth={() => setAuthModalMode('login')}
          onCreateRoom={(pref, timeSec) => void handleCreateRoom(pref, timeSec)}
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
          matchHistory={matchHistory}
          onOpenReplay={(rec) => setReplayRecord(rec)}
          onBack={handleBackToMenu}
          onOpenAuth={(mode) => setAuthModalMode(mode)}
          onOpenAboutMarkOne={() => setAboutMarkOneOpen(true)}
          onUpdateProfile={handleUpdateProfile}
          onLogout={handleLogout}
          onRefreshLeaderboard={() => void refreshLeaderboard()}
        />
        {replayScreenNode}
        {authModalNode}
        {serverUrlModalNode}
        {aboutMarkOneNode}
        {sessionToastNode}
        {splashNode}
      </>
    );
  }

  if (screen === 'puzzle') {
    return (
      <>
        <PuzzlePage
          progress={puzzleProgress}
          activePuzzleId={activePuzzleId}
          onSelectPuzzle={setActivePuzzleId}
          onPuzzleSolved={handlePuzzleSolved}
          onPuzzleWrongMove={handlePuzzleWrongMove}
          onBackToMenu={handleBackToMenu}
          onOpenAboutMarkOne={() => setAboutMarkOneOpen(true)}
          onPromotionModalOpenChange={setPuzzlePromotionOpen}
          cancelPromotionSignal={puzzleCancelPromoTick}
        />
        {replayScreenNode}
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
  const activeDrawOfferBy = isOnlineMode ? activeRoom?.meta?.drawOfferBy ?? null : null;
  const drawOfferPendingByMe = Boolean(
    isOnlineMode && profile?.id && activeDrawOfferBy === profile.id
  );
  const drawOfferFromOpponent = Boolean(
    isOnlineMode &&
      game.outcome === 'ongoing' &&
      activeRoom?.status === 'playing' &&
      activeDrawOfferBy &&
      activeDrawOfferBy !== profile?.id
  );
  const rematchState: 'idle' | 'requested_by_me' | 'requested_by_opponent' = !isOnlineMode
    ? 'idle'
    : activeRoom?.meta?.rematchRequestedBy
      ? activeRoom.meta.rematchRequestedBy === profile?.id
        ? 'requested_by_me'
        : 'requested_by_opponent'
      : 'idle';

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
      const stripElo = isMe ? (profile?.elo ?? 800) : (opponent?.elo ?? 800);
      const avatarId = isMe ? profile?.avatarId : opponent?.avatarId;
      const clockMs = onlineClockMs
        ? isWhite
          ? onlineClockMs.whiteMs
          : onlineClockMs.blackMs
        : null;
      const emoteBubble =
        activeEmoteBubble && activeEmoteBubble.color === side
          ? { id: activeEmoteBubble.id, content: activeEmoteBubble.content }
          : null;

      return (
        <PlayerStrip
          color={side}
          label={label}
          subtitle={subtitle}
          elo={stripElo}
          playerAvatarId={avatarId}
          capturedPieces={
            isWhite ? game.capturedSummary.byWhite : game.capturedSummary.byBlack
          }
          advantage={isWhite ? whiteAdvantage : blackAdvantage}
          isActive={game.phase === 'playing' && game.turn === side}
          isInCheck={game.outcome === 'ongoing' && game.inCheck && game.turn === side}
          isWinner={game.outcome !== 'ongoing' && game.winner === side}
          activeStatusText={isMe ? t('arena.yourTurn') : t('arena.waitingShort')}
          clockMs={clockMs}
          showEmoteButton={isMe && game.phase === 'playing'}
          emoteCooldownActive={emoteCooldownActive}
          emoteBubble={emoteBubble}
          onSendEmote={(content) => void handleSendEmote(content)}
          showChatButton={isMe}
          chatUnreadCount={isMe ? chatUnreadCount : 0}
          onOpenChat={isMe ? handleOpenChat : undefined}
          chatPreview={!isMe && !chatOpen ? chatPreview : null}
          onClickChatPreview={!isMe ? handleOpenChat : undefined}
          showVoiceButton={isMe}
          isRecordingVoice={isMe && voiceRecorder.isRecording}
          voiceCooldownActive={voiceCooldownActive}
          onVoicePointerDown={isMe ? voiceRecorder.startHold : undefined}
          onVoicePointerUp={isMe ? voiceRecorder.stopAndSend : undefined}
          onVoicePointerCancel={isMe ? voiceRecorder.cancelHold : undefined}
          voicePreview={!isMe && !chatOpen ? voicePreview : null}
          onClickVoicePreviewPlay={!isMe ? handleClickVoicePreviewPlay : undefined}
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
    const stripElo = isAiSide
      ? game.activeStage!.ratingEstimate
      : game.mode === 'ai' && profile
        ? profile.elo
        : undefined;
    const localClockForSide =
      game.mode === 'pass-and-play' && localClockMs
        ? isWhite
          ? localClockMs.whiteMs
          : localClockMs.blackMs
        : null;

    return (
      <PlayerStrip
        color={side}
        label={label}
        subtitle={subtitle}
        elo={stripElo}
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
        clockMs={localClockForSide}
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
            className={`w-full max-w-[min(95vw,calc(100dvh-270px),640px)] flex flex-col gap-2 sm:gap-2.5 shrink-0 ${
              drawOfferFromOpponent
                ? 'lg:max-w-[min(calc(100dvh-320px),590px)]'
                : 'lg:max-w-[min(calc(100dvh-265px),640px)]'
            }`}
          >
            {isOnlineMode &&
              activeRoom &&
              isIOSDevice &&
              !isVoiceAudioUnlocked &&
              autoPlayVoice &&
              !chatMuted && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => voiceAudioPlayer.unlockAudioForIOS()}
                    data-testid="ios-voice-unlock-pill"
                    aria-label={t('voice.iosUnlockAria')}
                    className="inline-flex items-center gap-1.5 rounded-full backdrop-blur-md bg-white/[0.08] hover:bg-white/[0.15] border border-amber-300/35 px-3 py-1 text-[11px] font-medium text-amber-200 shadow-sm transition-all active:scale-[0.97] cursor-pointer"
                  >
                    <span>{t('voice.iosUnlockPill')}</span>
                  </button>
                </div>
              )}

            {renderPlayerStrip(topColor)}

            {/* Floating iOS Frosted Glass Draw Offer Banner */}
            {drawOfferFromOpponent && (
              <div
                role="alertdialog"
                aria-label={t('draw.bannerTitle')}
                data-testid="draw-offer-banner"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl backdrop-blur-xl bg-amber-400/18 border border-amber-300/50 px-3.5 py-2.5 shadow-[0_14px_34px_-12px_rgba(245,185,66,0.45)] animate-modal-pop"
              >
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-100">
                  <Handshake className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>{t('draw.bannerTitle')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={drawActionLoading}
                    data-testid="draw-accept-btn"
                    onClick={() => void handleRespondDraw('accept')}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-all active:scale-[0.96] disabled:opacity-50 cursor-pointer"
                  >
                    {t('draw.acceptBtn')}
                  </button>
                  <button
                    type="button"
                    disabled={drawActionLoading}
                    data-testid="draw-decline-btn"
                    onClick={() => void handleRespondDraw('decline')}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-white/15 hover:bg-white/22 border border-white/20 text-white transition-all active:scale-[0.96] disabled:opacity-50 cursor-pointer"
                  >
                    {t('draw.declineBtn')}
                  </button>
                </div>
              </div>
            )}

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
            onReset={handleResetGame}
            onResign={game.resignGame}
            onOfferDraw={isOnlineMode ? () => void handleOfferDraw() : undefined}
            drawOfferPendingByMe={drawOfferPendingByMe}
            onToggleSound={game.toggleSound}
          />

          {/* Mobile Frosted Glass Pill Control Bar */}
          <div
            aria-label={t('arena.controlsAria')}
            className={`w-full max-w-[min(95vw,calc(100dvh-270px),640px)] lg:hidden grid gap-1.5 pt-1 ${
              isOnlineMode
                ? game.outcome === 'ongoing'
                  ? 'grid-cols-4'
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

            {isOnlineMode && game.outcome === 'ongoing' && (
              <button
                type="button"
                onClick={() => void handleOfferDraw()}
                disabled={drawOfferPendingByMe || drawActionLoading}
                aria-label={t('draw.offerAria')}
                data-testid="offer-draw-btn-mobile"
                className="flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-2xl backdrop-blur-md bg-amber-400/16 text-amber-200 border border-amber-300/35 transition-all duration-200 active:scale-[0.98] disabled:opacity-55 cursor-pointer"
              >
                <Handshake className="w-4 h-4" />
                <span className="text-[10px] font-semibold whitespace-nowrap">
                  {drawOfferPendingByMe ? t('draw.waitingShort') : t('draw.offerBtn')}
                </span>
              </button>
            )}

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
                onClick={handleResetGame}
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
          playerElo={game.mode !== 'pass-and-play' ? profile?.elo : undefined}
          rematchState={rematchState}
          rematchLoading={rematchActionLoading}
          chatUnreadCount={isOnlineMode ? chatUnreadCount : 0}
          onOpenChat={isOnlineMode ? handleOpenChat : undefined}
          onRequestRematch={isOnlineMode ? () => void handleRequestRematch() : undefined}
          onReviewMatch={handleOpenReviewFromGameOver}
          onPlayAgain={isOnlineMode ? handleBackToLobby : handleResetGame}
          onNextStage={handleNextStage}
          onBackToMenu={handleBackToMenu}
          onBackToLobby={isOnlineMode ? handleBackToLobby : undefined}
          onUndo={game.undoMove}
        />
      )}

      {/* In-Game Live Chat Sheet (Multiplayer Online: active match & post-match) */}
      {isOnlineMode && activeRoom && (
        <LiveChatSheet
          open={chatOpen}
          opponentName={
            getOpponentInfoInRoom(activeRoom, profile?.id)?.name ?? t('common.opponent')
          }
          currentUserId={profile?.id ?? ''}
          messages={chatMessages}
          voiceNotes={voiceNotes}
          muted={chatMuted}
          autoPlayVoice={autoPlayVoice}
          cooldownActive={chatCooldownActive}
          playingVoiceId={playingVoiceId}
          playingProgress={playingProgress}
          isRecordingVoice={voiceRecorder.isRecording}
          voiceCooldownActive={voiceCooldownActive}
          onToggleMute={handleToggleChatMute}
          onToggleAutoPlayVoice={handleToggleAutoPlayVoice}
          onClose={handleCloseChat}
          onSendMessage={(text) => void handleSendChat(text)}
          onTogglePlayVoice={handleTogglePlayVoice}
          onVoicePointerDown={voiceRecorder.startHold}
          onVoicePointerUp={voiceRecorder.stopAndSend}
          onVoicePointerCancel={voiceRecorder.cancelHold}
        />
      )}

      {isOnlineMode && activeRoom && (
        <VoiceRecordingOverlay
          visible={voiceRecorder.isRecording}
          elapsedMs={voiceRecorder.elapsedMs}
          onCancel={voiceRecorder.cancelHold}
        />
      )}

      {replayScreenNode}
      {authModalNode}
      {serverUrlModalNode}
      {leaveMatchModalNode}
      {sessionToastNode}
    </div>
  );
}
