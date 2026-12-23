import { Chess, type Move, type Square } from 'chess.js';
import type { PieceColor } from '../types/chess';

export type PuzzleDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export interface ChessPuzzle {
  id: string;
  order: number;
  difficulty: PuzzleDifficulty;
  titleId: string;
  titleEn: string;
  typeLabel: 'Mate in 1' | 'Mate in 2' | 'Mate in 3';
  mateIn: 1 | 2 | 3;
  sideToMove: PieceColor;
  fen: string;
  solution: readonly string[];
  isPromotionPuzzle?: boolean;
}

export interface PuzzleVerificationResult {
  valid: boolean;
  reason?: string;
}

interface MotifSeed {
  key: string;
  titleId: string;
  titleEn: string;
  mateIn: 1 | 2 | 3;
  fen: string;
  solution: readonly string[];
  isPromotionPuzzle?: boolean;
}

const PROMO_PRIORITY: Record<string, number> = {
  q: 4,
  n: 3,
  r: 2,
  b: 1,
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function findKingSquareOnBoard(chess: Chess, color: PieceColor): Square | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type === 'k' && p.color === color) {
        return p.square;
      }
    }
  }
  return null;
}

function countKings(chess: Chess): { white: number; black: number } {
  let white = 0;
  let black = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p?.type === 'k') {
        if (p.color === 'w') white++;
        else black++;
      }
    }
  }
  return { white, black };
}

function moveToUci(move: Move): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

/**
 * Checks whether the side to move has a forced checkmate within `movesLeft` player moves.
 * Uses SAN '#' / '+' markers from chess.moves() to avoid redundant move/undo cycles.
 */
export function hasForcedMateWithin(
  chess: Chess,
  movesLeft: number,
  checksOnlyForNonFinal = true
): boolean {
  if (chess.isCheckmate()) return true;
  if (chess.isGameOver() || movesLeft <= 0) return false;

  const sans = chess.moves();
  if (sans.some((s) => s.endsWith('#'))) {
    return true;
  }
  if (movesLeft === 1) return false;

  for (const s of sans) {
    if (checksOnlyForNonFinal && !s.endsWith('+')) continue;
    chess.move(s);
    const replies = chess.moves();
    if (replies.length > 0) {
      let allRepliesLose = true;
      for (const r of replies) {
        chess.move(r);
        if (!hasForcedMateWithin(chess, movesLeft - 1, checksOnlyForNonFinal)) {
          allRepliesLose = false;
          chess.undo();
          break;
        }
        chess.undo();
      }
      if (allRepliesLose) {
        chess.undo();
        return true;
      }
    }
    chess.undo();
  }
  return false;
}

function sanPromoScore(san: string): number {
  if (san.includes('=Q')) return 4;
  if (san.includes('=N')) return 3;
  if (san.includes('=R')) return 2;
  if (san.includes('=B')) return 1;
  return 0;
}

/**
 * Finds a forced checkmate UCI line of up to `movesLeft` player moves,
 * preferring the longest surviving defense on opponent turns.
 */
export function findForcedMateLine(
  chess: Chess,
  movesLeft: number,
  checksOnlyForNonFinal = true
): string[] | null {
  if (chess.isCheckmate()) return [];
  if (chess.isGameOver() || movesLeft <= 0) return null;

  const sans = chess.moves().sort((a, b) => {
    const mateDiff = Number(b.endsWith('#')) - Number(a.endsWith('#'));
    if (mateDiff !== 0) return mateDiff;
    return sanPromoScore(b) - sanPromoScore(a);
  });

  const mateSan = sans.find((s) => s.endsWith('#'));
  if (mateSan) {
    const mv = chess.move(mateSan);
    const uci = moveToUci(mv);
    chess.undo();
    return [uci];
  }
  if (movesLeft === 1) return null;

  for (const s of sans) {
    if (checksOnlyForNonFinal && !s.endsWith('+')) continue;
    const mv = chess.move(s);
    const lan = moveToUci(mv);
    const replies = chess.moves();
    if (replies.length > 0) {
      let allRepliesLose = true;
      let bestReplyUci: string | null = null;
      let bestTail: string[] | null = null;

      for (const r of replies) {
        const rep = chess.move(r);
        const repUci = moveToUci(rep);
        const tail = findForcedMateLine(chess, movesLeft - 1, checksOnlyForNonFinal);
        chess.undo();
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
        chess.undo();
        return [lan, bestReplyUci, ...bestTail];
      }
    }
    chess.undo();
  }

  return null;
}

