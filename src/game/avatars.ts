import type { AvatarId } from '../types/account';

export interface AvatarOption {
  id: AvatarId;
  label: string;
  title: string;
  bgFrom: string;
  bgTo: string;
  ringColor: string;
  accentColor: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: 'golden-knight',
    label: 'Golden Knight',
    title: 'Ksatria Emas',
    bgFrom: '#45300d',
    bgTo: '#1b1610',
    ringColor: 'rgba(245, 185, 66, 0.72)',
    accentColor: '#fbbf24',
  },
  {
    id: 'royal-queen',
    label: 'Royal Queen',
    title: 'Ratu Kerajaan',
    bgFrom: '#4c1d3d',
    bgTo: '#1b1021',
    ringColor: 'rgba(244, 114, 182, 0.72)',
    accentColor: '#f9a8d4',
  },
  {
    id: 'shadow-king',
    label: 'Shadow King',
    title: 'Raja Bayangan',
    bgFrom: '#231f42',
    bgTo: '#0c0f1d',
    ringColor: 'rgba(167, 139, 250, 0.72)',
    accentColor: '#c4b5fd',
  },
  {
    id: 'crystal-rook',
    label: 'Crystal Rook',
    title: 'Benteng Kristal',
    bgFrom: '#0e364f',
    bgTo: '#0b1624',
    ringColor: 'rgba(56, 189, 248, 0.72)',
    accentColor: '#7dd3fc',
  },
  {
    id: 'mystic-bishop',
    label: 'Mystic Bishop',
    title: 'Menteri Mistik',
    bgFrom: '#0f3d33',
    bgTo: '#0b1919',
    ringColor: 'rgba(52, 211, 153, 0.72)',
    accentColor: '#6ee7b7',
  },
  {
    id: 'iron-pawn',
    label: 'Iron Pawn',
    title: 'Pion Besi',
    bgFrom: '#2b3545',
    bgTo: '#121826',
    ringColor: 'rgba(148, 163, 184, 0.72)',
    accentColor: '#cbd5e1',
  },
];

export const VALID_AVATAR_IDS = new Set<string>(AVATAR_OPTIONS.map((a) => a.id));

export function isValidAvatarId(value: unknown): value is AvatarId {
  return typeof value === 'string' && VALID_AVATAR_IDS.has(value);
}

export function getAvatarOption(id: AvatarId): AvatarOption {
  return AVATAR_OPTIONS.find((a) => a.id === id) ?? AVATAR_OPTIONS[0];
}
