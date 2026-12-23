import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Move, type Square } from 'chess.js';
import {
  buildBoardCells,
  buildMovePairs,
  classifyCaptureTier,
  computeCapturedSummary,
  evaluateMatchOutcome,
  findKingSquare,
  getCaptureDurationMs,
  getCapturedSquare,
  getCastlingRookMove,
  getLegalTargets,
  getShakeIntensityForTier,
  requiresPromotion,
  squareToGrid,
} from '../game/chessRules';
import { aiWorkerClient } from '../game/aiWorkerClient';
import { audioEngine } from '../game/audioEngine';
import type {
  ActiveSlideAnimation,
  CampaignStageConfig,
  ColorPreference,
  GameEndSnapshot,
  GameMode,
  GamePhase,
  ImpactTier,
  LastMoveInfo,
  LegalTarget,
  MatchOutcome,
  PendingPromotion,
  PieceColor,
  PromotionPiece,
} from '../types/chess';

const SOUND_STORAGE_KEY = 'kastil_chess_sound_enabled';

export interface ImpactTriggerPayload {
  id: number;
  kind: 'capture' | 'check' | 'checkmate';
  col: number;
  row: number;
  tier?: ImpactTier;
  directionAngle?: number;
  shakeIntensity?: number;
}

export interface CampaignMatchOutcomeMeta {
  stageCleared: boolean;
  newlyUnlockedStageId: number | null;
  starsEarned: 0 | 1 | 2 | 3;
  eloDelta?: number;
  newElo?: number;
}

export interface OnlineMoveEmitPayload {
  from: string;
  to: string;
  promotion?: PromotionPiece;
  captured?: string;
  san: string;
  fen: string;
  pgn: string;
  turn: PieceColor;
  outcome: MatchOutcome;
  winner: PieceColor | null;
}

export interface StartMatchOptions {
  mode: GameMode;
  stage?: CampaignStageConfig | null;
  colorPreference?: ColorPreference;
  onlineColor?: PieceColor;
  initialFen?: string;
  initialPgn?: string;
}

interface UseChessGameOptions {
  onCampaignMatchEnd?: (params: {
    stageId: number;
    result: 'win' | 'draw' | 'loss';
    totalPlies: number;
    materialDiffForPlayer: number;
  }) => CampaignMatchOutcomeMeta;
  onOnlineMove?: (payload: OnlineMoveEmitPayload) => void;
  onOnlineMatchEnd?: (params: {
    result: 'win' | 'draw' | 'loss';
    outcome: MatchOutcome;
    winner: PieceColor | null;
  }) => { eloDelta?: number; newElo?: number; roomCode?: string };
}

function resolveColorPreference(pref: ColorPreference = 'w'): PieceColor {
  if (pref === 'random') {
    return Math.random() < 0.5 ? 'w' : 'b';
  }
  return pref;
}

