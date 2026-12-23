import type { PieceType } from '../types/chess';

export type RankTierId =
  | 'pawn'
  | 'knight'
  | 'bishop'
  | 'rook'
  | 'queen'
  | 'grandmaster';

export interface RankTierDefinition {
  id: RankTierId;
  label: string;
  pieceType: PieceType;
  minElo: number;
  maxElo: number | null;
  pillClass: string;
  iconClass: string;
  barClass: string;
  barTrackClass: string;
  accentHex: string;
}

export interface RankTierInfo extends RankTierDefinition {
  elo: number;
  nextTier: RankTierDefinition | null;
  eloToNext: number;
  progressPct: number;
  isMaxTier: boolean;
}

export const RANK_TIERS: readonly RankTierDefinition[] = [
  {
    id: 'pawn',
    label: 'Pawn',
    pieceType: 'p',
    minElo: 0,
    maxElo: 899,
    pillClass:
      'bg-orange-500/18 border-orange-400/45 text-orange-200 shadow-[inset_0_1px_0_rgba(255,214,170,0.2)]',
    iconClass: 'text-orange-300',
    barClass: 'bg-gradient-to-r from-orange-600 via-amber-500 to-orange-300',
    barTrackClass: 'bg-orange-950/55 border-orange-400/20',
    accentHex: '#d98a52',
  },
  {
    id: 'knight',
    label: 'Knight',
    pieceType: 'n',
    minElo: 900,
    maxElo: 1099,
    pillClass:
      'bg-slate-200/16 border-slate-300/45 text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]',
    iconClass: 'text-slate-200',
    barClass: 'bg-gradient-to-r from-slate-400 via-slate-200 to-white',
    barTrackClass: 'bg-slate-900/60 border-slate-300/20',
    accentHex: '#cbd5e1',
  },
  {
    id: 'bishop',
    label: 'Bishop',
    pieceType: 'b',
    minElo: 1100,
    maxElo: 1299,
    pillClass:
      'bg-emerald-500/18 border-emerald-400/45 text-emerald-200 shadow-[inset_0_1px_0_rgba(167,243,208,0.24)]',
    iconClass: 'text-emerald-300',
    barClass: 'bg-gradient-to-r from-emerald-600 via-emerald-400 to-teal-300',
    barTrackClass: 'bg-emerald-950/55 border-emerald-400/20',
    accentHex: '#34d399',
  },
  {
    id: 'rook',
    label: 'Rook',
    pieceType: 'r',
    minElo: 1300,
    maxElo: 1499,
    pillClass:
      'bg-sky-500/18 border-sky-400/45 text-sky-200 shadow-[inset_0_1px_0_rgba(186,230,253,0.24)]',
    iconClass: 'text-sky-300',
    barClass: 'bg-gradient-to-r from-blue-600 via-sky-400 to-cyan-300',
    barTrackClass: 'bg-sky-950/55 border-sky-400/20',
    accentHex: '#60a5fa',
  },
  {
    id: 'queen',
    label: 'Queen',
    pieceType: 'q',
    minElo: 1500,
    maxElo: 1699,
    pillClass:
      'bg-purple-500/20 border-purple-400/50 text-purple-200 shadow-[inset_0_1px_0_rgba(233,213,255,0.25)]',
    iconClass: 'text-purple-300',
    barClass: 'bg-gradient-to-r from-purple-600 via-violet-400 to-fuchsia-300',
    barTrackClass: 'bg-purple-950/55 border-purple-400/22',
    accentHex: '#c084fc',
  },
  {
    id: 'grandmaster',
    label: 'Grandmaster',
    pieceType: 'k',
    minElo: 1700,
    maxElo: null,
    pillClass:
      'bg-amber-400/24 border-amber-300/70 text-amber-100 shadow-[0_0_16px_-4px_rgba(251,191,36,0.55),inset_0_1px_0_rgba(255,255,255,0.45)]',
    iconClass: 'text-amber-300',
    barClass: 'bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-200',
    barTrackClass: 'bg-amber-950/50 border-amber-300/35',
    accentHex: '#fbbf24',
  },
] as const;

/**
 * Resolves the ELO rank tier, progress percentage, and delta to the next tier.
 */
export function getRankTier(rawElo: number): RankTierInfo {
  const elo = Number.isFinite(rawElo) ? Math.max(0, Math.round(rawElo)) : 800;

  let index = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (elo >= RANK_TIERS[i].minElo) {
      index = i;
    }
  }

  const current = RANK_TIERS[index];
  const nextTier = index < RANK_TIERS.length - 1 ? RANK_TIERS[index + 1] : null;

  if (!nextTier) {
    return {
      ...current,
      elo,
      nextTier: null,
      eloToNext: 0,
      progressPct: 100,
      isMaxTier: true,
    };
  }

  const bandStart = current.id === 'pawn' ? Math.min(600, elo) : current.minElo;
  const span = Math.max(1, nextTier.minElo - bandStart);
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round(((elo - bandStart) / span) * 100))
  );

  return {
    ...current,
    elo,
    nextTier,
    eloToNext: Math.max(0, nextTier.minElo - elo),
    progressPct,
    isMaxTier: false,
  };
}