/**
 * Strict chess.js puzzle validator:
 * 1. Valid FEN, exactly 1 White King & 1 Black King, !chess.isGameOver()
 * 2. Non-moving side's king is NOT already in check before move 1
 * 3. Every move in `solution` is legal and ends in chess.isCheckmate() === true
 * 4. Every opponent turn (odd indices) is preceded by inCheck(), and either
 *    is the sole legal reply OR EVERY legal reply fails to escape forced mate
 * 5. No premature mate shortcut (e.g. Mate in 1 on a Mate in 2/3 puzzle)
 */
export function verifyPuzzle(
  fen: string,
  solution: readonly string[],
  expectedPlayerMoves: number,
  options?: { checkQuietShortcuts?: boolean }
): PuzzleVerificationResult {
  if (!fen || solution.length !== expectedPlayerMoves * 2 - 1) {
    return { valid: false, reason: 'invalid_solution_length' };
  }

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { valid: false, reason: 'invalid_fen' };
  }

  const kings = countKings(chess);
  if (kings.white !== 1 || kings.black !== 1) {
    return { valid: false, reason: 'invalid_king_count' };
  }

  if (chess.isGameOver()) {
    return { valid: false, reason: 'already_game_over' };
  }

  const mover = chess.turn();
  const opponent: PieceColor = mover === 'w' ? 'b' : 'w';
  const oppKingSq = findKingSquareOnBoard(chess, opponent);
  if (!oppKingSq) {
    return { valid: false, reason: 'missing_opponent_king' };
  }
  if (chess.isAttacked(oppKingSq, mover)) {
    return { valid: false, reason: 'opponent_already_in_check' };
  }

  // First verify the full solution sequence is legal and ends in checkmate
  const checkProbe = new Chess(fen);
  for (let i = 0; i < solution.length; i++) {
    const uci = solution[i];
    if (uci.length < 4) {
      return { valid: false, reason: `invalid_uci_${i}` };
    }
    if (i % 2 === 1 && !checkProbe.inCheck()) {
      return { valid: false, reason: `missing_check_before_reply_${i}` };
    }
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci[4] as 'q' | 'r' | 'b' | 'n' | undefined;
    try {
      const moved = checkProbe.move({ from, to, promotion });
      if (!moved) {
        return { valid: false, reason: `illegal_move_${uci}` };
      }
    } catch {
      return { valid: false, reason: `illegal_move_${uci}` };
    }
  }

  if (!checkProbe.isCheckmate()) {
    return { valid: false, reason: 'does_not_end_in_checkmate' };
  }

  // Check for premature mate shortcuts
  if (expectedPlayerMoves > 1) {
    if (hasForcedMateWithin(chess, 1, false)) {
      return { valid: false, reason: 'mate_in_1_shortcut' };
    }
    if (expectedPlayerMoves > 2) {
      const checkQuiet = options?.checkQuietShortcuts ?? false;
      if (hasForcedMateWithin(chess, expectedPlayerMoves - 1, !checkQuiet)) {
        return { valid: false, reason: 'shorter_forced_mate_shortcut' };
      }
    }
  }

  // Verify every opponent defense branch fails to escape forced mate
  for (let i = 0; i < solution.length; i++) {
    const uci = solution[i];
    if (i % 2 === 1) {
      const replies = chess.moves();
      const remainingPlayerMoves = (solution.length - 1 - i) / 2;
      if (replies.length > 1) {
        for (const r of replies) {
          chess.move(r);
          const stillMates = hasForcedMateWithin(chess, remainingPlayerMoves, true);
          chess.undo();
          if (!stillMates) {
            return { valid: false, reason: `opponent_reply_escapes_${r}_at_${i}` };
          }
        }
      }
    }
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci[4] as 'q' | 'r' | 'b' | 'n' | undefined;
    chess.move({ from, to, promotion });
  }

  return { valid: true };
}

