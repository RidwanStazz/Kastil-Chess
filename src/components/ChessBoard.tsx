import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { squareToGrid } from '../game/chessRules';
import { useCustomization } from '../game/CustomizationContext';
import { ImpactCanvasEngine } from '../game/impactCanvas';
import type { ImpactTriggerPayload } from '../hooks/useChessGame';
import { useLanguage } from '../i18n/LanguageContext';
import type { TranslationKey } from '../i18n/types';
import type {
  ActiveSlideAnimation,
  BoardCell,
  LastMoveInfo,
  LegalTarget,
  PieceColor,
  PieceType,
} from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

interface ChessBoardProps {
  cells: BoardCell[];
  flipped: boolean;
  selectedSquare: string | null;
  legalTargets: LegalTarget[];
  lastMove: LastMoveInfo | null;
  checkKingSquare: string | null;
  activeSlide: ActiveSlideAnimation | null;
  impactFlashSquare: string | null;
  impactEvent: ImpactTriggerPayload | null;
  hintSquares?: { from?: string; to?: string } | null;
  interactive: boolean;
  onSquareClick: (square: string) => void;
}

interface SlidingPieceViewProps {
  from: string;
  to: string;
  flipped: boolean;
  durationMs: number;
  isCapture: boolean;
  pieceType: PieceType;
  pieceColor: PieceColor;
}

function SlidingPieceLayer({
  from,
  to,
  flipped,
  durationMs,
  isCapture,
  pieceType,
  pieceColor,
}: SlidingPieceViewProps) {
  const src = squareToGrid(from, flipped);
  const dst = squareToGrid(to, flipped);
  const [arrived, setArrived] = useState(false);

  useEffect(() => {
    const raf1 = requestAnimationFrame(() => {
      setArrived(true);
    });
    return () => cancelAnimationFrame(raf1);
  }, []);

  const currentCol = arrived ? dst.col : src.col;
  const currentRow = arrived ? dst.row : src.row;

  // Capture moves lunge faster with sharp aggressive easing
  const easing = isCapture
    ? 'cubic-bezier(0.22, 1, 0.36, 1)'
    : 'cubic-bezier(0.25, 0.9, 0.3, 1)';

  return (
    <div
      className="pointer-events-none absolute top-0 left-0 z-20 flex items-center justify-center will-change-transform"
      style={{
        width: '12.5%',
        height: '12.5%',
        transform: `translate3d(${currentCol * 100}%, ${currentRow * 100}%, 0) scale(${
          isCapture && arrived ? 1.08 : 1
        })`,
        transition: arrived
          ? `transform ${durationMs}ms ${easing}`
          : 'none',
      }}
    >
      <ChessPieceSvg
        type={pieceType}
        color={pieceColor}
        className={`w-[86%] h-[86%] ${
          pieceColor === 'w' ? 'piece-shadow-white' : 'piece-shadow-black'
        }`}
      />
    </div>
  );
}

