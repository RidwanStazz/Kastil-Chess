import { Chess, type Square } from 'chess.js';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  Flame,
  Lightbulb,
  List,
  Palette,
  RotateCcw,
  Trophy,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CURATED_PUZZLES,
  getNextPuzzle,
  getPuzzleById,
  type ChessPuzzle,
} from '../data/puzzles';
import { audioEngine } from '../game/audioEngine';
import {
  buildBoardCells,
  classifyCaptureTier,
  findKingSquare,
  getCaptureDurationMs,
  getCapturedSquare,
  getLegalTargets,
  getShakeIntensityForTier,
  squareToGrid,
} from '../game/chessRules';
import { useCustomization } from '../game/CustomizationContext';
import {
  evaluatePuzzleMove,
  parseUciMove,
  type PuzzleProgressState,
} from '../game/puzzleLogic';
import type { ImpactTriggerPayload } from '../hooks/useChessGame';
import { useLanguage } from '../i18n/LanguageContext';
import type {
  ActiveSlideAnimation,
  LastMoveInfo,
  PromotionPiece,
} from '../types/chess';
import { ChessBoard } from './ChessBoard';
import { MarkOneSignatureBadge } from './MarkOneBrand';

interface PuzzlePageProps {
  progress: PuzzleProgressState;
  activePuzzleId: string | null;
  onSelectPuzzle: (puzzleId: string | null) => void;
  onPuzzleSolved: (puzzleId: string) => void;
  onPuzzleWrongMove: () => void;
  onBackToMenu: () => void;
  onOpenAboutMarkOne?: () => void;
}

