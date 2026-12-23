export type BoardThemeId =
  | 'midnight-glass'
  | 'royal-walnut'
  | 'emerald-marble'
  | 'obsidian-gold';

export type CaptureFxId = 'gold-slash' | 'cyber-lightning' | 'crimson-impact';

export const BOARD_THEME_STORAGE_KEY = 'kastil_chess_board_theme';
export const CAPTURE_FX_STORAGE_KEY = 'kastil_chess_capture_fx';

export const DEFAULT_BOARD_THEME: BoardThemeId = 'midnight-glass';
export const DEFAULT_CAPTURE_FX: CaptureFxId = 'gold-slash';

export interface BoardThemeConfig {
  id: BoardThemeId;
  lightSquareBg: string;
  lightSquareGradient: string;
  darkSquareBg: string;
  darkSquareGradient: string;
  coordLight: string;
  coordDark: string;
  frameGradientClass: string;
  frameBorderClass: string;
  innerRingClass: string;
  squareBorderShadow?: string;
  lastMoveFromBg: string;
  lastMoveToBg: string;
  selectedBg: string;
  selectedRingColor: string;
  focusRingColor: string;
  quietDotBg: string;
  quietDotRing: string;
}

export interface CaptureFxConfig {
  id: CaptureFxId;
  accentHex: string;
  secondaryHex: string;
  previewBadgeClass: string;
  activeCardBorderClass: string;
}

export const BOARD_THEMES: readonly BoardThemeConfig[] = [
  {
    id: 'midnight-glass',
    lightSquareBg: '#e6dfd0',
    lightSquareGradient:
      'linear-gradient(145deg, rgba(255, 255, 255, 0.22) 0%, rgba(168, 152, 122, 0.09) 100%)',
    darkSquareBg: '#45626b',
    darkSquareGradient:
      'linear-gradient(145deg, rgba(255, 255, 255, 0.08) 0%, rgba(14, 24, 34, 0.24) 100%)',
    coordLight: '#46615B',
    coordDark: 'rgba(228, 219, 200, 0.85)',
    frameGradientClass: 'from-[#283349] to-[#172030]',
    frameBorderClass: 'border-white/15',
    innerRingClass: 'ring-black/35',
    lastMoveFromBg: 'rgba(229, 169, 60, 0.22)',
    lastMoveToBg: 'rgba(229, 169, 60, 0.34)',
    selectedBg: 'rgba(229, 169, 60, 0.45)',
    selectedRingColor: '#FFE082',
    focusRingColor: '#E5A93C',
    quietDotBg: 'rgba(13, 17, 23, 0.42)',
    quietDotRing: 'rgba(255, 255, 255, 0.15)',
  },
  {
    id: 'royal-walnut',
    lightSquareBg: '#eedcb9',
    lightSquareGradient:
      'linear-gradient(135deg, rgba(255, 248, 232, 0.24) 0%, rgba(166, 120, 74, 0.12) 100%)',
    darkSquareBg: '#8a5a3c',
    darkSquareGradient:
      'linear-gradient(135deg, rgba(226, 172, 122, 0.14) 0%, rgba(56, 31, 17, 0.28) 100%)',
    coordLight: '#6b4128',
    coordDark: 'rgba(245, 228, 198, 0.9)',
    frameGradientClass: 'from-[#533320] to-[#2c190e]',
    frameBorderClass: 'border-amber-200/20',
    innerRingClass: 'ring-amber-950/50',
    lastMoveFromBg: 'rgba(240, 192, 82, 0.26)',
    lastMoveToBg: 'rgba(240, 192, 82, 0.4)',
    selectedBg: 'rgba(245, 195, 78, 0.48)',
    selectedRingColor: '#FFF0B8',
    focusRingColor: '#F0C052',
    quietDotBg: 'rgba(42, 22, 12, 0.4)',
    quietDotRing: 'rgba(255, 242, 214, 0.22)',
  },
  {
    id: 'emerald-marble',
    lightSquareBg: '#f0ece0',
    lightSquareGradient:
      'linear-gradient(140deg, rgba(255, 255, 255, 0.34) 0%, rgba(182, 188, 174, 0.14) 55%, rgba(255, 255, 255, 0.12) 100%)',
    darkSquareBg: '#215c4c',
    darkSquareGradient:
      'linear-gradient(140deg, rgba(110, 200, 170, 0.12) 0%, rgba(10, 38, 30, 0.3) 100%)',
    coordLight: '#1e5243',
    coordDark: 'rgba(240, 236, 224, 0.88)',
    frameGradientClass: 'from-[#1a3b32] to-[#0c211b]',
    frameBorderClass: 'border-emerald-200/20',
    innerRingClass: 'ring-emerald-950/55',
    lastMoveFromBg: 'rgba(229, 191, 96, 0.25)',
    lastMoveToBg: 'rgba(229, 191, 96, 0.38)',
    selectedBg: 'rgba(229, 191, 96, 0.46)',
    selectedRingColor: '#FCE39E',
    focusRingColor: '#E5BF60',
    quietDotBg: 'rgba(10, 32, 26, 0.4)',
    quietDotRing: 'rgba(255, 255, 255, 0.2)',
  },
  {
    id: 'obsidian-gold',
    lightSquareBg: '#393d47',
    lightSquareGradient:
      'linear-gradient(145deg, rgba(255, 255, 255, 0.06) 0%, rgba(15, 17, 22, 0.28) 100%)',
    darkSquareBg: '#17191f',
    darkSquareGradient:
      'linear-gradient(145deg, rgba(245, 185, 66, 0.05) 0%, rgba(6, 7, 10, 0.42) 100%)',
    coordLight: '#e6c26e',
    coordDark: 'rgba(245, 198, 92, 0.82)',
    frameGradientClass: 'from-[#28241b] to-[#0d0d10]',
    frameBorderClass: 'border-amber-400/40',
    innerRingClass: 'ring-amber-400/35',
    squareBorderShadow: 'inset 0 0 0 0.5px rgba(245, 185, 66, 0.22)',
    lastMoveFromBg: 'rgba(245, 185, 66, 0.2)',
    lastMoveToBg: 'rgba(245, 185, 66, 0.34)',
    selectedBg: 'rgba(245, 185, 66, 0.4)',
    selectedRingColor: '#F5C451',
    focusRingColor: '#F5B942',
    quietDotBg: 'rgba(245, 185, 66, 0.48)',
    quietDotRing: 'rgba(255, 232, 166, 0.35)',
  },
];