function expandFenRow(row: string): string[] {
  const out: string[] = [];
  for (const ch of row) {
    if (ch >= '1' && ch <= '8') {
      const count = Number(ch);
      for (let i = 0; i < count; i++) out.push('.');
    } else {
      out.push(ch);
    }
  }
  return out;
}

function compressFenRow(cells: string[]): string {
  let out = '';
  let empty = 0;
  for (const cell of cells) {
    if (cell === '.') {
      empty++;
    } else {
      if (empty > 0) {
        out += String(empty);
        empty = 0;
      }
      out += cell;
    }
  }
  if (empty > 0) out += String(empty);
  return out;
}

function mirrorFileChar(ch: string): string {
  const idx = ch.charCodeAt(0) - 97;
  if (idx < 0 || idx > 7) return ch;
  return String.fromCharCode(97 + (7 - idx));
}

function mirrorFiles(fen: string, solution: readonly string[]): { fen: string; solution: string[] } {
  const parts = fen.split(' ');
  const boardRows = parts[0].split('/').map((row) => compressFenRow(expandFenRow(row).reverse()));
  const ep = parts[3] === '-' ? '-' : `${mirrorFileChar(parts[3][0])}${parts[3][1]}`;
  const nextFen = [boardRows.join('/'), parts[1], '-', ep, parts[4] ?? '0', parts[5] ?? '1'].join(' ');

  const nextSol = solution.map((uci) => {
    const f0 = mirrorFileChar(uci[0]);
    const r0 = uci[1];
    const f1 = mirrorFileChar(uci[2]);
    const r1 = uci[3];
    const p = uci[4] ?? '';
    return `${f0}${r0}${f1}${r1}${p}`;
  });
  return { fen: nextFen, solution: nextSol };
}

function swapPieceCase(ch: string): string {
  if (ch === '.') return '.';
  return ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase();
}

function flipRankChar(ch: string): string {
  const num = Number(ch);
  if (!Number.isFinite(num) || num < 1 || num > 8) return ch;
  return String(9 - num);
}

function flipColors(fen: string, solution: readonly string[]): { fen: string; solution: string[] } {
  const parts = fen.split(' ');
  const boardRows = parts[0]
    .split('/')
    .reverse()
    .map((row) => compressFenRow(expandFenRow(row).map(swapPieceCase)));
  const nextTurn = parts[1] === 'w' ? 'b' : 'w';
  const ep = parts[3] === '-' ? '-' : `${parts[3][0]}${flipRankChar(parts[3][1])}`;
  const nextFen = [boardRows.join('/'), nextTurn, '-', ep, parts[4] ?? '0', parts[5] ?? '1'].join(' ');

  const nextSol = solution.map((uci) => {
    const f0 = uci[0];
    const r0 = flipRankChar(uci[1]);
    const f1 = uci[2];
    const r1 = flipRankChar(uci[3]);
    const p = uci[4] ?? '';
    return `${f0}${r0}${f1}${r1}${p}`;
  });
  return { fen: nextFen, solution: nextSol };
}

const SAFE_DECOY_PAWN_SQUARES: readonly string[] = [
  'a2', 'b2', 'c2', 'a3', 'b3', 'h2',
  'a7', 'b7', 'c7', 'a6', 'b6', 'h7',
];

const SAFE_DECOY_PIECE_POOL: readonly { sq: string; piece: string }[] = [
  { sq: 'a1', piece: 'R' },
  { sq: 'b1', piece: 'N' },
  { sq: 'a8', piece: 'r' },
  { sq: 'b8', piece: 'n' },
  { sq: 'c1', piece: 'B' },
  { sq: 'c8', piece: 'b' },
  { sq: 'a4', piece: 'P' },
  { sq: 'a5', piece: 'p' },
];

