import { Chess, type Move, type Square } from 'chess.js';
import type {
  BoardCell,
  CapturedSummary,
  ImpactTier,
  LegalTarget,
  MatchOutcome,
  MovePair,
  PieceColor,
  PieceType,
} from '../types/chess';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = [8, 7, 6, 5, 4, 3, 2, 1] as const;

export const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const PIECE_SORT_ORDER: Record<PieceType, number> = {
  q: 0,
  r: 1,
  b: 2,
  n: 3,
  p: 4,
  k: 5,
};

export const PIECE_NAMES_ID: Record<PieceType, string> = {
  p: 'Pion',
  n: 'Kuda',
  b: 'Gajah',
  r: 'Benteng',
  q: 'Menteri',
  k: 'Raja',
};

export const COLOR_NAMES_ID: Record<PieceColor, string> = {
  w: 'Putih',
  b: 'Hitam',
};

const STARTING_COUNTS: Record<PieceType, number> = {
  p: 8,
  n: 2,
  b: 2,
  r: 2,
  q: 1,
  k: 1,
};

export function classifyCaptureTier(capturedPiece: PieceType): ImpactTier {
  switch (capturedPiece) {
    case 'q':
      return 'critical';
    case 'r':
      return 'heavy';
    case 'b':
    case 'n':
      return 'medium';
    case 'p':
    default:
      return 'light';
  }
}

export function getShakeIntensityForTier(tier: ImpactTier): number {
  switch (tier) {
    case 'critical':
      return 12;
    case 'heavy':
      return 8.5;
    case 'medium':
      return 5.5;
    case 'light':
    default:
      return 3;
  }
}

export function getCaptureDurationMs(tier: ImpactTier): number {
  switch (tier) {
    case 'critical':
      return 155;
    case 'heavy':
      return 145;
    case 'medium':
      return 135;
    case 'light':
    default:
      return 125;
  }
}

/**
 * Returns grid coordinates (0..7, 0..7) for a square, accounting for board flip.
 * row 0 is top edge of rendered board, col 0 is left edge.
 */
export function squareToGrid(square: string, flipped: boolean): { row: number; col: number } {
  const fileIndex = square.charCodeAt(0) - 97; // 'a' => 0 .. 'h' => 7
  const rankNum = Number(square[1]); // 1..8
  if (!flipped) {
    return { row: 8 - rankNum, col: fileIndex };
  }
  return { row: rankNum - 1, col: 7 - fileIndex };
}

export function gridToSquare(row: number, col: number, flipped: boolean): string {
  const fileIndex = flipped ? 7 - col : col;
  const rankNum = flipped ? row + 1 : 8 - row;
  return `${FILES[fileIndex]}${rankNum}`;
}

export function isLightSquare(square: string): boolean {
  const fileIndex = square.charCodeAt(0) - 97;
  const rankNum = Number(square[1]);
  return (fileIndex + rankNum) % 2 === 1;
}

export function buildBoardCells(chess: Chess, flipped: boolean): BoardCell[] {
  const board = chess.board();
  const cells: BoardCell[] = [];

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const square = gridToSquare(row, col, flipped);
      const fileIndex = square.charCodeAt(0) - 97;
      const rankNum = Number(square[1]);
      const rawPiece = board[8 - rankNum][fileIndex];

      cells.push({
        square,
        file: FILES[fileIndex],
        rank: rankNum,
        piece: rawPiece ? { type: rawPiece.type, color: rawPiece.color } : null,
        isLight: isLightSquare(square),
      });
    }
  }
  return cells;
}

/**
 * Computes legal target squares from a given square, deduplicating promotion
 * variants into a single target flagged with isPromotion: true.
 */
export function getLegalTargets(chess: Chess, fromSquare: string): LegalTarget[] {
  const moves = chess.moves({ square: fromSquare as Square, verbose: true }) as Move[];
  const byDest = new Map<string, LegalTarget>();

  for (const m of moves) {
    const isEnPassant = m.flags.includes('e');
    const isCastle = m.flags.includes('k') || m.flags.includes('q');
    const isCapture = Boolean(m.captured) || isEnPassant;
    const isPromotion = Boolean(m.promotion);

    if (!byDest.has(m.to)) {
      byDest.set(m.to, {
        to: m.to,
        isCapture,
        isEnPassant,
        isCastle,
        isPromotion,
      });
    }
  }

  return Array.from(byDest.values());
}

/**
 * Checks whether moving from -> to requires a pawn promotion choice.
 */
export function requiresPromotion(chess: Chess, from: string, to: string): boolean {
  const moves = chess.moves({ square: from as Square, verbose: true }) as Move[];
  return moves.some((m) => m.to === to && Boolean(m.promotion));
}

/**
 * Finds the square of the king for the given color, or null if missing.
 */
export function findKingSquare(chess: Chess, color: PieceColor): string | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece && piece.type === 'k' && piece.color === color) {
        return piece.square;
      }
    }
  }
  return null;
}