export function useChessGame(options: UseChessGameOptions = {}) {
  const chessRef = useRef<Chess>(new Chess());
  const animSeqRef = useRef(0);
  const impactSeqRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const aiTurnTokenRef = useRef(0);
  const onCampaignEndRef = useRef(options.onCampaignMatchEnd);
  onCampaignEndRef.current = options.onCampaignMatchEnd;
  const onOnlineMoveRef = useRef(options.onOnlineMove);
  onOnlineMoveRef.current = options.onOnlineMove;
  const onOnlineEndRef = useRef(options.onOnlineMatchEnd);
  onOnlineEndRef.current = options.onOnlineMatchEnd;

  const [fen, setFen] = useState(() => chessRef.current.fen());
  const [mode, setMode] = useState<GameMode>('pass-and-play');
  const [activeStage, setActiveStage] = useState<CampaignStageConfig | null>(null);
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [phase, setPhase] = useState<GamePhase>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return 'playing';
      }
    }
    return 'playing';
  });

  const [flipped, setFlipped] = useState(false);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalTargets, setLegalTargets] = useState<LegalTarget[]>([]);
  const [lastMove, setLastMove] = useState<LastMoveInfo | null>(null);
  const [historySan, setHistorySan] = useState<string[]>([]);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [activeSlide, setActiveSlide] = useState<ActiveSlideAnimation | null>(null);
  const [impactFlashSquare, setImpactFlashSquare] = useState<string | null>(null);
  const [impactEvent, setImpactEvent] = useState<ImpactTriggerPayload | null>(null);
  const [gameEndSnapshot, setGameEndSnapshot] = useState<GameEndSnapshot | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [resignedOutcome, setResignedOutcome] = useState<{
    outcome: 'resign' | 'timeout' | 'draw-agreement';
    winner: PieceColor | null;
  } | null>(null);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem(SOUND_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  // Live refs so AI callbacks read fresh values without stale closures
  const flippedRef = useRef(flipped);
  flippedRef.current = flipped;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const activeStageRef = useRef(activeStage);
  activeStageRef.current = activeStage;
  const playerColorRef = useRef(playerColor);
  playerColorRef.current = playerColor;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const cancelAi = useCallback(() => {
    aiTurnTokenRef.current += 1;
    aiWorkerClient.cancelAll();
    setAiThinking(false);
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  useEffect(() => {
    audioEngine.setEnabled(soundEnabled);
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, String(soundEnabled));
    } catch {
      // Ignore storage errors inside restricted WebViews
    }
  }, [soundEnabled]);

  useEffect(() => {
    return () => {
      clearTimers();
      cancelAi();
    };
  }, [cancelAi, clearTimers]);

  const chess = chessRef.current;

  const turn: PieceColor = chess.turn();
  const inCheck = chess.inCheck();
  const checkKingSquare = useMemo(() => {
    if (!inCheck) return null;
    return findKingSquare(chess, turn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, inCheck, turn]);

  const boardCells = useMemo(() => {
    return buildBoardCells(chess, flipped);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, flipped]);

  const capturedSummary = useMemo(() => {
    return computeCapturedSummary(chess);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen]);

  const movePairs = useMemo(() => buildMovePairs(historySan), [historySan]);

  const evaluatedOutcome = useMemo(() => {
    if (resignedOutcome) return resignedOutcome;
    return evaluateMatchOutcome(chess);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, resignedOutcome]);

  const outcome: MatchOutcome = evaluatedOutcome.outcome;
  const winner: PieceColor | null = evaluatedOutcome.winner;
  const totalCaptures = capturedSummary.byWhite.length + capturedSummary.byBlack.length;

  const syncFromHistory = useCallback(() => {
    const c = chessRef.current;
    const hist = c.history({ verbose: true }) as Move[];
    setHistorySan(hist.map((m) => m.san));
    if (hist.length > 0) {
      const prev = hist[hist.length - 1];
      setLastMove({
        from: prev.from,
        to: prev.to,
        san: prev.san,
        piece: prev.piece,
        color: prev.color,
        captured: prev.captured,
        isEnPassant: prev.flags.includes('e'),
        isCastle: prev.flags.includes('k') || prev.flags.includes('q'),
        promotion: prev.promotion as PromotionPiece | undefined,
      });
    } else {
      setLastMove(null);
    }
    setFen(c.fen());
  }, []);

  const finalizeMatchSnapshot = useCallback(
    (endOutcome: MatchOutcome, endWinner: PieceColor | null) => {
      const c = chessRef.current;
      const summary = computeCapturedSummary(c);
      const curMode = modeRef.current;
      const curStage = activeStageRef.current;
      const curPlayerColor = playerColorRef.current;

      let campaignMeta: CampaignMatchOutcomeMeta | undefined;
      let onlineMeta: { eloDelta?: number; newElo?: number; roomCode?: string } | undefined;

      if (curMode === 'ai' && curStage && onCampaignEndRef.current) {
        const result: 'win' | 'draw' | 'loss' =
          endWinner === null
            ? 'draw'
            : endWinner === curPlayerColor
              ? 'win'
              : 'loss';
        const materialForPlayer =
          curPlayerColor === 'w' ? summary.materialDiff : -summary.materialDiff;

        campaignMeta = onCampaignEndRef.current({
          stageId: curStage.id,
          result,
          totalPlies: c.history().length,
          materialDiffForPlayer: materialForPlayer,
        });
      } else if (curMode === 'online' && onOnlineEndRef.current) {
        const result: 'win' | 'draw' | 'loss' =
          endWinner === null
            ? 'draw'
            : endWinner === curPlayerColor
              ? 'win'
              : 'loss';
        onlineMeta = onOnlineEndRef.current({
          result,
          outcome: endOutcome,
          winner: endWinner,
        });
      }

      setGameEndSnapshot({
        outcome: endOutcome,
        winner: endWinner,
        totalPlies: c.history().length,
        totalCaptures: summary.byWhite.length + summary.byBlack.length,
        materialDiff: summary.materialDiff,
        mode: curMode,
        playerColor: curMode === 'ai' || curMode === 'online' ? curPlayerColor : undefined,
        stageId: curStage?.id,
        stageName: curStage?.name,
        stageCleared: campaignMeta?.stageCleared,
        newlyUnlockedStageId: campaignMeta?.newlyUnlockedStageId,
        starsEarned: campaignMeta?.starsEarned,
        eloDelta: campaignMeta?.eloDelta ?? onlineMeta?.eloDelta,
        newElo: campaignMeta?.newElo ?? onlineMeta?.newElo,
        roomCode: onlineMeta?.roomCode,
      });
      setPhase('gameover');
    },
    []
  );

  const executeMove = useCallback(
    (from: string, to: string, promotion?: PromotionPiece, isRemote = false) => {
      const c = chessRef.current;
      let move: Move | null = null;
      try {
        move = c.move({
          from: from as Square,
          to: to as Square,
          promotion,
        });
      } catch {
        move = null;
      }

      if (!move) return false;

      audioEngine.unlock();
      clearTimers();
      setSelectedSquare(null);
      setLegalTargets([]);
      setPendingPromotion(null);

      const isCastle = move.flags.includes('k') || move.flags.includes('q');
      const isCapture = Boolean(move.captured);
      const capturedSq = getCapturedSquare(move);
      const tier = move.captured ? classifyCaptureTier(move.captured) : undefined;
      const durationMs = isCapture && tier ? getCaptureDurationMs(tier) : 185;
      const animId = ++animSeqRef.current;

      const rookMove = getCastlingRookMove(move);
      const slideAnim: ActiveSlideAnimation = {
        id: animId,
        from: move.from,
        to: move.to,
        piece: {
          type: move.promotion ? (move.promotion as Move['piece']) : move.piece,
          color: move.color,
        },
        isCapture,
        tier,
        durationMs,
        secondary: rookMove
          ? {
              from: rookMove.from,
              to: rookMove.to,
              piece: { type: 'r', color: rookMove.color },
            }
          : undefined,
        victim:
          isCapture && move.captured
            ? {
                square: capturedSq,
                piece: {
                  type: move.captured,
                  color: move.color === 'w' ? 'b' : 'w',
                },
              }
            : undefined,
      };

      setActiveSlide(slideAnim);
      syncFromHistory();

      schedule(() => {
        setActiveSlide((prev) => (prev && prev.id === animId ? null : prev));
      }, durationMs + (isCapture ? 120 : 40));

      const nextOutcome = evaluateMatchOutcome(c);
      const nextInCheck = c.inCheck();

      if (modeRef.current === 'online' && !isRemote && onOnlineMoveRef.current) {
        onOnlineMoveRef.current({
          from: move.from,
          to: move.to,
          promotion: move.promotion as PromotionPiece | undefined,
          captured: move.captured,
          san: move.san,
          fen: c.fen(),
          pgn: c.pgn(),
          turn: c.turn(),
          outcome: nextOutcome.outcome,
          winner: nextOutcome.winner,
        });
      }

      if (isCapture && tier) {
        const srcGrid = squareToGrid(move.from, flippedRef.current);
        const dstGrid = squareToGrid(move.to, flippedRef.current);
        const angle = Math.atan2(dstGrid.row - srcGrid.row, dstGrid.col - srcGrid.col);
        const shakeIntensity = getShakeIntensityForTier(tier);

        const impactDelay = Math.max(45, Math.round(durationMs * 0.68));
        schedule(() => {
          audioEngine.playCapture(tier);
          setImpactFlashSquare(move!.to);
          setImpactEvent({
            id: ++impactSeqRef.current,
            kind: 'capture',
            col: dstGrid.col,
            row: dstGrid.row,
            tier,
            directionAngle: angle,
            shakeIntensity,
          });
          schedule(() => {
            setImpactFlashSquare((prev) => (prev === move!.to ? null : prev));
          }, 260);
        }, impactDelay);
      } else if (isCastle) {
        audioEngine.playCastle();
      } else {
        audioEngine.playMove();
      }

      const statusDelay = isCapture ? durationMs + 70 : 120;
      if (nextOutcome.outcome === 'checkmate') {
        const defeatedKingSq = findKingSquare(c, c.turn());
        schedule(() => {
          audioEngine.playCheckmate();
          if (defeatedKingSq) {
            const g = squareToGrid(defeatedKingSq, flippedRef.current);
            setImpactEvent({
              id: ++impactSeqRef.current,
              kind: 'checkmate',
              col: g.col,
              row: g.row,
              tier: 'critical',
              shakeIntensity: 11,
            });
          }
          schedule(() => {
            finalizeMatchSnapshot(nextOutcome.outcome, nextOutcome.winner);
          }, 520);
        }, statusDelay);
      } else if (nextOutcome.outcome !== 'ongoing') {
        schedule(() => {
          audioEngine.playStalemate();
          finalizeMatchSnapshot(nextOutcome.outcome, null);
        }, statusDelay + 120);
      } else if (nextInCheck) {
        const checkedKingSq = findKingSquare(c, c.turn());
        schedule(() => {
          audioEngine.playCheck();
          if (checkedKingSq) {
            const g = squareToGrid(checkedKingSq, flippedRef.current);
            setImpactEvent({
              id: ++impactSeqRef.current,
              kind: 'check',
              col: g.col,
              row: g.row,
            });
          }
        }, statusDelay);
      }

      return true;
    },
    [clearTimers, finalizeMatchSnapshot, schedule, syncFromHistory]
  );

  // Trigger AI calculation inside inline Blob Web Worker when it's AI's turn
  useEffect(() => {
    if (
      mode !== 'ai' ||
      !activeStage ||
      phase !== 'playing' ||
      resignedOutcome !== null ||
      pendingPromotion !== null
    ) {
      return;
    }

    const c = chessRef.current;
    if (c.isGameOver()) return;

    const aiColor: PieceColor = playerColor === 'w' ? 'b' : 'w';
    if (c.turn() !== aiColor) {
      setAiThinking(false);
      return;
    }

    const token = ++aiTurnTokenRef.current;
    const requestedFen = c.fen();
    const { thinkMinMs, thinkMaxMs } = activeStage.ai;
    const minDelay = thinkMinMs + Math.random() * Math.max(0, thinkMaxMs - thinkMinMs);
    const startTs = performance.now();

    setAiThinking(true);

    void aiWorkerClient.requestBestMove(requestedFen, activeStage.ai).then((res) => {
      if (aiTurnTokenRef.current !== token) return;
      if (phaseRef.current !== 'playing' || chessRef.current.fen() !== requestedFen) {
        setAiThinking(false);
        return;
      }

      const elapsed = performance.now() - startTs;
      const waitMs = Math.max(0, minDelay - elapsed);

      schedule(() => {
        if (aiTurnTokenRef.current !== token || phaseRef.current !== 'playing') {
          setAiThinking(false);
          return;
        }
        setAiThinking(false);

        if (res) {
          const moved = executeMove(res.from, res.to, res.promotion);
          if (moved) return;
        }

        // Ultra-safe fallback: pick first legal move from chess.js if worker failed
        const legal = chessRef.current.moves({ verbose: true }) as Move[];
        if (legal.length > 0) {
          const pick = legal[Math.floor(Math.random() * legal.length)];
          executeMove(pick.from, pick.to, pick.promotion as PromotionPiece | undefined);
        }
      }, waitMs);
    });
  }, [activeStage, executeMove, fen, mode, pendingPromotion, phase, playerColor, resignedOutcome, schedule]);

  const isPlayerTurnAllowed =
    phase === 'playing' &&
    !pendingPromotion &&
    !aiThinking &&
    (mode === 'pass-and-play' || turn === playerColor);

  const handleSquareClick = useCallback(
    (square: string) => {
      if (!isPlayerTurnAllowed) return;
      audioEngine.unlock();

      const c = chessRef.current;
      const cellPiece = c.get(square as Square);

      if (selectedSquare === square) {
        setSelectedSquare(null);
        setLegalTargets([]);
        return;
      }

      if (selectedSquare) {
        const matchingTarget = legalTargets.find((t) => t.to === square);
        if (matchingTarget) {
          if (requiresPromotion(c, selectedSquare, square)) {
            setPendingPromotion({
              from: selectedSquare,
              to: square,
              color: c.turn(),
            });
            return;
          }
          executeMove(selectedSquare, square);
          return;
        }
      }

      if (cellPiece && cellPiece.color === c.turn()) {
        setSelectedSquare(square);
        setLegalTargets(getLegalTargets(c, square));
        audioEngine.playSelect();
      } else {
        setSelectedSquare(null);
        setLegalTargets([]);
      }
    },
    [executeMove, isPlayerTurnAllowed, legalTargets, selectedSquare]
  );

  const confirmPromotion = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromotion) return;
      executeMove(pendingPromotion.from, pendingPromotion.to, piece);
    },
    [executeMove, pendingPromotion]
  );

  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null);
  }, []);

  const undoMove = useCallback(() => {
    if (modeRef.current === 'online') return;
    const c = chessRef.current;
    if (c.history().length === 0) return;

    audioEngine.unlock();
    clearTimers();
    cancelAi();
    setActiveSlide(null);
    setImpactFlashSquare(null);
    setPendingPromotion(null);
    setSelectedSquare(null);
    setLegalTargets([]);
    setResignedOutcome(null);
    setGameEndSnapshot(null);

    if (modeRef.current === 'ai') {
      const curTurn = c.turn();
      // If it's player's turn (AI already moved), undo both AI reply & player move
      if (curTurn === playerColorRef.current && c.history().length >= 2) {
        c.undo();
        c.undo();
      } else {
        // AI was thinking or player made the latest move — undo just player's move
        c.undo();
      }
    } else {
      c.undo();
    }

    syncFromHistory();
    audioEngine.playUndo();

    if (phaseRef.current === 'gameover') {
      setPhase('playing');
    }
  }, [cancelAi, clearTimers, syncFromHistory]);

  const startMatch = useCallback(
    (opts: StartMatchOptions) => {
      audioEngine.unlock();
      clearTimers();
      cancelAi();

      const nextMode = opts.mode;
      const nextStage = nextMode === 'ai' ? opts.stage ?? null : null;
      const nextPlayerColor: PieceColor =
        nextMode === 'online'
          ? opts.onlineColor ?? 'w'
          : nextMode === 'ai'
            ? resolveColorPreference(opts.colorPreference ?? 'w')
            : 'w';

      let loadedHistory = false;
      if (opts.initialPgn && opts.initialPgn.trim().length > 0) {
        try {
          chessRef.current.loadPgn(opts.initialPgn);
          loadedHistory = true;
        } catch {
          loadedHistory = false;
        }
      }
      if (!loadedHistory) {
        if (opts.initialFen) {
          try {
            chessRef.current.load(opts.initialFen);
          } catch {
            chessRef.current.reset();
          }
        } else {
          chessRef.current.reset();
        }
      }
      setMode(nextMode);
      setActiveStage(nextStage);
      setPlayerColor(nextPlayerColor);
      setFlipped((nextMode === 'ai' || nextMode === 'online') && nextPlayerColor === 'b');
      setActiveSlide(null);
      setImpactFlashSquare(null);
      setPendingPromotion(null);
      setSelectedSquare(null);
      setLegalTargets([]);
      setResignedOutcome(null);
      setGameEndSnapshot(null);
      setImpactEvent(null);
      if (loadedHistory) {
        syncFromHistory();
      } else {
        setLastMove(null);
        setHistorySan([]);
        setFen(chessRef.current.fen());
      }
      setPhase('playing');
    },
    [cancelAi, clearTimers]
  );

  const applyRemoteMove = useCallback(
    (move: { from: string; to: string; promotion?: PromotionPiece }) => {
      return executeMove(move.from, move.to, move.promotion, true);
    },
    [executeMove]
  );

  const syncPositionFromRoom = useCallback(
    (nextFen: string, nextPgn?: string) => {
      const c = chessRef.current;
      let loadedHistory = false;
      if (nextPgn && nextPgn.trim().length > 0) {
        try {
          c.loadPgn(nextPgn);
          loadedHistory = true;
        } catch {
          loadedHistory = false;
        }
      }
      if (!loadedHistory) {
        try {
          c.load(nextFen);
        } catch {
          return false;
        }
      }
      setSelectedSquare(null);
      setLegalTargets([]);
      setPendingPromotion(null);
      if (loadedHistory) {
        syncFromHistory();
      } else {
        setLastMove(null);
        setHistorySan([]);
        setFen(c.fen());
      }
      return true;
    },
    [syncFromHistory]
  );

  const applyRemoteGameEnd = useCallback(
    (endOutcome: MatchOutcome, endWinner: PieceColor | null) => {
      if (phaseRef.current === 'gameover') return;
      clearTimers();
      cancelAi();
      if (
        endOutcome === 'resign' ||
        endOutcome === 'timeout' ||
        endOutcome === 'draw-agreement'
      ) {
        setResignedOutcome({ outcome: endOutcome, winner: endWinner });
      }
      audioEngine.playStalemate();
      finalizeMatchSnapshot(endOutcome, endWinner);
    },
    [cancelAi, clearTimers, finalizeMatchSnapshot]
  );

  const resetGame = useCallback(() => {
    startMatch({
      mode: modeRef.current,
      stage: activeStageRef.current,
      colorPreference: modeRef.current === 'ai' ? playerColorRef.current : 'w',
    });
  }, [startMatch]);

  const resignGame = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    audioEngine.unlock();
    clearTimers();
    cancelAi();
    const loser =
      modeRef.current === 'ai' || modeRef.current === 'online'
        ? playerColorRef.current
        : chessRef.current.turn();
    const winningColor: PieceColor = loser === 'w' ? 'b' : 'w';
    setResignedOutcome({ outcome: 'resign', winner: winningColor });
    audioEngine.playStalemate();
    finalizeMatchSnapshot('resign', winningColor);
  }, [cancelAi, clearTimers, finalizeMatchSnapshot]);

  const stopSession = useCallback(() => {
    clearTimers();
    cancelAi();
    setSelectedSquare(null);
    setLegalTargets([]);
    setPendingPromotion(null);
  }, [cancelAi, clearTimers]);

  const flipBoard = useCallback(() => {
    audioEngine.unlock();
    setFlipped((prev) => !prev);
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        audioEngine.setEnabled(true);
        audioEngine.playSelect();
      }
      return next;
    });
  }, []);

  return {
    mode,
    activeStage,
    playerColor,
    aiThinking,
    phase,
    fen,
    turn,
    flipped,
    boardCells,
    selectedSquare,
    legalTargets,
    lastMove,
    inCheck,
    checkKingSquare,
    outcome,
    winner,
    capturedSummary,
    movePairs,
    historySan,
    pgn: chess.pgn(),
    totalPlies: historySan.length,
    totalCaptures,
    canUndo:
      mode !== 'online' &&
      historySan.length > 0 &&
      (mode !== 'ai' || !aiThinking || historySan.length >= 1),
    isPlayerTurnAllowed,
    pendingPromotion,
    activeSlide,
    impactFlashSquare,
    impactEvent,
    gameEndSnapshot,
    soundEnabled,
    startMatch,
    applyRemoteMove,
    syncPositionFromRoom,
    applyRemoteGameEnd,
    handleSquareClick,
    confirmPromotion,
    cancelPromotion,
    undoMove,
    resetGame,
    resignGame,
    stopSession,
    flipBoard,
    toggleSound,
  };
}