function ChessBoardBase({
  cells,
  flipped,
  selectedSquare,
  legalTargets,
  lastMove,
  checkKingSquare,
  activeSlide,
  impactFlashSquare,
  impactEvent,
  hintSquares = null,
  interactive,
  onSquareClick,
}: ChessBoardProps) {
  const { t } = useLanguage();
  const { boardTheme, boardThemeConfig, captureFx } = useCustomization();
  const shakeWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ImpactCanvasEngine | null>(null);
  const shakeRafRef = useRef<number | null>(null);
  const traumaRef = useRef(0);
  const maxShakeRef = useRef(6);
  const lastImpactIdRef = useRef<number>(0);

  // Build quick lookup map for legal targets
  const legalMap = useMemo(() => {
    const map = new Map<string, LegalTarget>();
    for (const target of legalTargets) map.set(target.to, target);
    return map;
  }, [legalTargets]);

  // Mount Canvas 2D impact engine once & sync via ResizeObserver
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new ImpactCanvasEngine(canvas);
    engine.setFxStyle(captureFx);
    engineRef.current = engine;

    const ro = new ResizeObserver(() => {
      engine.resize();
    });
    ro.observe(canvas);

    return () => {
      ro.disconnect();
      engine.destroy();
      engineRef.current = null;
      if (shakeRafRef.current !== null) {
        cancelAnimationFrame(shakeRafRef.current);
      }
    };
  }, []);

  // Sync selected capture FX style live without resetting board or game state
  useEffect(() => {
    engineRef.current?.setFxStyle(captureFx);
  }, [captureFx]);

  // Trigger canvas FX + decaying trauma screen-shake
  useEffect(() => {
    if (!impactEvent || impactEvent.id === lastImpactIdRef.current) return;
    lastImpactIdRef.current = impactEvent.id;

    const engine = engineRef.current;
    if (engine) {
      if (impactEvent.kind === 'capture' && impactEvent.tier) {
        engine.triggerCaptureImpact(
          impactEvent.col,
          impactEvent.row,
          impactEvent.tier,
          impactEvent.directionAngle,
          captureFx
        );
      } else if (impactEvent.kind === 'check') {
        engine.triggerCheckPulse(impactEvent.col, impactEvent.row);
      } else if (impactEvent.kind === 'checkmate') {
        engine.triggerCheckmateBurst(impactEvent.col, impactEvent.row);
      }
    }

    const shakePower = impactEvent.shakeIntensity ?? 0;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (shakePower > 0 && !prefersReduced) {
      traumaRef.current = Math.min(1, traumaRef.current + 0.85);
      maxShakeRef.current = Math.max(maxShakeRef.current, shakePower);

      const startShake = () => {
        if (shakeRafRef.current !== null) return;
        let lastTs = performance.now();

        const step = (now: number) => {
          const dt = Math.min((now - lastTs) / 1000, 0.05);
          lastTs = now;
          traumaRef.current = Math.max(0, traumaRef.current - dt * 3.8);

          const el = shakeWrapRef.current;
          if (el) {
            if (traumaRef.current <= 0.005) {
              el.style.transform = 'translate3d(0px, 0px, 0px) rotate(0deg)';
              maxShakeRef.current = 0;
              shakeRafRef.current = null;
              return;
            }
            const mag = traumaRef.current * traumaRef.current * maxShakeRef.current;
            const ox = (Math.random() * 2 - 1) * mag;
            const oy = (Math.random() * 2 - 1) * mag;
            const rot = (Math.random() * 2 - 1) * (mag * 0.055);
            el.style.transform = `translate3d(${ox.toFixed(2)}px, ${oy.toFixed(2)}px, 0px) rotate(${rot.toFixed(2)}deg)`;
          }

          shakeRafRef.current = requestAnimationFrame(step);
        };

        shakeRafRef.current = requestAnimationFrame(step);
      };

      startShake();
    }
  }, [impactEvent]);

  // Clear particles when game resets (null impactEvent)
  useEffect(() => {
    if (impactEvent === null) {
      engineRef.current?.clear();
      if (shakeWrapRef.current) {
        shakeWrapRef.current.style.transform = 'translate3d(0px, 0px, 0px) rotate(0deg)';
      }
    }
  }, [impactEvent]);

  return (
    <div
      ref={shakeWrapRef}
      className="relative w-full aspect-square will-change-transform select-none"
      data-testid="chess-board-container"
      data-board-theme={boardTheme}
      data-capture-fx={captureFx}
    >
      {/* Sculpted themed board frame */}
      <div
        className={`absolute inset-0 rounded-[20px] bg-gradient-to-b ${boardThemeConfig.frameGradientClass} p-[6px] sm:p-[9px] border ${boardThemeConfig.frameBorderClass} board-frame-shadow transition-colors duration-300`}
      >
        <div
          className={`relative w-full h-full rounded-[12px] overflow-hidden ring-1 ${boardThemeConfig.innerRingClass}`}
        >
          {/* 8x8 accessible button grid */}
          <div
            className="grid grid-cols-8 grid-rows-8 w-full h-full"
            role="grid"
            aria-label={t('board.ariaLabel')}
            data-testid="chess-board-grid"
          >
            {cells.map((cell, index) => {
              const row = Math.floor(index / 8);
              const col = index % 8;
              const isSelected = selectedSquare === cell.square;
              const legal = legalMap.get(cell.square);
              const isLastFrom = lastMove?.from === cell.square;
              const isLastTo = lastMove?.to === cell.square;
              const isCheckKing = checkKingSquare === cell.square;
              const isImpactFlashing = impactFlashSquare === cell.square;
              const isHintFrom = hintSquares?.from === cell.square;
              const isHintTo = hintSquares?.to === cell.square;

              // Hide static piece while it's actively sliding via overlay
              const hiddenForSlide =
                activeSlide &&
                (activeSlide.to === cell.square ||
                  activeSlide.secondary?.to === cell.square);

              const coordColor = cell.isLight
                ? boardThemeConfig.coordLight
                : boardThemeConfig.coordDark;
              const showRankLabel = col === 0;
              const showFileLabel = row === 7;

              const pieceDesc = cell.piece
                ? `${t(cell.piece.color === 'w' ? 'common.white' : 'common.black')} ${t(
                    `piece.${cell.piece.type}` as TranslationKey
                  )}`
                : t('board.empty');
              const statusSuffix = legal
                ? legal.isCapture
                  ? t('board.capturable')
                  : t('board.legalMove')
                : '';

              return (
                <button
                  key={cell.square}
                  type="button"
                  role="gridcell"
                  data-square={cell.square}
                  aria-label={`${cell.square} ${pieceDesc}${statusSuffix}`}
                  disabled={!interactive}
                  onClick={() => onSquareClick(cell.square)}
                  style={{
                    backgroundColor: cell.isLight
                      ? boardThemeConfig.lightSquareBg
                      : boardThemeConfig.darkSquareBg,
                    backgroundImage: cell.isLight
                      ? boardThemeConfig.lightSquareGradient
                      : boardThemeConfig.darkSquareGradient,
                    boxShadow: boardThemeConfig.squareBorderShadow,
                    ['--tw-ring-color' as string]: boardThemeConfig.focusRingColor,
                  }}
                  className={`relative flex items-center justify-center w-full h-full p-0 m-0 border-0 outline-none focus-visible:z-30 focus-visible:ring-2 focus-visible:ring-inset transition-colors duration-200 ${
                    interactive ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  {/* Last move subtle warm highlight */}
                  {(isLastFrom || isLastTo) && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        backgroundColor: isLastTo
                          ? boardThemeConfig.lastMoveToBg
                          : boardThemeConfig.lastMoveFromBg,
                      }}
                    />
                  )}

                  {/* Active selected square highlight */}
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        backgroundColor: boardThemeConfig.selectedBg,
                        boxShadow: `inset 0 0 0 2px ${boardThemeConfig.selectedRingColor}`,
                      }}
                    />
                  )}

                  {/* Puzzle Hint pulsing golden highlight */}
                  {(isHintFrom || isHintTo) && (
                    <span
                      aria-hidden="true"
                      data-hint-square={isHintTo ? 'to' : 'from'}
                      className={`pointer-events-none absolute inset-0 z-10 animate-hint-pulse ${
                        isHintTo
                          ? 'bg-amber-300/38 ring-2 ring-inset ring-amber-200'
                          : 'bg-amber-400/35 ring-[3px] ring-inset ring-amber-300'
                      }`}
                    />
                  )}

                  {/* King in Check crimson radial aura */}
                  {isCheckKing && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 animate-check-aura"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(224,79,95,0.92) 0%, rgba(224,79,95,0.52) 52%, rgba(224,79,95,0) 78%)',
                      }}
                    />
                  )}

                  {/* Embedded board coordinate notation */}
                  {showRankLabel && (
                    <span
                      aria-hidden="true"
                      style={{ color: coordColor }}
                      className="pointer-events-none absolute top-[2px] left-[3px] text-[9px] sm:text-[10px] font-mono font-semibold leading-none"
                    >
                      {cell.rank}
                    </span>
                  )}
                  {showFileLabel && (
                    <span
                      aria-hidden="true"
                      style={{ color: coordColor }}
                      className="pointer-events-none absolute bottom-[2px] right-[3px] text-[9px] sm:text-[10px] font-mono font-semibold leading-none"
                    >
                      {cell.file}
                    </span>
                  )}

                  {/* Static chess piece */}
                  {cell.piece && !hiddenForSlide && (
                    <span
                      className={`relative z-10 flex items-center justify-center w-[80%] h-[80%] sm:w-[86%] sm:h-[86%] pointer-events-none ${
                        isImpactFlashing ? 'animate-piece-impact' : ''
                      }`}
                    >
                      <ChessPieceSvg
                        type={cell.piece.type}
                        color={cell.piece.color}
                        className={`w-full h-full ${
                          cell.piece.color === 'w' ? 'piece-shadow-white' : 'piece-shadow-black'
                        }`}
                      />
                    </span>
                  )}

                  {/* Legal move quiet dot */}
                  {legal && !legal.isCapture && (
                    <span
                      aria-hidden="true"
                      style={{
                        backgroundColor: boardThemeConfig.quietDotBg,
                        boxShadow: `0 0 0 1px ${boardThemeConfig.quietDotRing}`,
                      }}
                      className="pointer-events-none absolute z-20 w-[28%] h-[28%] rounded-full"
                    />
                  )}

                  {/* Legal capture target ring */}
                  {legal && legal.isCapture && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[5%] z-20 rounded-full border-[3.5px] sm:border-[4px] border-[#E04F5F]/85 shadow-[0_0_0_1px_rgba(0,0,0,0.28)]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Shattering victim piece overlay during capture */}
          {activeSlide?.victim && (() => {
            const vg = squareToGrid(activeSlide.victim.square, flipped);
            return (
              <div
                key={`victim-${activeSlide.id}`}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 z-10 flex items-center justify-center"
                style={{
                  width: '12.5%',
                  height: '12.5%',
                  transform: `translate3d(${vg.col * 100}%, ${vg.row * 100}%, 0)`,
                }}
              >
                <div className="w-[86%] h-[86%] animate-victim-shatter">
                  <ChessPieceSvg
                    type={activeSlide.victim.piece.type}
                    color={activeSlide.victim.piece.color}
                    className="w-full h-full"
                  />
                </div>
              </div>
            );
          })()}

          {/* Primary smooth sliding / capture lunge piece */}
          {activeSlide && (
            <SlidingPieceLayer
              key={`slide-${activeSlide.id}`}
              from={activeSlide.from}
              to={activeSlide.to}
              flipped={flipped}
              durationMs={activeSlide.durationMs}
              isCapture={activeSlide.isCapture}
              pieceType={activeSlide.piece.type}
              pieceColor={activeSlide.piece.color}
            />
          )}

          {/* Castling secondary rook slide */}
          {activeSlide?.secondary && (
            <SlidingPieceLayer
              key={`slide-rook-${activeSlide.id}`}
              from={activeSlide.secondary.from}
              to={activeSlide.secondary.to}
              flipped={flipped}
              durationMs={210}
              isCapture={false}
              pieceType={activeSlide.secondary.piece.type}
              pieceColor={activeSlide.secondary.piece.color}
            />
          )}
        </div>

        {/* HTML5 Canvas 2D Battle Impact Overlay (lifted above clip frame for edge bursts) */}
        <div className="pointer-events-none absolute inset-[6px] sm:inset-[9px] z-30">
          <canvas
            ref={canvasRef}
            data-testid="impact-canvas"
            aria-hidden="true"
            className="w-full h-full"
          />
        </div>
      </div>
    </div>
  );
}

export const ChessBoard = memo(ChessBoardBase);
