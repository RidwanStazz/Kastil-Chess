import { getAvatarOption } from '../game/avatars';
import type { AvatarId } from '../types/account';

interface PlayerAvatarProps {
  avatarId: AvatarId;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  selected?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, string> = {
  xs: 'w-6 h-6 rounded-lg p-1',
  sm: 'w-9 h-9 rounded-xl p-1.5',
  md: 'w-11 h-11 rounded-2xl p-1.5',
  lg: 'w-14 h-14 rounded-2xl p-2',
  xl: 'w-20 h-20 rounded-[24px] p-2.5',
};

function AvatarGlyph({ id, accent }: { id: AvatarId; accent: string }) {
  switch (id) {
    case 'golden-knight':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <path
            d="M21 50h22v4H21v-4zm3-5h16l-1.5-5c4.5-3.2 8-8.2 8-14.5 0-6.8-4.5-11.8-10.5-13.2L35 8l-5.2 3.5C24.5 12.2 21 16.5 21 21.5l4.2 1.8-5.4 6.2c-1 1.1-.8 2.8.4 3.7 1.8 1.3 4.3 1.2 5.9-.3l3.1-2.8c-.4 5-2.8 9.2-5.2 14.9z"
            fill={accent}
            stroke="#0b101d"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="29.5" cy="19.5" r="2.2" fill="#0b101d" />
          <path d="M25 50l14-4" stroke="#fff7d6" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
        </svg>
      );

    case 'royal-queen':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <path
            d="M18 50h28v4H18v-4zm2-5h24l4-21-10.5 7.5L32 16l-5.5 15.5L16 24l4 21z"
            fill={accent}
            stroke="#0b101d"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="15.5" cy="21" r="3.1" fill="#fde68a" stroke="#0b101d" strokeWidth="1.6" />
          <circle cx="32" cy="13" r="3.4" fill="#fde68a" stroke="#0b101d" strokeWidth="1.6" />
          <circle cx="48.5" cy="21" r="3.1" fill="#fde68a" stroke="#0b101d" strokeWidth="1.6" />
          <path d="M23 40h18" stroke="#fff1f2" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
        </svg>
      );

    case 'shadow-king':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <path
            d="M32 7v11M26.5 12h11"
            stroke="#e9d5ff"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M18 50h28v4H18v-4zm2-5h24l3-15c0-6.2-5-11-11-11-1.6 0-3 .4-4 1.1-1-.7-2.4-1.1-4-1.1-6 0-11 4.8-11 11l3 15z"
            fill={accent}
            stroke="#0b101d"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M22 39h20M32 20v16" stroke="#1e1b4b" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
        </svg>
      );

    case 'crystal-rook':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <path
            d="M18 50h28v4H18v-4zm3-5h22l-2-17 5-5V12h-6.5v5h-4.5v-5h-6v5h-4.5v-5H18v11l5 5-2 17z"
            fill={accent}
            stroke="#0b101d"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="28" y="30" width="8" height="10" rx="4" fill="#0b1624" opacity="0.55" />
          <path d="M25 22h14" stroke="#e0f2fe" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
        </svg>
      );

    case 'mystic-bishop':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <circle cx="32" cy="11.5" r="3.4" fill="#d1fae5" stroke="#0b101d" strokeWidth="1.8" />
          <path
            d="M19 50h26v4H19v-4zm3-5h20l-2-7c3.6-3.4 5.5-7.8 5.5-12.5C45.5 18.5 39.5 14 32 14s-13.5 4.5-13.5 11.5c0 4.7 1.9 9.1 5.5 12.5l-2 7z"
            fill={accent}
            stroke="#0b101d"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M27.5 23.5l9 9M36.5 23.5l-9 9"
            stroke="#064e3b"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.65"
          />
        </svg>
      );

    case 'iron-pawn':
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <path
            d="M18 50h28v4H18v-4zm3-5h22c0-7.5-4.5-12.5-7.5-14.5h-7c-3 2-7.5 7-7.5 14.5z"
            fill={accent}
            stroke="#0b101d"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M24 27.5h16" stroke={accent} strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="32" cy="18.5" r="8.2" fill={accent} stroke="#0b101d" strokeWidth="2.2" />
          <circle cx="29" cy="16" r="2.2" fill="#f8fafc" opacity="0.45" />
        </svg>
      );
  }
}

export function PlayerAvatar({
  avatarId,
  size = 'md',
  selected = false,
  className = '',
}: PlayerAvatarProps) {
  const option = getAvatarOption(avatarId);

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 border shadow-inner transition-all duration-200 ${SIZE_CLASSES[size]} ${className}`}
      style={{
        background: `linear-gradient(145deg, ${option.bgFrom}, ${option.bgTo})`,
        borderColor: selected ? '#fcd34d' : option.ringColor,
        boxShadow: selected
          ? `0 0 0 2px rgba(252,211,77,0.45), 0 10px 24px -10px ${option.ringColor}`
          : `inset 0 1px 0 rgba(255,255,255,0.22)`,
      }}
    >
      <AvatarGlyph id={option.id} accent={option.accentColor} />
    </div>
  );
}