/**
 * Calculates captured pieces directly from current board state + promotion awareness.
 * Using move history handles promoted pieces accurately.
 */
export function computeCapturedSummary(chess: Chess): CapturedSummary {
  const history = chess.history({ verbose: true }) as Move[];
  const byWhite: PieceType[] = [];
  const byBlack: PieceType[] = [];

  if (history.length > 0) {
    for (const move of history) {
      if (move.captured) {
        if (move.color === 'w') {
          byWhite.push(move.captured);
        } else {
          byBlack.push(move.captured);
        }
      }
    }
  } else {
    // Fallback for custom loaded FEN without history
    const counts: Record<PieceColor, Record<PieceType, number>> = {
      w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
      b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    };
    const board = chess.board();
    for (const row of board) {
      for (const cell of row) {
        if (cell) {
          counts[cell.color][cell.type]++;
        }
      }
    }
    (['q', 'r', 'b', 'n', 'p'] as PieceType[]).forEach((pt) => {
      const missingBlack = Math.max(0, STARTING_COUNTS[pt] - counts.b[pt]);
      const missingWhite = Math.max(0, STARTING_COUNTS[pt] - counts.w[pt]);
      for (let i = 0; i < missingBlack; i++) byWhite.push(pt);
      for (let i = 0; i < missingWhite; i++) byBlack.push(pt);
    });
  }

  byWhite.sort((a, b) => PIECE_SORT_ORDER[a] - PIECE_SORT_ORDER[b]);
  byBlack.sort((a, b) => PIECE_SORT_ORDER[a] - PIECE_SORT_ORDER[b]);

  // Compute real live material on the board (accounts for pawn promotions!)
  let whiteMaterial = 0;
  let blackMaterial = 0;
  const board = chess.board();
  for (const row of board) {
    for (const cell of row) {
      if (cell) {
        const val = PIECE_VALUES[cell.type];
        if (cell.color === 'w') whiteMaterial += val;
        else blackMaterial += val;
      }
    }
  }

  return {
    byWhite,
    byBlack,
    materialDiff: whiteMaterial - blackMaterial,
    whiteMaterial,
    blackMaterial,
  };
}

export function evaluateMatchOutcome(chess: Chess): {
  outcome: MatchOutcome;
  winner: PieceColor | null;
} {
  if (chess.isCheckmate()) {
    const winner: PieceColor = chess.turn() === 'w' ? 'b' : 'w';
    return { outcome: 'checkmate', winner };
  }
  if (chess.isStalemate()) {
    return { outcome: 'stalemate', winner: null };
  }
  if (chess.isInsufficientMaterial()) {
    return { outcome: 'draw-insufficient', winner: null };
  }
  if (chess.isThreefoldRepetition()) {
    return { outcome: 'draw-repetition', winner: null };
  }
  if (chess.isDraw()) {
    return { outcome: 'draw-50move', winner: null };
  }
  return { outcome: 'ongoing', winner: null };
}

export function getOutcomeLabelId(outcome: MatchOutcome, winner: PieceColor | null): string {
  switch (outcome) {
    case 'checkmate':
      return winner === 'w' ? 'Putih Menang — Skakmat' : 'Hitam Menang — Skakmat';
    case 'stalemate':
      return 'Seri — Stalemate';
    case 'draw-insufficient':
      return 'Seri — Materi Tidak Cukup';
    case 'draw-repetition':
      return 'Seri — Pengulangan Posisi 3×';
    case 'draw-50move':
      return 'Seri — Aturan 50 Langkah';
    case 'draw-agreement':
      return 'Seri — Kesepakatan';
    case 'resign':
      return winner === 'w' ? 'Hitam Menyerah' : 'Putih Menyerah';
    case 'ongoing':
    default:
      return 'Berlangsung';
  }
}

export function buildMovePairs(historySan: string[]): MovePair[] {
  const pairs: MovePair[] = [];
  for (let i = 0; i < historySan.length; i += 2) {
    pairs.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: historySan[i],
      black: historySan[i + 1],
    });
  }
  return pairs;
}

/**
 * Computes castling rook secondary slide squares if move is castling.
 */
export function getCastlingRookMove(
  move: Move
): { from: string; to: string; color: PieceColor } | undefined {
  if (move.flags.includes('k')) {
    return move.color === 'w'
      ? { from: 'h1', to: 'f1', color: 'w' }
      : { from: 'h8', to: 'f8', color: 'b' };
  }
  if (move.flags.includes('q')) {
    return move.color === 'w'
      ? { from: 'a1', to: 'd1', color: 'w' }
      : { from: 'a8', to: 'd8', color: 'b' };
  }
  return undefined;
}

/**
 * Computes exact square of the captured piece (differs from move.to for en passant).
 */
export function getCapturedSquare(move: Move): string {
  if (move.flags.includes('e')) {
    const file = move.to[0];
    const rank = move.color === 'w' ? '5' : '4';
    return `${file}${rank}`;
  }
  return move.to;
}
