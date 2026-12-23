import { Chess, type Move } from 'chess.js';
import type { ChessPuzzle } from '../data/puzzles';

export const PUZZLE_PROGRESS_STORAGE_KEY = 'kastil_chess_puzzles';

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

/**
 * Validates a candidate player move against the current puzzle step.
 * Accepts exact UCI solution match OR any legal move delivering immediate
 * checkmate on the final player step.
 */
export function evaluatePuzzleMove(
  currentFen: string,
  puzzle: ChessPuzzle,
  stepIndex: number,
  from: string,
  to: string,
  promotion?: 'q' | 'r' | 'b' | 'n'
): PuzzleMoveEvaluation {
  const expectedUci = puzzle.solution[stepIndex];
  if (!expectedUci) {
    return {
      legal: false,
      correct: false,
      solved: true,
      replyUci: null,
      move: null,
      isCheckmate: false,
    };
  }

  const probe = new Chess(currentFen);
  let move: Move | null = null;
  try {
    move = probe.move({ from, to, promotion });
  } catch {
    return {
      legal: false,
      correct: false,
      solved: false,
      replyUci: null,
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
      move: null,
      isCheckmate: false,
    };
  }

  const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`;
  const isCheckmate = probe.isCheckmate();
  const isLastStep = stepIndex >= puzzle.solution.length - 1;
  const matchesSolution = playedUci === expectedUci;
  const correct = matchesSolution || (isLastStep && isCheckmate);

  if (!correct) {
    return {
      legal: true,
      correct: false,
      solved: false,
      replyUci: null,
      move,
      isCheckmate,
    };
  }

  const solved = isLastStep || isCheckmate;
  const replyUci = !solved ? puzzle.solution[stepIndex + 1] ?? null : null;

  return {
    legal: true,
    correct: true,
    solved,
    replyUci,
    move,
    isCheckmate,
  };
}