function placeDecoysInFen(
  fen: string,
  rng: () => number,
  decoyCount: number
): string | null {
  if (decoyCount <= 0) return fen;
  const parts = fen.split(' ');
  const grid = parts[0].split('/').map(expandFenRow);

  const getCell = (sq: string): string => {
    const col = sq.charCodeAt(0) - 97;
    const row = 8 - Number(sq[1]);
    return grid[row][col];
  };
  const setCell = (sq: string, piece: string) => {
    const col = sq.charCodeAt(0) - 97;
    const row = 8 - Number(sq[1]);
    grid[row][col] = piece;
  };

  let placed = 0;
  const attempts = decoyCount * 5;
  for (let i = 0; i < attempts && placed < decoyCount; i++) {
    const usePawn = rng() < 0.72;
    if (usePawn) {
      const sq = SAFE_DECOY_PAWN_SQUARES[Math.floor(rng() * SAFE_DECOY_PAWN_SQUARES.length)];
      if (getCell(sq) !== '.') continue;
      const rankNum = Number(sq[1]);
      const piece = rankNum <= 4 ? 'P' : 'p';
      setCell(sq, piece);
      placed++;
    } else {
      const cand = SAFE_DECOY_PIECE_POOL[Math.floor(rng() * SAFE_DECOY_PIECE_POOL.length)];
      if (getCell(cand.sq) !== '.') continue;
      setCell(cand.sq, cand.piece);
      placed++;
    }
  }

  if (placed === 0) return null;
  const boardStr = grid.map(compressFenRow).join('/');
  return [boardStr, parts[1], parts[2], parts[3], parts[4], parts[5]].join(' ');
}

// ==================== VERIFIED CLASSICAL MOTIFS ====================

const EASY_SEEDS: readonly MotifSeed[] = [
  {
    key: 'backrank',
    titleId: 'Skakmat Baris Belakang',
    titleEn: 'Back-Rank Mate',
    mateIn: 1,
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solution: ['d1d8'],
  },
  {
    key: 'queen_bishop',
    titleId: 'Duet Menteri & Gajah',
    titleEn: 'Queen & Bishop Strike',
    mateIn: 1,
    fen: 'r4rk1/5p1p/7Q/8/8/8/1B3PPP/6K1 w - - 0 1',
    solution: ['h6g7'],
  },
  {
    key: 'smothered_knight',
    titleId: 'Skakmat Terjepit Kuda',
    titleEn: 'Smothered Knight',
    mateIn: 1,
    fen: '6rk/6pp/8/6N1/8/8/5PPP/6K1 w - - 0 1',
    solution: ['g5f7'],
  },
  {
    key: 'kingside_raid',
    titleId: 'Serangan Sayap Raja',
    titleEn: 'Kingside Raid',
    mateIn: 1,
    fen: '6k1/5ppp/8/8/6nq/8/5PPP/5RK1 b - - 0 1',
    solution: ['h4h2'],
  },
  {
    key: 'arabian_mate',
    titleId: 'Skakmat Arab',
    titleEn: 'Arabian Mate',
    mateIn: 1,
    fen: '7k/R7/5N2/8/8/8/6PP/6K1 w - - 0 1',
    solution: ['a7h7'],
  },
  {
    key: 'rook_ladder',
    titleId: 'Skakmat Tangga Benteng',
    titleEn: 'Rook Ladder Mate',
    mateIn: 1,
    fen: '5k2/1R6/8/R7/8/8/6PP/6K1 w - - 0 1',
    solution: ['a5a8'],
  },
  {
    key: 'boden_mate',
    titleId: 'Skakmat Dua Gajah Boden',
    titleEn: "Boden's Mate",
    mateIn: 1,
    fen: '2kr4/p2p4/2p5/8/5B2/8/4BPPP/6K1 w - - 0 1',
    solution: ['e2a6'],
  },
  {
    key: 'queen_king_mate',
    titleId: 'Skakmat Menteri & Raja',
    titleEn: 'Queen & King Mate',
    mateIn: 1,
    fen: '6k1/8/6K1/8/8/8/4Q3/8 w - - 0 1',
    solution: ['e2e8'],
  },
  {
    key: 'dovetail_corner',
    titleId: 'Serangan Sudut Gajah',
    titleEn: 'Corner Bishop Battery',
    mateIn: 1,
    fen: '5rk1/5p2/5Bp1/8/8/7Q/5PPP/6K1 w - - 0 1',
    solution: ['h3h8'],
  },
  {
    key: 'rook_bishop_rail',
    titleId: 'Rel Benteng & Gajah',
    titleEn: 'Rook & Bishop Corridor',
    mateIn: 1,
    fen: '6k1/5ppp/8/8/8/1B6/5PPP/R5K1 w - - 0 1',
    solution: ['a1a8'],
  },
  {
    key: 'epaulette_mate',
    titleId: 'Skakmat Epaulet Klasik',
    titleEn: 'Classic Epaulette Mate',
    mateIn: 1,
    fen: '3rkr2/8/Q7/8/8/8/5PPP/6K1 w - - 0 1',
    solution: ['a6e6'],
  },
];

