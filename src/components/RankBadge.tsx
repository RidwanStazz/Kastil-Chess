import { getRankTier } from '../game/rankTier';
import { useLanguage } from '../i18n/LanguageContext';
import type { TranslationKey } from '../i18n/types';
import type { PieceType } from '../types/chess';

interface RankBadgeProps {
  elo: number;
  size?: 'sm' | 'md';
  className?: string;
}

function MiniPieceIcon({ type, className }: { type: PieceType; className: string }) {
  switch (type) {
    case 'p':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M12 3.5a3.5 3.5 0 0 0-2.1 6.3A4.5 4.5 0 0 0 8.5 13c0 1.4.6 2.5 1.4 3.4L7.2 19a1.5 1.5 0 0 0 1 2.5h7.6a1.5 1.5 0 0 0 1-2.5l-2.7-2.6c.8-.9 1.4-2 1.4-3.4a4.5 4.5 0 0 0-1.4-3.2A3.5 3.5 0 0 0 12 3.5Z" />
        </svg>
      );
    case 'n':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M16.5 3.5c-1.8 0-3.2.8-4.5 1.6L10.2 4 9.1 5.9c-1.6 1.5-2.6 3.5-2.6 5.6 0 1.4.5 2.7 1.3 3.7l.6.8H6.5v2h11v-2h-1.2c.9-1.9 2.2-5 2.2-8.2 0-2.6-.7-4.3-2-4.3ZM6 19.5V21h12v-1.5H6Z" />
        </svg>
      );
    case 'b':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M12 2a1.75 1.75 0 1 0 0 3.5A1.75 1.75 0 0 0 12 2Zm0 4.5c-2.6 1.7-4.5 4.4-4.5 7 0 1.7.9 3.1 2.3 3.9L8.3 19H6.5v2h11v-2h-1.8l-1.5-1.6c1.4-.8 2.3-2.2 2.3-3.9 0-2.6-1.9-5.3-4.5-7Zm-1 3.7h2v1.6h1.6v1.8H13v1.6h-2v-1.6H9.4v-1.8H11v-1.6Z" />
        </svg>
      );
    case 'r':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M6 3v4h2.5V5.5h2V7h3V5.5h2V7H18V3h-2.5v1.5h-1.5V3h-4v1.5H8.5V3H6Zm1.5 5.5v1.5L9 11.5v5L7.5 18v1H6v2h12v-2h-1.5v-1L15 16.5v-5l1.5-1.5V8.5h-9Z" />
        </svg>
      );
    case 'q':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M4.2 6.8a1.6 1.6 0 1 0 2.1 1.5l2.2 3.2L11 5.9a1.6 1.6 0 1 0 2 0l2.5 5.6 2.2-3.2a1.6 1.6 0 1 0 2.1-1.5l-1.8 10.7H6L4.2 6.8ZM5.5 19v2h13v-2h-13Z" />
        </svg>
      );
    case 'k':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M11 2v2H9v2h2v1.6c-2.6.5-5 2.4-5 5.4 0 2.2 1.2 3.8 2.6 4.7L7.5 19H6v2h12v-2h-1.5l-1.1-1.3c1.4-.9 2.6-2.5 2.6-4.7 0-3-2.4-4.9-5-5.4V6h2V4h-2V2h-2Z" />
        </svg>
      );
  }
}

export function RankBadge({ elo, size = 'sm', className = '' }: RankBadgeProps) {
  const { t } = useLanguage();
  const tier = getRankTier(elo);
  const tierName = t(`rank.tier.${tier.id}` as TranslationKey);

  const sizeClass =
    size === 'md'
      ? 'px-2.5 py-1 text-[11px] gap-1.5'
      : 'px-2 py-0.5 text-[10px] gap-1';
  const iconSizeClass = size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3';

  return (
    <span
      data-testid={`rank-badge-${tier.id}`}
      data-rank-tier={tier.id}
      title={`${tierName} • ${Math.round(elo)} ELO`}
      className={`inline-flex items-center rounded-full border backdrop-blur-md font-semibold tracking-wide whitespace-nowrap shrink-0 leading-none ${tier.pillClass} ${sizeClass} ${className}`}
    >
      <MiniPieceIcon type={tier.pieceType} className={`${iconSizeClass} shrink-0 ${tier.iconClass}`} />
      <span>{tierName}</span>
    </span>
  );
}
