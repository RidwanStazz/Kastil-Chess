import { memo } from 'react';
import type { PieceColor, PieceType } from '../types/chess';

interface ChessPieceSvgProps {
  type: PieceType;
  color: PieceColor;
  className?: string;
}

/**
 * Custom Staunton-inspired tournament vector chess pieces.
 * High-contrast dark outer silhouette + interior bevel details for razor-sharp
 * 60 FPS retina rendering across desktop and Capacitor mobile WebViews.
 */
function ChessPieceSvgBase({ type, color, className = 'w-full h-full' }: ChessPieceSvgProps) {
  const isWhite = color === 'w';
  const fill = isWhite ? '#F7F1E3' : '#1E252F';
  const shade = isWhite ? '#DDD1B8' : '#11161D';
  const stroke = isWhite ? '#1D2229' : '#0B0F14';
  const detail = isWhite ? '#2C343F' : '#8FA0B5';
  const highlight = isWhite ? '#FFFFFF' : '#58687C';

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      {type === 'p' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
            fill={fill}
          />
          {/* Subtle shadow side bevel */}
          <path
            d="M22.5 9.8c1.8 0 3.2 1.45 3.2 3.2 0 .8-.25 1.5-.68 2.1 1.8 1.05 3.03 3 3.03 5.25 0 1.9-.85 3.55-2.2 4.68 2.85 1 6.7 5.15 7.05 12.67h-4.4c-.3-6.2-2.9-10.3-5.9-11.8l-.1-16.1z"
            fill={shade}
            stroke="none"
            opacity="0.55"
          />
          {/* Base collar */}
          <path d="M13 36.2c5.8-1 13.2-1 19 0" fill="none" stroke={detail} strokeWidth="1.2" opacity="0.7" />
          {/* Specular highlight */}
          <path d="M20.3 11.4a2.3 2.3 0 0 0-.9 2.4" fill="none" stroke={highlight} strokeWidth="1.3" opacity="0.75" />
          <path d="M18.6 18.2c-.8 1-1.2 2.1-1.1 3.3" fill="none" stroke={highlight} strokeWidth="1.2" opacity="0.6" />
        </g>
      )}

      {type === 'r' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" fill={fill} />
          <path d="M34 14l-3 3H14l-3-3" fill={fill} />
          <path d="M31 17v12.5H14V17" fill={fill} />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" fill={fill} />
          {/* Right side shading */}
          <path d="M25.5 17.5H30V29h-4.5V17.5z" fill={shade} stroke="none" opacity="0.55" />
          <path d="M11 14h23" fill="none" stroke={detail} strokeWidth="1.3" />
          <path d="M14 17h17M14 29.5h17M12 32h21M12 36h21" fill="none" stroke={detail} strokeWidth="1.15" opacity="0.85" />
          {/* Vertical brick highlight */}
          <path d="M16.5 19.5v7.5" fill="none" stroke={highlight} strokeWidth="1.3" opacity="0.65" />
        </g>
      )}

      {type === 'n' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {/* Neck & mane */}
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill={fill} />
          {/* Head */}
          <path
            d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
            fill={fill}
          />
          {/* Sculpted mane shadow */}
          <path
            d="M24.6 10.6c7.6 1.5 12.2 8.2 11.9 27h-4.7c-.2-14.2-4.2-21-7.2-27z"
            fill={shade}
            stroke="none"
            opacity="0.55"
          />
          {/* Outer mane ridge highlight */}
          <path d="M24.55 10.4L24.1 11.85l.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z" fill={detail} stroke="none" opacity="0.7" />
          {/* Eye & nostril */}
          <circle cx="9.2" cy="25.6" r="0.8" fill={isWhite ? stroke : '#D8E3F0'} stroke="none" />
          <path d="M15 15.5a0.5 1.4 30 1 1-.87-.5 0.5 1.4 30 1 1 .87.5z" fill={isWhite ? stroke : '#D8E3F0'} stroke="none" />
          {/* Cheek rim highlight */}
          <path d="M10.5 21.5c1.5-2.6 3.8-4.8 5.2-6" fill="none" stroke={highlight} strokeWidth="1.2" opacity="0.6" />
        </g>
      )}

      {type === 'b' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" fill={fill} />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" fill={fill} />
          <circle cx="22.5" cy="8" r="2.5" fill={fill} />
          {/* Shading */}
          <path d="M22.5 11.4c6.8 3.2 7.5 11.2 3.8 13.6h-3.8V11.4z" fill={shade} stroke="none" opacity="0.45" />
          {/* Mitre cross & collars */}
          <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" fill="none" stroke={detail} strokeWidth="1.5" />
          <path d="M17.8 15.6c-1.4 2.1-1.8 4.4-1.2 6.8" fill="none" stroke={highlight} strokeWidth="1.2" opacity="0.65" />
        </g>
      )}

      {type === 'q' && (
        <g stroke={stroke} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" fill={fill} />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" fill={fill} />
          {/* Jewels */}
          <circle cx="6" cy="12" r="2" fill={fill} />
          <circle cx="14" cy="9" r="2" fill={fill} />
          <circle cx="22.5" cy="8" r="2" fill={fill} />
          <circle cx="31" cy="9" r="2" fill={fill} />
          <circle cx="39" cy="12" r="2" fill={fill} />
          {/* Band lines */}
          <path d="M11 30c3.5-1 18.5-1 23 0M12 33.5c6-1 15-1 21 0M11.5 36.5c6.5-1 15.5-1 22 0" fill="none" stroke={detail} strokeWidth="1.2" opacity="0.88" />
          <path d="M11.5 25c6.5-1 15.5-1 22 0" fill="none" stroke={highlight} strokeWidth="1.2" opacity="0.5" />
        </g>
      )}

      {type === 'k' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {/* Cross */}
          <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={isWhite ? stroke : '#C8D3E2'} strokeWidth="2.1" />
          {/* Top orb/neck */}
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill={fill} />
          {/* Crown arches */}
          <path d="M12.5 37c5.5 3.5 14.5 3.5 20 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-2.5-7.5-12-10.5-16-4-3 6 6 10.5 6 10.5v7" fill={fill} />
          {/* Right side shading */}
          <path d="M22.5 24c4.2-6 11-8 14.2-3 2.1 4-3.8 7.6-5.2 8.8v6.2c-2.5 1.4-5.7 2-9 2V24z" fill={shade} stroke="none" opacity="0.45" />
          {/* Decorative crown bands */}
          <path d="M12.5 30c5.5-3 14.5-3 20 0m-20 3.5c5.5-3 14.5-3 20 0m-20 3.5c5.5-3 14.5-3 20 0" fill="none" stroke={detail} strokeWidth="1.3" />
          <path d="M11 20.5c2.2-2.6 5.2-3.4 7.6-1.8" fill="none" stroke={highlight} strokeWidth="1.2" opacity="0.55" />
        </g>
      )}
    </svg>
  );
}

export const ChessPieceSvg = memo(ChessPieceSvgBase);