const MEDIUM_SEEDS: readonly MotifSeed[] = [
  {
    key: 'underpromo_knight',
    titleId: 'Promosi Kuda Mematikan',
    titleEn: 'Deadly Knight Underpromotion',
    mateIn: 1,
    fen: '8/5Ppp/5pkp/3B4/6K1/8/8/8 w - - 0 1',
    solution: ['f7f8n'],
    isPromotionPuzzle: true,
  },
  {
    key: 'dbl_check_bishop',
    titleId: 'Skakmat Ganda Gajah',
    titleEn: 'Bishop Double-Check Mate',
    mateIn: 1,
    fen: '3rkr2/3n1p2/2P1B3/8/8/8/5PPP/4R1K1 w - - 0 1',
    solution: ['e6d7'],
  },
  {
    key: 'dbl_check_knight',
    titleId: 'Skakmat Ganda Kuda',
    titleEn: 'Knight Double-Check Mate',
    mateIn: 1,
    fen: '3rkr2/3p1p2/4N3/8/8/8/5PPP/4R1K1 w - - 0 1',
    solution: ['e6g7'],
  },
  {
    key: 'promo_queen_capture',
    titleId: 'Promosi Terobos Benteng',
    titleEn: 'Back-Rank Capture Promotion',
    mateIn: 1,
    fen: '3r2k1/4Pppp/8/8/8/8/5PPP/6K1 w - - 0 1',
    solution: ['e7d8q'],
    isPromotionPuzzle: true,
  },
  {
    key: 'promo_queen_open',
    titleId: 'Promosi Menteri Langsung',
    titleEn: 'Direct Queen Promotion Mate',
    mateIn: 1,
    fen: '6k1/4Pppp/8/8/8/8/5PPP/6K1 w - - 0 1',
    solution: ['e7e8q'],
    isPromotionPuzzle: true,
  },
  {
    key: 'promo_bishop_backed',
    titleId: 'Promosi Berpelindung Gajah',
    titleEn: 'Bishop-Backed Promotion',
    mateIn: 1,
    fen: '2r3k1/3P1ppp/8/8/8/1B6/5PPP/6K1 w - - 0 1',
    solution: ['d7c8q'],
    isPromotionPuzzle: true,
  },
  {
    key: 'black_promo_mate',
    titleId: 'Promosi Serangan Balik',
    titleEn: 'Counterattack Promotion Mate',
    mateIn: 1,
    fen: '6k1/5ppp/8/8/8/8/4pPPP/3R2K1 b - - 0 1',
    solution: ['e2d1q'],
    isPromotionPuzzle: true,
  },
  {
    key: 'discovered_rook_bishop',
    titleId: 'Benteng Terbuka & Gajah',
    titleEn: 'Discovered Line Checkmate',
    mateIn: 1,
    fen: '4r1k1/5ppp/8/8/8/2B5/4RPPP/6K1 w - - 0 1',
    solution: ['e2e8'],
  },
  {
    key: 'promo_rook_deflect',
    titleId: 'Promosi Garis Belakang',
    titleEn: 'Twin-Rook Promotion Mate',
    mateIn: 1,
    fen: '3r2k1/2P2ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solution: ['c7d8q'],
    isPromotionPuzzle: true,
  },
  {
    key: 'crowded_queen_bishop',
    titleId: 'Taktik Menteri Di Tengah Ramai',
    titleEn: 'Crowded Board Strike',
    mateIn: 1,
    fen: 'r2q1rk1/2p2p1p/p2p3Q/1p6/4P3/1BP5/PP3PPP/R4RK1 w - - 0 1',
    solution: ['h6g7'],
  },
];

