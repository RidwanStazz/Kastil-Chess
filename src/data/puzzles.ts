import type { PieceColor } from '../types/chess';

export interface ChessPuzzle {
  id: string;
  order: number;
  titleId: string;
  titleEn: string;
  typeLabel: 'Mate in 1' | 'Mate in 2';
  mateIn: 1 | 2;
  sideToMove: PieceColor;
  fen: string;
  solution: readonly string[];
}

export const CURATED_PUZZLES: readonly ChessPuzzle[] = [
  {
    id: 'p1',
    order: 1,
    titleId: 'Skakmat Baris Belakang',
    titleEn: 'Back-Rank Mate',
    typeLabel: 'Mate in 1',
    mateIn: 1,
    sideToMove: 'w',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solution: ['d1d8'],
  },
  {
    id: 'p2',
    order: 2,
    titleId: 'Duet Menteri & Gajah',
    titleEn: 'Queen & Bishop Strike',
    typeLabel: 'Mate in 1',
    mateIn: 1,
    sideToMove: 'w',
    fen: 'r4rk1/5p1p/8/6Q1/8/8/1B3PPP/6K1 w - - 0 1',
    solution: ['g5g7'],
  },
  {
    id: 'p3',
    order: 3,
    titleId: 'Skakmat Terjepit Kuda',
    titleEn: 'Smothered Knight',
    typeLabel: 'Mate in 1',
    mateIn: 1,
    sideToMove: 'w',
    fen: '6rk/6pp/8/6N1/8/8/5PPP/6K1 w - - 0 1',
    solution: ['g5f7'],
  },
  {
    id: 'p4',
    order: 4,
    titleId: 'Serangan Sayap Raja (Hitam)',
    titleEn: 'Kingside Raid (Black)',
    typeLabel: 'Mate in 1',
    mateIn: 1,
    sideToMove: 'b',
    fen: '6k1/5ppp/8/8/6nq/8/5PPP/5RK1 b - - 0 1',
    solution: ['h4h2'],
  },
  {
    id: 'p5',
    order: 5,
    titleId: 'Skakmat Arab',
    titleEn: 'Arabian Mate',
    typeLabel: 'Mate in 1',
    mateIn: 1,
    sideToMove: 'w',
    fen: '7k/R7/5N2/8/8/8/6PP/6K1 w - - 0 1',
    solution: ['a7h7'],
  },
  {
    id: 'p6',
    order: 6,
    titleId: 'Skakmat Dua Gajah Boden',
    titleEn: "Boden's Mate",
    typeLabel: 'Mate in 1',
    mateIn: 1,
    sideToMove: 'w',
    fen: '2kr4/p2p4/2p5/8/5B2/8/4BPPP/6K1 w - - 0 1',
    solution: ['e2a6'],
  },
  {
    id: 'p7',
    order: 7,
    titleId: 'Pengorbanan Anastasia',
    titleEn: "Anastasia's Mate",
    typeLabel: 'Mate in 2',
    mateIn: 2,
    sideToMove: 'w',
    fen: 'r6k/4Nppp/8/7Q/3R4/8/5PPP/6K1 w - - 0 1',
    solution: ['h5h7', 'h8h7', 'd4h4'],
  },
  {
    id: 'p8',
    order: 8,
    titleId: 'Skakmat Opera Morphy',
    titleEn: "Morphy's Opera Mate",
    typeLabel: 'Mate in 2',
    mateIn: 2,
    sideToMove: 'w',
    fen: '4kb2/p2n1ppp/2p5/6B1/8/1Q6/5PPP/3R2K1 w - - 0 1',
    solution: ['b3b8', 'd7b8', 'd1d8'],
  },
  {
    id: 'p9',
    order: 9,
    titleId: 'Warisan Philidor',
    titleEn: "Philidor's Legacy",
    typeLabel: 'Mate in 2',
    mateIn: 2,
    sideToMove: 'w',
    fen: '5r1k/6pp/7N/8/8/1Q6/5PPP/6K1 w - - 0 1',
    solution: ['b3g8', 'f8g8', 'h6f7'],
  },
  {
    id: 'p10',
    order: 10,
    titleId: 'Tebasan Baris Belakang (Hitam)',
    titleEn: 'Back-Rank Sacrifice (Black)',
    typeLabel: 'Mate in 2',
    mateIn: 2,
    sideToMove: 'b',
    fen: '4r1k1/5ppp/8/8/8/8/4qPPP/2R3K1 b - - 0 1',
    solution: ['e2e1', 'c1e1', 'e8e1'],
  },
] as const;

export function getPuzzleById(id: string): ChessPuzzle | undefined {
  return CURATED_PUZZLES.find((p) => p.id === id);
}

export function getNextPuzzle(currentId: string): ChessPuzzle | null {
  const idx = CURATED_PUZZLES.findIndex((p) => p.id === currentId);
  if (idx < 0 || idx >= CURATED_PUZZLES.length - 1) return null;
  return CURATED_PUZZLES[idx + 1];
}