export const CAPTURE_FX_OPTIONS: readonly CaptureFxConfig[] = [
  {
    id: 'gold-slash',
    accentHex: '#f5b942',
    secondaryHex: '#fff3c4',
    previewBadgeClass: 'from-amber-400/30 to-orange-500/15 border-amber-300/40 text-amber-300',
    activeCardBorderClass: 'border-amber-300/65 bg-amber-400/[0.09]',
  },
  {
    id: 'cyber-lightning',
    accentHex: '#22d3ee',
    secondaryHex: '#60a5fa',
    previewBadgeClass: 'from-cyan-400/30 to-blue-500/20 border-cyan-300/45 text-cyan-200',
    activeCardBorderClass: 'border-cyan-300/65 bg-cyan-400/[0.09]',
  },
  {
    id: 'crimson-impact',
    accentHex: '#f43f5e',
    secondaryHex: '#fb923c',
    previewBadgeClass: 'from-rose-500/30 to-orange-600/15 border-rose-400/45 text-rose-200',
    activeCardBorderClass: 'border-rose-400/65 bg-rose-500/[0.09]',
  },
];

const BOARD_THEME_MAP: Record<BoardThemeId, BoardThemeConfig> = Object.fromEntries(
  BOARD_THEMES.map((theme) => [theme.id, theme])
) as Record<BoardThemeId, BoardThemeConfig>;

const CAPTURE_FX_MAP: Record<CaptureFxId, CaptureFxConfig> = Object.fromEntries(
  CAPTURE_FX_OPTIONS.map((fx) => [fx.id, fx])
) as Record<CaptureFxId, CaptureFxConfig>;

export function isBoardThemeId(value: unknown): value is BoardThemeId {
  return (
    value === 'midnight-glass' ||
    value === 'royal-walnut' ||
    value === 'emerald-marble' ||
    value === 'obsidian-gold'
  );
}

export function isCaptureFxId(value: unknown): value is CaptureFxId {
  return value === 'gold-slash' || value === 'cyber-lightning' || value === 'crimson-impact';
}

export function getBoardThemeConfig(id: BoardThemeId): BoardThemeConfig {
  return BOARD_THEME_MAP[id] ?? BOARD_THEME_MAP[DEFAULT_BOARD_THEME];
}

export function getCaptureFxConfig(id: CaptureFxId): CaptureFxConfig {
  return CAPTURE_FX_MAP[id] ?? CAPTURE_FX_MAP[DEFAULT_CAPTURE_FX];
}

export function parseBoardTheme(raw: string | null | undefined): BoardThemeId {
  if (raw && isBoardThemeId(raw)) return raw;
  return DEFAULT_BOARD_THEME;
}

export function parseCaptureFx(raw: string | null | undefined): CaptureFxId {
  if (raw && isCaptureFxId(raw)) return raw;
  return DEFAULT_CAPTURE_FX;
}

export function readSavedBoardTheme(): BoardThemeId {
  try {
    if (typeof window === 'undefined') return DEFAULT_BOARD_THEME;
    return parseBoardTheme(window.localStorage.getItem(BOARD_THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_BOARD_THEME;
  }
}

export function saveBoardTheme(id: BoardThemeId): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(BOARD_THEME_STORAGE_KEY, id);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function readSavedCaptureFx(): CaptureFxId {
  try {
    if (typeof window === 'undefined') return DEFAULT_CAPTURE_FX;
    return parseCaptureFx(window.localStorage.getItem(CAPTURE_FX_STORAGE_KEY));
  } catch {
    return DEFAULT_CAPTURE_FX;
  }
}

export function saveCaptureFx(id: CaptureFxId): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(CAPTURE_FX_STORAGE_KEY, id);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