export function PuzzlePage({
  progress,
  activePuzzleId,
  onSelectPuzzle,
  onPuzzleSolved,
  onPuzzleWrongMove,
  onBackToMenu,
  onOpenAboutMarkOne,
}: PuzzlePageProps) {
  const { lang, t } = useLanguage();
  const { openSheet: openCustomization } = useCustomization();

  const activePuzzle: ChessPuzzle | null = useMemo(
    () => (activePuzzleId ? getPuzzleById(activePuzzleId) ?? null : null),
    [activePuzzleId]
  );

  const [fen, setFen] = useState<string>(CURATED_PUZZLES[0].fen);
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<LastMoveInfo | null>(null);
  const [status, setStatus] = useState<'playing' | 'waiting_reply' | 'wrong' | 'solved'>('playing');
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [wrongShakeKey, setWrongShakeKey] = useState(0);
  const [activeSlide, setActiveSlide] = useState<ActiveSlideAnimation | null>(null);
  const [impactFlashSquare, setImpactFlashSquare] = useState<string | null>(null);
  const [impactEvent, setImpactEvent] = useState<ImpactTriggerPayload | null>(null);

  const slideSeqRef = useRef(0);
  const impactSeqRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const slideClearTimerRef = useRef<number | null>(null);
  const flashClearTimerRef = useRef<number | null>(null);

  const clearPendingTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (slideClearTimerRef.current !== null) {
      window.clearTimeout(slideClearTimerRef.current);
      slideClearTimerRef.current = null;
    }
    if (flashClearTimerRef.current !== null) {
      window.clearTimeout(flashClearTimerRef.current);
      flashClearTimerRef.current = null;
    }
  }, []);

  const resetToPuzzle = useCallback(
    (puzzle: ChessPuzzle) => {
      clearPendingTimers();
      setFen(puzzle.fen);
      setStepIndex(0);
      setSelectedSquare(null);
      setLastMove(null);
      setStatus('playing');
      setHintLevel(0);
      setActiveSlide(null);
      setImpactFlashSquare(null);
      setImpactEvent(null);
    },
    [clearPendingTimers]
  );

  useEffect(() => {
    if (activePuzzle) {
      resetToPuzzle(activePuzzle);
    } else {
      clearPendingTimers();
    }
    return () => clearPendingTimers();
  }, [activePuzzle, clearPendingTimers, resetToPuzzle]);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const flipped = activePuzzle ? activePuzzle.sideToMove === 'b' : false;
  const boardCells = useMemo(() => buildBoardCells(chess, flipped), [chess, flipped]);
  const legalTargets = useMemo(
    () => (selectedSquare ? getLegalTargets(chess, selectedSquare) : []),
    [chess, selectedSquare]
  );
  const inCheck = chess.isCheck();
  const checkKingSquare = inCheck ? findKingSquare(chess, chess.turn()) : null;

  const hintSquares = useMemo(() => {
    if (!activePuzzle || hintLevel === 0 || status === 'solved') return null;
    const expectedUci = activePuzzle.solution[stepIndex];
    const parsed = expectedUci ? parseUciMove(expectedUci) : null;
    if (!parsed) return null;
    return hintLevel >= 2 ? { from: parsed.from, to: parsed.to } : { from: parsed.from };
  }, [activePuzzle, hintLevel, status, stepIndex]);

  const triggerMoveFeedback = useCallback(
    (
      move: ReturnType<Chess['move']>,
      isCheckmate: boolean,
      isCheck: boolean
    ) => {
      const isCapture = Boolean(move.captured);
      const tier = isCapture && move.captured ? classifyCaptureTier(move.captured) : undefined;
      const durationMs = isCapture && tier ? getCaptureDurationMs(tier) : 165;
      const slideId = ++slideSeqRef.current;

      setActiveSlide({
        id: slideId,
        from: move.from,
        to: move.to,
        piece: { type: move.piece, color: move.color },
        isCapture,
        tier,
        durationMs,
        victim:
          isCapture && move.captured
            ? {
                square: getCapturedSquare(move),
                piece: {
                  type: move.captured,
                  color: move.color === 'w' ? 'b' : 'w',
                },
              }
            : undefined,
      });

      if (slideClearTimerRef.current !== null) {
        window.clearTimeout(slideClearTimerRef.current);
      }
      slideClearTimerRef.current = window.setTimeout(() => {
        setActiveSlide((curr) => (curr?.id === slideId ? null : curr));
      }, durationMs + 30);

      if (isCapture && tier) {
        const dst = squareToGrid(move.to, flipped);
        const src = squareToGrid(move.from, flipped);
        const angle = Math.atan2(dst.row - src.row, dst.col - src.col);
        setImpactFlashSquare(move.to);
        if (flashClearTimerRef.current !== null) {
          window.clearTimeout(flashClearTimerRef.current);
        }
        flashClearTimerRef.current = window.setTimeout(() => {
          setImpactFlashSquare(null);
        }, 210);
        setImpactEvent({
          id: ++impactSeqRef.current,
          kind: 'capture',
          col: dst.col,
          row: dst.row,
          tier,
          directionAngle: angle,
          shakeIntensity: getShakeIntensityForTier(tier),
        });
        audioEngine.playCapture(tier);
      } else {
        audioEngine.playMove();
      }

      if (isCheckmate) {
        const victimColor = move.color === 'w' ? 'b' : 'w';
        const kingSq = findKingSquare(new Chess(move.after), victimColor);
        if (kingSq) {
          const kg = squareToGrid(kingSq, flipped);
          setImpactEvent({
            id: ++impactSeqRef.current,
            kind: 'checkmate',
            col: kg.col,
            row: kg.row,
            shakeIntensity: 10,
          });
        }
        audioEngine.playCheckmate();
      } else if (isCheck) {
        const victimColor = move.color === 'w' ? 'b' : 'w';
        const kingSq = findKingSquare(new Chess(move.after), victimColor);
        if (kingSq) {
          const kg = squareToGrid(kingSq, flipped);
          setImpactEvent({
            id: ++impactSeqRef.current,
            kind: 'check',
            col: kg.col,
            row: kg.row,
            shakeIntensity: 4,
          });
        }
        audioEngine.playCheck();
      }
    },
    [flipped]
  );

  const attemptMove = useCallback(
    (from: string, to: string) => {
      if (!activePuzzle || status !== 'playing') return;

      const evalRes = evaluatePuzzleMove(fen, activePuzzle, stepIndex, from, to, 'q');
      if (!evalRes.legal || !evalRes.move) {
        setSelectedSquare(null);
        return;
      }

      setSelectedSquare(null);

      if (!evalRes.correct) {
        // Show brief wrong move animation + revert after 400ms
        const prevFen = fen;
        const prevLast = lastMove;
        setFen(evalRes.move.after);
        setLastMove({
          from: evalRes.move.from,
          to: evalRes.move.to,
          san: evalRes.move.san,
          piece: evalRes.move.piece,
          color: evalRes.move.color,
          captured: evalRes.move.captured,
          isEnPassant: evalRes.move.flags.includes('e'),
          isCastle: evalRes.move.flags.includes('k') || evalRes.move.flags.includes('q'),
          promotion: evalRes.move.promotion as PromotionPiece | undefined,
        });
        setStatus('wrong');
        setWrongShakeKey((k) => k + 1);
        onPuzzleWrongMove();
        audioEngine.playClockTick();

        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          setFen(prevFen);
          setLastMove(prevLast);
          setStatus('playing');
          timerRef.current = null;
        }, 420);
        return;
      }

      // Correct move!
      const applied = evalRes.move;
      const nextChess = new Chess(applied.after);
      setHintLevel(0);
      setFen(applied.after);
      setLastMove({
        from: applied.from,
        to: applied.to,
        san: applied.san,
        piece: applied.piece,
        color: applied.color,
        captured: applied.captured,
        isEnPassant: applied.flags.includes('e'),
        isCastle: applied.flags.includes('k') || applied.flags.includes('q'),
        promotion: applied.promotion as PromotionPiece | undefined,
      });
      triggerMoveFeedback(applied, nextChess.isCheckmate(), nextChess.isCheck());

      if (evalRes.solved) {
        setStatus('solved');
        onPuzzleSolved(activePuzzle.id);
        return;
      }

      // Mate in 2: play opponent reply after 450ms
      if (evalRes.replyUci) {
        const parsedReply = parseUciMove(evalRes.replyUci);
        setStatus('waiting_reply');
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          if (!parsedReply) {
            setStatus('playing');
            return;
          }
          const replyBoard = new Chess(applied.after);
          const replyMove = replyBoard.move({
            from: parsedReply.from,
            to: parsedReply.to,
            promotion: parsedReply.promotion,
          });
          if (replyMove) {
            setFen(replyMove.after);
            setLastMove({
              from: replyMove.from,
              to: replyMove.to,
              san: replyMove.san,
              piece: replyMove.piece,
              color: replyMove.color,
              captured: replyMove.captured,
              isEnPassant: replyMove.flags.includes('e'),
              isCastle: replyMove.flags.includes('k') || replyMove.flags.includes('q'),
              promotion: replyMove.promotion as PromotionPiece | undefined,
            });
            triggerMoveFeedback(replyMove, replyBoard.isCheckmate(), replyBoard.isCheck());
          }
          setStepIndex((prev) => prev + 2);
          setStatus('playing');
          timerRef.current = null;
        }, 450);
      }
    },
    [activePuzzle, fen, lastMove, onPuzzleSolved, onPuzzleWrongMove, status, stepIndex, triggerMoveFeedback]
  );

  const handleSquareClick = useCallback(
    (square: string) => {
      if (!activePuzzle || status !== 'playing') return;
      const piece = chess.get(square as Square);

      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      if (selectedSquare) {
        const targets = getLegalTargets(chess, selectedSquare);
        if (targets.some((tgt) => tgt.to === square)) {
          attemptMove(selectedSquare, square);
          return;
        }
      }

      if (piece && piece.color === chess.turn()) {
        setSelectedSquare(square);
      } else {
        setSelectedSquare(null);
      }
    },
    [activePuzzle, attemptMove, chess, selectedSquare, status]
  );

  const handleHintClick = useCallback(() => {
    if (!activePuzzle || status === 'solved' || status === 'waiting_reply') return;
    setHintLevel((prev) => (prev === 0 ? 1 : 2));
  }, [activePuzzle, status]);

  const solvedCount = progress.solvedIds.length;
  const totalCount = CURATED_PUZZLES.length;

  // ========== Puzzle List View ==========
  if (!activePuzzle) {
    return (
      <div
        className="relative min-h-[100dvh] w-full flex flex-col overflow-x-hidden"
        data-testid="puzzle-list-page"
      >
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[320px] rounded-full bg-amber-400/12 blur-[120px]" />
          <div className="absolute bottom-0 right-[-60px] w-[360px] h-[280px] rounded-full bg-sky-500/10 blur-[110px]" />
        </div>

        <header className="sticky top-0 z-30 safe-area-top pb-3 px-3 sm:px-6 backdrop-blur-xl bg-white/[0.06] border-b border-white/10">
          <div className="max-w-3xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <div className="flex items-center justify-start">
              <button
                type="button"
                onClick={onBackToMenu}
                aria-label={t('common.backToMenuAria')}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium text-white transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 -ml-1 shrink-0" />
                <span className="hidden sm:inline">{t('common.menuMain')}</span>
                <span className="sm:hidden">{t('common.menuShort')}</span>
              </button>
            </div>

            <h1 className="font-display font-bold text-sm sm:text-base tracking-tight text-white whitespace-nowrap text-center">
              {t('puzzle.title')}
            </h1>

            <div className="flex items-center justify-end gap-1.5">
              <span
                data-testid="puzzle-streak-pill"
                className="inline-flex items-center gap-1 rounded-full bg-amber-400/18 border border-amber-300/35 px-2.5 py-1 text-[11px] font-bold text-amber-200 tabular-nums whitespace-nowrap"
              >
                <span>{t('puzzle.streakLabel', { count: progress.streak })}</span>
              </span>
              <button
                type="button"
                onClick={openCustomization}
                aria-label={t('custom.openAria')}
                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/[0.1] hover:bg-white/[0.16] border border-white/15 text-amber-300 transition-all active:scale-[0.95] shrink-0 cursor-pointer"
              >
                <Palette className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="relative z-10 flex-1 w-full px-3.5 sm:px-6 py-5 sm:py-7 safe-area-bottom">
          <div className="max-w-3xl mx-auto space-y-5">
            {/* Progress Summary Hero */}
            <section className="rounded-3xl backdrop-blur-md bg-white/[0.07] border border-white/12 p-5 shadow-lg ios-glass-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400/30 to-orange-500/12 border border-amber-300/40 text-amber-300 shrink-0 shadow-inner">
                  <Zap className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-lg text-white tracking-tight">
                    {t('puzzle.listTitle')}
                  </h2>
                  <p className="text-xs text-slate-300/80 mt-0.5 max-w-md">
                    {t('puzzle.listSubtitle')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/16 border border-emerald-400/35 px-3 py-1 text-xs font-bold text-emerald-200 tabular-nums whitespace-nowrap">
                  <Trophy className="w-3.5 h-3.5" />
                  {solvedCount}/{totalCount}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/12 px-3 py-1 text-xs font-medium text-slate-200 tabular-nums whitespace-nowrap">
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  {t('puzzle.bestStreakLabel', { count: progress.bestStreak })}
                </span>
              </div>
            </section>

            {/* 10 Curated Puzzle Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CURATED_PUZZLES.map((p) => {
                const isSolved = progress.solvedIds.includes(p.id);
                const title = lang === 'id' ? p.titleId : p.titleEn;
                const sideColorLabel = t(p.sideToMove === 'w' ? 'common.white' : 'common.black');

                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`puzzle-card-${p.id}`}
                    onClick={() => onSelectPuzzle(p.id)}
                    className={`group flex items-center justify-between gap-3 p-4 rounded-3xl backdrop-blur-md border text-left transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                      isSolved
                        ? 'bg-emerald-500/10 hover:bg-emerald-500/15 border-emerald-400/35'
                        : 'bg-white/[0.06] hover:bg-white/[0.11] border-white/12 hover:border-amber-300/45'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex items-center justify-center w-10 h-10 rounded-2xl border font-mono text-sm font-bold tabular-nums shrink-0 ${
                          isSolved
                            ? 'bg-emerald-500/22 border-emerald-400/45 text-emerald-200'
                            : 'bg-white/[0.08] border-white/12 text-amber-300'
                        }`}
                      >
                        {isSolved ? <CheckCircle2 className="w-5 h-5" /> : `#${p.order}`}
                      </span>

                      <div className="min-w-0">
                        <p className="font-display font-bold text-sm text-white truncate">
                          {title}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="inline-flex items-center rounded-full bg-amber-400/15 border border-amber-300/30 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            {p.mateIn === 1 ? t('puzzle.typeMate1') : t('puzzle.typeMate2')}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] border border-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-200">
                            <span
                              aria-hidden="true"
                              className={`w-2 h-2 rounded-full border ${
                                p.sideToMove === 'w'
                                  ? 'bg-white border-slate-300'
                                  : 'bg-slate-900 border-slate-400'
                              }`}
                            />
                            {t('puzzle.playSideLabel', { color: sideColorLabel })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isSolved ? (
                      <span className="rounded-full bg-emerald-500/20 border border-emerald-400/35 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200 shrink-0">
                        {t('puzzle.solvedBadge')}
                      </span>
                    ) : (
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-300 group-hover:translate-x-0.5 transition-all shrink-0" />
                    )}
                  </button>
                );
              })}
            </section>

            <div className="pt-2 pb-4 flex justify-center">
              <MarkOneSignatureBadge onClick={onOpenAboutMarkOne} />
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ========== Puzzle Play View ==========
  const nextPuzzle = getNextPuzzle(activePuzzle.id);
  const puzzleTitle = lang === 'id' ? activePuzzle.titleId : activePuzzle.titleEn;
  const sideLabel = t(activePuzzle.sideToMove === 'w' ? 'common.white' : 'common.black');
  const currentPlayerStep = Math.floor(stepIndex / 2) + 1;

  const promptText =
    status === 'waiting_reply'
      ? t('puzzle.opponentReplying')
      : stepIndex > 0
        ? t('puzzle.promptFollowUp')
        : activePuzzle.mateIn === 1
          ? t('puzzle.promptMate1', { color: sideLabel })
          : t('puzzle.promptMate2', { color: sideLabel });

  return (
    <div
      className="relative min-h-[100dvh] w-full flex flex-col overflow-x-hidden"
      data-testid="puzzle-play-page"
    >
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[300px] rounded-full bg-amber-400/12 blur-[120px]" />
        <div className="absolute bottom-0 right-[-60px] w-[360px] h-[260px] rounded-full bg-sky-500/10 blur-[110px]" />
      </div>

      <header className="sticky top-0 z-30 safe-area-top pb-2.5 px-3 sm:px-6 backdrop-blur-xl bg-white/[0.06] border-b border-white/10">
        <div className="max-w-4xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex items-center justify-start">
            <button
              type="button"
              data-testid="puzzle-back-to-list-btn"
              onClick={() => onSelectPuzzle(null)}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium text-white transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 -ml-1 shrink-0" />
              <span className="hidden sm:inline">{t('puzzle.backToList')}</span>
              <span className="sm:hidden">{t('puzzle.listBtn')}</span>
            </button>
          </div>

          <div className="text-center min-w-0">
            <p className="font-display font-bold text-xs sm:text-sm text-white truncate max-w-[180px] sm:max-w-[260px]">
              #{activePuzzle.order} • {puzzleTitle}
            </p>
          </div>

          <div className="flex items-center justify-end gap-1.5">
            <span
              data-testid="puzzle-play-streak"
              className="inline-flex items-center gap-1 rounded-full bg-amber-400/18 border border-amber-300/35 px-2.5 py-1 text-[11px] font-bold text-amber-200 tabular-nums whitespace-nowrap"
            >
              {t('puzzle.streakLabel', { count: progress.streak })}
            </span>
            <button
              type="button"
              onClick={openCustomization}
              aria-label={t('custom.openAria')}
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/[0.1] hover:bg-white/[0.16] border border-white/15 text-amber-300 transition-all active:scale-[0.95] shrink-0 cursor-pointer"
            >
              <Palette className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-3 sm:px-6 py-4 sm:py-5 safe-area-bottom">
        <div className="w-full max-w-[min(95vw,calc(100dvh-250px),560px)] flex flex-col gap-3">
          {/* Instruction / Feedback Status Banner */}
          {status === 'solved' ? (
            <div
              role="status"
              data-testid="puzzle-solved-banner"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl backdrop-blur-xl bg-emerald-500/18 border border-emerald-400/50 px-4 py-3 shadow-[0_14px_32px_-12px_rgba(16,185,129,0.45)] animate-modal-pop"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-white">
                    {t('puzzle.solvedTitle')}
                  </p>
                  <p className="text-[11px] text-emerald-100/90">
                    {solvedCount >= totalCount
                      ? t('puzzle.allSolvedSub')
                      : t('puzzle.solvedSub', { streak: progress.streak })}
                  </p>
                </div>
              </div>
              {nextPuzzle ? (
                <button
                  type="button"
                  data-testid="puzzle-next-btn"
                  onClick={() => onSelectPuzzle(nextPuzzle.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 px-4 py-2 text-xs font-bold shadow-md hover:from-amber-200 hover:to-amber-300 transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>{t('puzzle.nextBtn')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectPuzzle(null)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white/15 hover:bg-white/22 border border-white/20 text-white px-4 py-2 text-xs font-bold transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <List className="w-3.5 h-3.5" />
                  <span>{t('puzzle.listBtn')}</span>
                </button>
              )}
            </div>
          ) : status === 'wrong' ? (
            <div
              role="alert"
              data-testid="puzzle-wrong-banner"
              className="flex items-center justify-center gap-2 rounded-2xl backdrop-blur-xl bg-rose-500/22 border border-rose-400/55 px-4 py-2.5 text-sm font-bold text-rose-100 shadow-lg"
            >
              <span>{t('puzzle.wrongMove')}</span>
            </div>
          ) : (
            <div
              data-testid="puzzle-prompt-banner"
              className="flex items-center justify-between gap-2 rounded-2xl backdrop-blur-md bg-white/[0.08] border border-white/12 px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className={`w-3 h-3 rounded-full border shrink-0 ${
                    activePuzzle.sideToMove === 'w'
                      ? 'bg-white border-slate-300'
                      : 'bg-slate-950 border-slate-400'
                  }`}
                />
                <p className="text-xs sm:text-sm font-semibold text-white truncate">
                  {promptText}
                </p>
              </div>
              <span className="rounded-full bg-amber-400/16 border border-amber-300/30 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-200 whitespace-nowrap shrink-0 tabular-nums">
                {t('puzzle.stepLabel', {
                  current: currentPlayerStep,
                  total: activePuzzle.mateIn,
                })}
              </span>
            </div>
          )}

          {/* Interactive Board */}
          <div key={wrongShakeKey} className={status === 'wrong' ? 'animate-wrong-shake' : ''}>
            <ChessBoard
              cells={boardCells}
              flipped={flipped}
              selectedSquare={selectedSquare}
              legalTargets={legalTargets}
              lastMove={lastMove}
              checkKingSquare={checkKingSquare}
              activeSlide={activeSlide}
              impactFlashSquare={impactFlashSquare}
              impactEvent={impactEvent}
              hintSquares={hintSquares}
              interactive={status === 'playing'}
              onSquareClick={handleSquareClick}
            />
          </div>

          {/* Action Controls Bar */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="puzzle-hint-btn"
              disabled={status === 'solved' || status === 'waiting_reply'}
              onClick={handleHintClick}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full border text-xs font-bold transition-all active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                hintLevel > 0
                  ? 'bg-amber-400/24 border-amber-300/60 text-amber-200'
                  : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/14 text-amber-200'
              }`}
            >
              <Lightbulb className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {hintLevel === 1
                  ? t('puzzle.hintActiveFrom')
                  : hintLevel >= 2
                    ? t('puzzle.hintActiveTo')
                    : t('puzzle.hintBtn')}
              </span>
            </button>

            <button
              type="button"
              data-testid="puzzle-reset-btn"
              onClick={() => resetToPuzzle(activePuzzle)}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/14 text-xs font-semibold text-white transition-all active:scale-[0.97] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>{t('puzzle.resetBtn')}</span>
            </button>

            <button
              type="button"
              data-testid="puzzle-list-btn"
              onClick={() => onSelectPuzzle(null)}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/14 text-xs font-semibold text-slate-200 transition-all active:scale-[0.97] cursor-pointer"
            >
              <List className="w-4 h-4 shrink-0" />
              <span>{t('puzzle.listBtn')}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
