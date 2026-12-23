export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type AppScreen = 'menu' | 'campaign' | 'playing' | 'profile' | 'multiplayer' | 'puzzle';
export type GamePhase = 'title' | 'playing' | 'gameover';

/**
 * - 'pass-and-play': Stage 1 local 2-player mode
 * - 'ai': Stage 2 Campaign VS AI mode
 * - 'online': Reserved for Stage 3 multiplayer API
 */
export type GameMode = 'pass-and-play' | 'ai' | 'online';

export type ColorPreference = 'w' | 'b' | 'random';

export type ImpactTier = 'light' | 'medium' | 'heavy' | 'critical';

export type MatchOutcome =
  | 'ongoing'
  | 'checkmate'
  | 'stalemate'
  | 'draw-insufficient'
  | 'draw-repetition'
  | 'draw-50move'
  | 'draw-agreement'
  | 'resign'
  | 'timeout';

export interface PieceInfo {
  type: PieceType;
  color: PieceColor;
}

export interface BoardCell {
  square: string;
  file: string;
  rank: number;
  piece: PieceInfo | null;
  isLight: boolean;
}

export interface LegalTarget {
  to: string;
  isCapture: boolean;
  isEnPassant: boolean;
  isCastle: boolean;
  isPromotion: boolean;
}

export interface LastMoveInfo {
  from: string;
  to: string;
  san: string;
  piece: PieceType;
  color: PieceColor;
  captured?: PieceType;
  isEnPassant: boolean;
  isCastle: boolean;
  promotion?: PromotionPiece;
}

export interface CapturedSummary {
  /** Pieces captured BY White (black pieces lost) */
  byWhite: PieceType[];
  /** Pieces captured BY Black (white pieces lost) */
  byBlack: PieceType[];
  /** Positive means White leads, negative means Black leads */
  materialDiff: number;
  whiteMaterial: number;
  blackMaterial: number;
}

export interface PendingPromotion {
  from: string;
  to: string;
  color: PieceColor;
}

export interface MovePair {
  moveNumber: number;
  white: string;
  black?: string;
}

export interface ActiveSlideAnimation {
  id: number;
  from: string;
  to: string;
  piece: PieceInfo;
  isCapture: boolean;
  tier?: ImpactTier;
  durationMs: number;
  secondary?: {
    from: string;
    to: string;
    piece: PieceInfo;
  };
  victim?: {
    square: string;
    piece: PieceInfo;
  };
}

export interface AiDifficultyConfig {
  depth: number;
  quiescenceDepth: number;
  /** Probability [0..1] of intentionally selecting a weaker legal move */
  blunderRate: number;
  /** Pick randomly among top-N scored moves */
  topNRandom: number;
  /** Evaluation noise jitter in centipawns */
  noiseCp: number;
  /** Multiplier for piece-square positional scoring */
  pstWeight: number;
  /** Time cap for iterative deepening (ms) */
  timeLimitMs: number;
  /** Natural UX think delay range (ms) */
  thinkMinMs: number;
  thinkMaxMs: number;
}

export interface CampaignStageConfig {
  id: number;
  name: string;
  title: string;
  difficultyLabel: string;
  difficultyLevel: 1 | 2 | 3 | 4 | 5;
  ratingEstimate: number;
  description: string;
  portraitUrl: string;
  accentColor: string;
  ai: AiDifficultyConfig;
}

export interface StageProgressRecord {
  stageId: number;
  unlocked: boolean;
  cleared: boolean;
  stars: 0 | 1 | 2 | 3;
  wins: number;
  draws: number;
  losses: number;
  bestPlies: number | null;
}

export interface CampaignProgressState {
  schemaVersion: number;
  stages: Record<number, StageProgressRecord>;
  updatedAt: string;
}

export interface GameEndSnapshot {
  outcome: MatchOutcome;
  winner: PieceColor | null;
  totalPlies: number;
  totalCaptures: number;
  materialDiff: number;
  mode: GameMode;
  playerColor?: PieceColor;
  stageId?: number;
  stageName?: string;
  stageCleared?: boolean;
  newlyUnlockedStageId?: number | null;
  starsEarned?: 0 | 1 | 2 | 3;
  eloDelta?: number;
  newElo?: number;
  roomCode?: string;
}