const HARD_SEEDS: readonly MotifSeed[] = [
  {
    key: 'anastasia_mate2',
    titleId: 'Pengorbanan Anastasia',
    titleEn: "Anastasia's Mate",
    mateIn: 2,
    fen: 'r6k/4Nppp/8/7Q/3R4/8/5PPP/6K1 w - - 0 1',
    solution: ['h5h7', 'h8h7', 'd4h4'],
  },
  {
    key: 'opera_mate2',
    titleId: 'Skakmat Opera Morphy',
    titleEn: "Morphy's Opera Mate",
    mateIn: 2,
    fen: '4kb2/p2n1ppp/2p5/6B1/8/1Q6/5PPP/3R2K1 w - - 0 1',
    solution: ['b3b8', 'd7b8', 'd1d8'],
  },
  {
    key: 'philidor_mate2',
    titleId: 'Warisan Philidor',
    titleEn: "Philidor's Legacy",
    mateIn: 2,
    fen: '5r1k/6pp/7N/8/8/1Q6/5PPP/6K1 w - - 0 1',
    solution: ['b3g8', 'f8g8', 'h6f7'],
  },
  {
    key: 'backrank_sac_b2',
    titleId: 'Tebasan Baris Belakang',
    titleEn: 'Back-Rank Sacrifice',
    mateIn: 2,
    fen: '4r1k1/5ppp/8/8/8/8/4qPPP/2R3K1 b - - 0 1',
    solution: ['e2e1', 'c1e1', 'e8e1'],
  },
  {
    key: 'greco_mate2',
    titleId: 'Skakmat Greco Klasik',
    titleEn: "Greco's Classic Mate",
    mateIn: 2,
    fen: '6rk/6pp/8/5P2/2B5/3R3Q/6P1/6K1 w - - 0 1',
    solution: ['h3h7', 'h8h7', 'd3h3'],
  },
  {
    key: 'hook_mate2',
    titleId: 'Skakmat Hook Mematikan',
    titleEn: 'Deadly Hook Mate',
    mateIn: 2,
    fen: '6k1/4rp2/5Pp1/6N1/8/8/1R3PPP/4R1K1 w - - 0 1',
    solution: ['b2b8', 'e7e8', 'b8e8'],
  },
  {
    key: 'queen_sac_backrank2',
    titleId: 'Korban Menteri Garis Akhir',
    titleEn: 'Back-Rank Queen Sacrifice',
    mateIn: 2,
    fen: '3r2k1/5ppp/8/8/8/4Q3/4RPPP/6K1 w - - 0 1',
    solution: ['e3e8', 'd8e8', 'e2e8'],
  },
  {
    key: 'queen_corner_2',
    titleId: 'Jepitan Menteri & Gajah',
    titleEn: 'Corner Pin Two-Step',
    mateIn: 2,
    fen: '3r2k1/5p1p/6p1/8/2B5/5Q2/5PPP/6K1 w - - 0 1',
    solution: ['f3f7', 'g8h8', 'f7f6'],
  },
  {
    key: 'promo_sac2_a',
    titleId: 'Korban Promosi 2 Langkah',
    titleEn: 'Promotion Sacrifice Mate',
    mateIn: 2,
    fen: '1r1r2k1/4Pppp/8/8/8/8/3R1PPP/6K1 w - - 0 1',
    solution: ['e7d8q', 'b8d8', 'd2d8'],
    isPromotionPuzzle: true,
  },
  {
    key: 'promo_sac2_b',
    titleId: 'Terobosan Promosi Ganda',
    titleEn: 'Twin-Rook Promotion Trap',
    mateIn: 2,
    fen: '2r1r1k1/3P1ppp/8/8/8/8/4RPPP/6K1 w - - 0 1',
    solution: ['d7e8q', 'c8e8', 'e2e8'],
    isPromotionPuzzle: true,
  },
];

