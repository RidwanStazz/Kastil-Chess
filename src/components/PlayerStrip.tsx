import { useState } from 'react';
import { AlertTriangle, Crown, Loader2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import type { AvatarId } from '../types/account';
import type { PieceColor, PieceType } from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';
import { PlayerAvatar } from './PlayerAvatar';

interface PlayerStripProps {
  color: PieceColor;
  label: string;
  subtitle?: string;
  avatarUrl?: string;
  playerAvatarId?: AvatarId;
  capturedPieces: PieceType[];
  advantage: number;
  isActive: boolean;
  isInCheck: boolean;
  isWinner: boolean;
  isThinking?: boolean;
  activeStatusText?: string;
}

export function PlayerStrip({
  color,
  label,
  subtitle,
  avatarUrl,
  playerAvatarId,
  capturedPieces,
  advantage,
  isActive,
  isInCheck,
  isWinner,
  isThinking = false,
  activeStatusText,
}: PlayerStripProps) {
  const { t } = useLanguage();
  const capturedColor: PieceColor = color === 'w' ? 'b' : 'w';
  const [imgError, setImgError] = useState(false);

  return (
    <div
      data-testid={`player-strip-${color}`}
      className={`flex items-center justify-between gap-3 px-3 py-2 rounded-2xl backdrop-blur-md transition-all duration-200 ${
        isActive
          ? 'bg-white/[0.11] border border-amber-300/50 shadow-[0_8px_24px_-12px_rgba(245,185,66,0.35),inset_0_1px_0_rgba(255,255,255,0.2)]'
          : 'bg-white/[0.05] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {avatarUrl && !imgError ? (
          <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 bg-slate-900 border border-white/15 shadow-inner">
            <img
              src={avatarUrl}
              alt={label}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover object-top"
            />
          </div>
        ) : playerAvatarId ? (
          <PlayerAvatar avatarId={playerAvatarId} size="sm" />
        ) : (
          <div
            className={`flex items-center justify-center w-10 h-10 rounded-xl shrink-0 border shadow-inner ${
              color === 'w'
                ? 'bg-white/15 border-white/25'
                : 'bg-slate-950/60 border-white/15'
            }`}
          >
            <ChessPieceSvg type="k" color={color} className="w-6 h-6" />
          </div>
        )}

        <div className="flex flex-col min-w-0 leading-tight">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-display font-bold text-sm sm:text-[15px] tracking-tight text-white whitespace-nowrap">
              {label}
            </span>

            {subtitle && (
              <span className="inline-flex rounded-full bg-white/10 border border-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-200 whitespace-nowrap tabular-nums">
                {subtitle}
              </span>
            )}

            {isWinner && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/35 px-2 py-0.5 text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                <Crown className="w-3 h-3" />
                {t('arena.wonBadge')}
              </span>
            )}

            {!isWinner && isInCheck && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-400/40 px-2 py-0.5 text-[11px] font-semibold text-rose-300 whitespace-nowrap">
                <AlertTriangle className="w-3 h-3" />
                {t('arena.check')}
              </span>
            )}

            {!isWinner && !isInCheck && isThinking && (
              <span
                data-testid="ai-thinking-indicator"
                className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-300/30 px-2 py-0.5 text-[11px] font-medium text-amber-300 whitespace-nowrap"
              >
                <Loader2 className="w-3 h-3 animate-spin" />
                {t('arena.aiThinking')}
              </span>
            )}

            {!isWinner && !isInCheck && !isThinking && isActive && (
              <span className="text-xs font-semibold text-amber-300 whitespace-nowrap">
                • {activeStatusText ?? t('arena.turnBadge')}
              </span>
            )}
          </div>

          {/* Captured pieces row & material advantage badge */}
          <div
            data-testid={`captured-pieces-${color}`}
            className="flex items-center gap-1.5 min-h-[22px] mt-1 overflow-hidden"
          >
            {capturedPieces.length === 0 ? (
              <span className="text-[11px] text-slate-400/90 whitespace-nowrap">
                {t('arena.noCaptures')}
              </span>
            ) : (
              <div className="inline-flex items-center -space-x-1 rounded-full bg-white/[0.06] border border-white/10 px-1.5 py-0.5 max-w-full overflow-hidden">
                {capturedPieces.map((pt, idx) => (
                  <span
                    key={`${pt}-${idx}`}
                    data-piece={pt}
                    className={`w-[18px] h-[18px] shrink-0 ${
                      capturedColor === 'b'
                        ? 'drop-shadow-[0_0_2px_rgba(226,232,240,0.65)]'
                        : 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]'
                    }`}
                  >
                    <ChessPieceSvg type={pt} color={capturedColor} className="w-full h-full" />
                  </span>
                ))}
              </div>
            )}
            {advantage > 0 && (
              <span
                data-testid={`material-adv-${color}`}
                className="inline-flex items-center rounded-full bg-amber-400/18 border border-amber-300/35 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300 tabular-nums whitespace-nowrap shrink-0"
              >
                +{advantage}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
