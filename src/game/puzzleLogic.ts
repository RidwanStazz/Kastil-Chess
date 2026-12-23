import { Chess, type Move } from 'chess.js';
import {
  findForcedMateLine,
  type ChessPuzzle,
  type PuzzleDifficulty,
} from '../data/puzzles';

export const PUZZLE_PROGRESS_STORAGE_KEY = 'kastil_chess_puzzles';

export type PuzzleDifficultyFilter = 'all' | PuzzleDifficulty;

export interface PuzzleProgressState {
  solvedIds: string[];
  streak: number;
  bestStreak: number;
}

export interface ParsedUciMove {
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

export interface PuzzleMoveEvaluation {
  legal: boolean;
  correct: boolean;
  solved: boolean;
  replyUci: string | null;
  updatedSolution: readonly string[] | null;
  move: Move | null;
  isCheckmate: boolean;
}

export function createDefaultPuzzleProgress(): PuzzleProgressState {
  return {
    solvedIds: [],
    streak: 0,
    bestStreak: 0,
  };
}

export function normalizePuzzleProgress(raw: unknown): PuzzleProgressState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultPuzzleProgress();
  }
  const r = raw as Record<string, unknown>;
  const solvedIds = Array.isArray(r.solvedIds)
    ? Array.from(
        new Set(
          r.solvedIds.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        )
      )
    : [];
  const streak =
    typeof r.streak === 'number' && Number.isFinite(r.streak)
      ? Math.max(0, Math.floor(r.streak))
      : 0;
  const bestStreak = Math.max(
    streak,
    typeof r.bestStreak === 'number' && Number.isFinite(r.bestStreak)
      ? Math.max(0, Math.floor(r.bestStreak))
      : 0
  );
  return { solvedIds, streak, bestStreak };
}

export function loadPuzzleProgress(): PuzzleProgressState {
  if (typeof window === 'undefined') return createDefaultPuzzleProgress();
  try {
    const raw = window.localStorage.getItem(PUZZLE_PROGRESS_STORAGE_KEY);
    if (!raw) return createDefaultPuzzleProgress();
    return normalizePuzzleProgress(JSON.parse(raw));
  } catch {
    return createDefaultPuzzleProgress();
  }
}

export function savePuzzleProgress(state: PuzzleProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PUZZLE_PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function markPuzzleSolved(
  state: PuzzleProgressState,
  puzzleId: string
): PuzzleProgressState {
  const solvedIds = state.solvedIds.includes(puzzleId)
    ? state.solvedIds
    : [...state.solvedIds, puzzleId];
  const streak = state.streak + 1;
  const bestStreak = Math.max(state.bestStreak, streak);
  return { solvedIds, streak, bestStreak };
}

export function resetPuzzleStreak(state: PuzzleProgressState): PuzzleProgressState {
  if (state.streak === 0) return state;
  return {
    ...state,
    streak: 0,
  };
}

export function parseUciMove(uci: string): ParsedUciMove | null {
  if (!uci || uci.length < 4) return null;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promoChar = uci[4];
  const promotion =
    promoChar === 'q' || promoChar === 'r' || promoChar === 'b' || promoChar === 'n'
      ? promoChar
      : undefined;
  return { from, to, promotion };
}

export function filterPuzzlesByDifficulty(
  puzzles: readonly ChessPuzzle[],
  filter: PuzzleDifficultyFilter
): readonly ChessPuzzle[] {
  if (filter === 'all') return puzzles;
  return puzzles.filter((p) => p.difficulty === filter);
}

/**
 * Validates a candidate player move against the active puzzle solution.
 * 1. Accepts any legal move delivering immediate checkmate (especially on final step).
 * 2. Accepts exact UCI solution match.
 * 3. On non-final steps (Mate in 2 / Mate in 3), also accepts any alternate forced-mate
 *    continuation and selects the opponent's strongest legal defense.
 */
export function evaluatePuzzleMove(
  currentFen: string,
  puzzle: ChessPuzzle,
  stepIndex: number,
  from: string,
  to: string,
  promotion?: 'q' | 'r' | 'b' | 'n',
  activeSolutionOverride?: readonly string[]
): PuzzleMoveEvaluation {
  const activeSolution = activeSolutionOverride ?? puzzle.solution;
  const expectedUci = activeSolution[stepIndex];
  if (!expectedUci) {
    return {
      legal: false,
      correct: false,
      solved: true,
      replyUci: null,
      updatedSolution: null,
      move: null,
      isCheckmate: false,
    };
  }

  let probe: Chess;
  try {
    probe = new Chess(currentFen);
  } catch {
    return {
      legal: false,
      correct: false,
      solved: false,
      replyUci: null,
      updatedSolution: null,
      move: null,
      isCheckmate: false,
    };
  }

  let move: Move | null = null;
  try {
    move = probe.move({ from, to, promotion });
  } catch {
    return {
      legal: false,
      correct: false,
      solved: false,
      replyUci: null,
      updatedSolution: null,
      move: null,
      isCheckmate: false,
    };
  }

  if (!move) {
    return {
      legal: false,
      correct: false,
      solved: false,
      replyUci: null,
      updatedSolution: null,
      move: null,
      isCheckmate: false,
    };
  }

  const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`;
  const isCheckmate = probe.isCheckmate();
  const isLastStep = stepIndex >= activeSolution.length - 1;

  // Immediate checkmate is always accepted as correct and solved
  if (isCheckmate) {
    return {
      legal: true,
      correct: true,
      solved: true,
      replyUci: null,
      updatedSolution: activeSolution,
      move,
      isCheckmate: true,
    };
  }

  if (playedUci === expectedUci) {
    const solved = isLastStep;
    const replyUci = !solved ? activeSolution[stepIndex + 1] ?? null : null;
    return {
      legal: true,
      correct: true,
      solved,
      replyUci,
      updatedSolution: activeSolution,
      move,
      isCheckmate: false,
    };
  }

  // On non-final steps, check if player found an alternate valid forced mate line
  if (!isLastStep) {
    const remainingPlayerMoves = Math.floor((activeSolution.length - 1 - stepIndex) / 2);
    if (remainingPlayerMoves >= 1 && (probe.inCheck() || remainingPlayerMoves === 1)) {
      const replies = probe.moves();
      if (replies.length > 0) {
        let allRepliesLose = true;
        let bestReplyUci: string | null = null;
        let bestTail: string[] | null = null;

        for (const r of replies) {
          const rep = probe.move(r);
          const repUci = `${rep.from}${rep.to}${rep.promotion ?? ''}`;
          const tail = findForcedMateLine(probe, remainingPlayerMoves, true);
          probe.undo();
          if (!tail) {
            allRepliesLose = false;
            break;
          }
          if (!bestTail || tail.length >= bestTail.length) {
            bestReplyUci = repUci;
            bestTail = tail;
          }
        }

        if (allRepliesLose && bestReplyUci && bestTail) {
          const updatedSolution = [
            ...activeSolution.slice(0, stepIndex),
            playedUci,
            bestReplyUci,
            ...bestTail,
          ];
          return {
            legal: true,
            correct: true,
            solved: false,
            replyUci: bestReplyUci,
            updatedSolution,
            move,
            isCheckmate: false,
          };
        }
      }
    }
  }

  return {
    legal: true,
    correct: false,
    solved: false,
    replyUci: null,
    updatedSolution: null,
    move,
    isCheckmate: false,
  };
}