const EXPERT_SEEDS: readonly MotifSeed[] = [
  {
    key: 'philidor_3move',
    titleId: 'Rantai Terjepit Philidor',
    titleEn: "Philidor's 3-Move Smother",
    mateIn: 3,
    fen: '5rk1/5Npp/8/8/8/1Q6/5PPP/6K1 w - - 0 1',
    solution: ['f7h6', 'g8h8', 'b3g8', 'f8g8', 'h6f7'],
  },
  {
    key: 'promo_chain_3',
    titleId: 'Promosi Rantai Skakmat',
    titleEn: 'Promotion Chain Mate in 3',
    mateIn: 3,
    fen: '2r1r2k/5Ppp/8/8/q7/8/4RPPP/4Q1K1 w - - 0 1',
    solution: ['f7e8q', 'a4e8', 'e2e8', 'c8e8', 'e1e8'],
    isPromotionPuzzle: true,
  },
  {
    key: 'triple_sacrifice_3',
    titleId: 'Korban Beruntun 3 Langkah',
    titleEn: 'Triple Battery Sacrifice',
    mateIn: 3,
    fen: '2r1r2k/4Rppp/8/8/q7/8/4RPPP/4Q1K1 w - - 0 1',
    solution: ['e7e8', 'a4e8', 'e2e8', 'c8e8', 'e1e8'],
  },
  {
    key: 'damiano_corridor_3',
    titleId: 'Perburuan Koridor Damiano',
    titleEn: "Damiano's Corridor Hunt",
    mateIn: 3,
    fen: '4r1k1/5pp1/7p/6P1/8/7Q/5PP1/4R1K1 w - - 0 1',
    solution: ['e1e8', 'g8h7', 'h3f5', 'g7g6', 'f5f7'],
  },
  {
    key: 'queen_rook_trio_3',
    titleId: 'Trio Menteri & Dua Benteng',
    titleEn: 'Queen & Twin-Rook Trio',
    mateIn: 3,
    fen: '1q1r2k1/5ppp/8/8/8/4Q3/3RRPPP/6K1 w - - 0 1',
    solution: ['d2d8', 'b8d8', 'e3e8', 'd8e8', 'e2e8'],
  },
  {
    key: 'backrank_gauntlet_3',
    titleId: 'Tantangan Baris Belakang III',
    titleEn: 'Back-Rank Gauntlet III',
    mateIn: 3,
    fen: '1r1r2k1/5ppp/1q6/8/8/4Q3/4RPPP/4R1K1 w - - 0 1',
    solution: ['e3e8', 'd8e8', 'e2e8', 'b8e8', 'e1e8'],
  },
  {
    key: 'promo_blitz_3',
    titleId: 'Kilat Promosi Menteri III',
    titleEn: 'Queen Promotion Blitz III',
    mateIn: 3,
    fen: '1q1r2k1/4Pppp/8/8/8/4Q3/4RPPP/4R1K1 w - - 0 1',
    solution: ['e7e8q', 'd8e8', 'e3e8', 'b8e8', 'e2e8'],
    isPromotionPuzzle: true,
  },
  {
    key: 'knight_queen_smother_3',
    titleId: 'Terjepit Kuda & Menteri III',
    titleEn: 'Smothered King Trap III',
    mateIn: 3,
    fen: '3r1rk1/5Npp/8/8/8/1Q6/5PPP/6K1 w - - 0 1',
    solution: ['f7h6', 'g8h8', 'b3g8', 'f8g8', 'h6f7'],
  },
  {
    key: 'bishop_deflect_3',
    titleId: 'Defleksi Gajah & Benteng III',
    titleEn: 'Triple Deflection Chain III',
    mateIn: 3,
    fen: '1r1r2k1/5ppp/8/8/2B5/4Q3/4RPPP/4R1K1 w - - 0 1',
    solution: ['e3e8', 'd8e8', 'e2e8', 'b8e8', 'e1e8'],
  },
];

function buildSymmetries(seed: MotifSeed): Array<{
  fen: string;
  solution: readonly string[];
  variantTag: 'orig' | 'mirror' | 'flip' | 'mirror_flip';
}> {
  const mirrored = mirrorFiles(seed.fen, seed.solution);
  const flipped = flipColors(seed.fen, seed.solution);
  const both = flipColors(mirrored.fen, mirrored.solution);

  return [
    { fen: seed.fen, solution: seed.solution, variantTag: 'orig' },
    { fen: flipped.fen, solution: flipped.solution, variantTag: 'flip' },
    { fen: mirrored.fen, solution: mirrored.solution, variantTag: 'mirror' },
    { fen: both.fen, solution: both.solution, variantTag: 'mirror_flip' },
  ];
}

function generateTierPuzzles(
  difficulty: PuzzleDifficulty,
  seeds: readonly MotifSeed[],
  targetCount: number,
  startOrder: number,
  seedNumber: number,
  options: { decoyMin: number; decoyMax: number; keepFirstRawCount?: number }
): ChessPuzzle[] {
  const rng = mulberry32(seedNumber);
  const results: ChessPuzzle[] = [];
  const seenFens = new Set<string>();

  const tryAccept = (
    seed: MotifSeed,
    fen: string,
    solution: readonly string[]
  ): boolean => {
    if (seenFens.has(fen)) return false;
    const check = verifyPuzzle(fen, solution, seed.mateIn);
    if (!check.valid) return false;

    seenFens.add(fen);
    const order = startOrder + results.length;
    const sideToMove: PieceColor = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    results.push({
      id: `p${order}`,
      order,
      difficulty,
      titleId: seed.titleId,
      titleEn: seed.titleEn,
      typeLabel:
        seed.mateIn === 1 ? 'Mate in 1' : seed.mateIn === 2 ? 'Mate in 2' : 'Mate in 3',
      mateIn: seed.mateIn,
      sideToMove,
      fen,
      solution: [...solution],
      isPromotionPuzzle: seed.isPromotionPuzzle,
    });
    return true;
  };

  // Phase 1: Preserve canonical un-decoyed seeds first (e.g. Level 1 & Level 2)
  const keepRaw = options.keepFirstRawCount ?? 0;
  for (let i = 0; i < keepRaw && i < seeds.length && results.length < targetCount; i++) {
    tryAccept(seeds[i], seeds[i].fen, seeds[i].solution);
  }

  // Phase 2: Cycle through all motifs + legal symmetries with deterministic decoys
  const symTable = seeds.map((seed) => ({
    seed,
    syms: buildSymmetries(seed),
  }));

  let round = 0;
  const maxRounds = 80;
  while (results.length < targetCount && round < maxRounds) {
    for (let sIdx = 0; sIdx < symTable.length && results.length < targetCount; sIdx++) {
      const { seed, syms } = symTable[sIdx];
      const sym = syms[(round + sIdx) % syms.length];

      // First pass on clean symmetries before adding decoys
      if (round < 4) {
        if (tryAccept(seed, sym.fen, sym.solution)) {
          continue;
        }
      }

      const span = Math.max(1, options.decoyMax - options.decoyMin + 1);
      const decoyCount = options.decoyMin + Math.floor(rng() * span);
      const mutatedFen = placeDecoysInFen(sym.fen, rng, decoyCount);
      if (mutatedFen) {
        tryAccept(seed, mutatedFen, sym.solution);
      }
    }
    round++;
  }

  return results;
}

function buildVerified100Puzzles(): readonly ChessPuzzle[] {
  const easy = generateTierPuzzles('easy', EASY_SEEDS, 25, 1, 0x10a101, {
    decoyMin: 1,
    decoyMax: 2,
    keepFirstRawCount: 6,
  });
  const medium = generateTierPuzzles('medium', MEDIUM_SEEDS, 25, 26, 0x20b202, {
    decoyMin: 2,
    decoyMax: 4,
    keepFirstRawCount: 2,
  });
  const hard = generateTierPuzzles('hard', HARD_SEEDS, 25, 51, 0x30c303, {
    decoyMin: 1,
    decoyMax: 3,
    keepFirstRawCount: 4,
  });
  const expert = generateTierPuzzles('expert', EXPERT_SEEDS, 25, 76, 0x40d404, {
    decoyMin: 1,
    decoyMax: 3,
    keepFirstRawCount: 4,
  });

  return [...easy, ...medium, ...hard, ...expert];
}

export const CURATED_PUZZLES: readonly ChessPuzzle[] = buildVerified100Puzzles();

export const TOTAL_PUZZLE_COUNT = CURATED_PUZZLES.length;

export function getPuzzleById(id: string): ChessPuzzle | undefined {
  return CURATED_PUZZLES.find((p) => p.id === id);
}

export function getNextPuzzle(currentId: string): ChessPuzzle | null {
  const idx = CURATED_PUZZLES.findIndex((p) => p.id === currentId);
  if (idx < 0 || idx >= CURATED_PUZZLES.length - 1) return null;
  return CURATED_PUZZLES[idx + 1];
}

export function getRecommendedPuzzle(solvedIds: readonly string[]): ChessPuzzle {
  const solvedSet = new Set(solvedIds);
  const firstUnsolved = CURATED_PUZZLES.find((p) => !solvedSet.has(p.id));
  return firstUnsolved ?? CURATED_PUZZLES[0];
}
