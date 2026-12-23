import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Flame, Play, Sparkles, X, Zap } from 'lucide-react';
import { audioEngine } from '../game/audioEngine';
import { useCustomization } from '../game/CustomizationContext';
import { ImpactCanvasEngine } from '../game/impactCanvas';
import {
  BOARD_THEMES,
  CAPTURE_FX_OPTIONS,
  type BoardThemeConfig,
  type BoardThemeId,
  type CaptureFxId,
} from '../game/themeConfig';
import { useLanguage } from '../i18n/LanguageContext';
import type { TranslationKey } from '../i18n/types';
import { ChessPieceSvg } from './ChessPieceSvg';

function MiniBoardSwatch({ theme }: { theme: BoardThemeConfig }) {
  const squares = [true, false, false, true];
  return (
    <div
      className={`w-12 h-12 rounded-xl bg-gradient-to-b ${theme.frameGradientClass} p-[3px] border ${theme.frameBorderClass} shrink-0 shadow-inner`}
      aria-hidden="true"
    >
      <div className="w-full h-full grid grid-cols-2 grid-rows-2 rounded-[7px] overflow-hidden ring-1 ring-black/30">
        {squares.map((isLight, idx) => (
          <div
            key={idx}
            style={{
              backgroundColor: isLight ? theme.lightSquareBg : theme.darkSquareBg,
              backgroundImage: isLight ? theme.lightSquareGradient : theme.darkSquareGradient,
              boxShadow: theme.squareBorderShadow,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function FxIcon({ id, className }: { id: CaptureFxId; className?: string }) {
  if (id === 'cyber-lightning') return <Zap className={className} />;
  if (id === 'crimson-impact') return <Flame className={className} />;
  return <Sparkles className={className} />;
}

export function CustomizationSheet() {
  const { t } = useLanguage();
  const {
    boardTheme,
    boardThemeConfig,
    setBoardTheme,
    captureFx,
    setCaptureFx,
    isSheetOpen,
    closeSheet,
  } = useCustomization();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ImpactCanvasEngine | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [pulseCount, setPulseCount] = useState(0);
  const [isFlashing, setIsFlashing] = useState(false);
  const flashTimerRef = useRef<number | null>(null);

  // Close cleanly on Escape
  useEffect(() => {
    if (!isSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSheet();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSheetOpen, closeSheet]);

  // Mount dedicated Canvas 2D FX engine for the live preview stage
  useEffect(() => {
    if (!isSheetOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new ImpactCanvasEngine(canvas);
    engine.setFxStyle(captureFx);
    engineRef.current = engine;

    const ro = new ResizeObserver(() => engine.resize());
    ro.observe(canvas);

    return () => {
      ro.disconnect();
      engine.destroy();
      engineRef.current = null;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    };
  }, [isSheetOpen]);

  // Keep preview canvas style synced
  useEffect(() => {
    engineRef.current?.setFxStyle(captureFx);
  }, [captureFx]);

  const firePreviewFx = useCallback((styleOverride?: CaptureFxId) => {
    const activeStyle = styleOverride ?? captureFx;
    audioEngine.unlock();
    audioEngine.playCapture('critical', activeStyle);

    const engine = engineRef.current;
    if (engine) {
      engine.triggerCenteredPreview('critical', activeStyle);
    }

    setPulseCount((c) => c + 1);
    setIsFlashing(true);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setIsFlashing(false);
    }, 280);

    // Subtle micro-shake on the preview stage for tactile punch
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced && stageRef.current?.animate) {
      stageRef.current.animate(
        [
          { transform: 'translate3d(0,0,0)' },
          { transform: 'translate3d(-4px,2px,0)' },
          { transform: 'translate3d(4px,-2px,0)' },
          { transform: 'translate3d(-2px,-1px,0)' },
          { transform: 'translate3d(0,0,0)' },
        ],
        { duration: 240, easing: 'ease-out' }
      );
    }
  }, [captureFx]);

  const handleSelectBoardTheme = (id: BoardThemeId) => {
    audioEngine.playSelect();
    setBoardTheme(id);
  };

  const handleSelectCaptureFx = (id: CaptureFxId) => {
    setCaptureFx(id);
    firePreviewFx(id);
  };

  if (!isSheetOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-sheet-title"
      data-testid="customization-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[#070b14]/70 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeSheet();
      }}
    >
      <div className="relative w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] backdrop-blur-2xl bg-[#131b2e]/92 border-t sm:border border-white/15 shadow-[0_28px_72px_-16px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.2)] animate-modal-pop overflow-hidden">
        {/* iOS mobile grabber pill */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-2.5 sm:pt-4 pb-2.5 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2
              id="custom-sheet-title"
              className="font-display font-bold text-lg tracking-tight text-white"
            >
              {t('custom.title')}
            </h2>
            <p className="text-xs text-slate-300/80 mt-0.5 leading-snug">
              {t('custom.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={closeSheet}
            data-testid="close-customization-btn"
            aria-label={t('custom.closeAria')}
            className="flex items-center justify-center w-9 h-9 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 text-slate-200 transition-all duration-200 active:scale-[0.95] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 overflow-y-auto arena-scroll px-5 py-3.5 space-y-4 safe-area-bottom">
          {/* Section 1: 4 Board Themes */}
          <section aria-labelledby="board-theme-section-title">
            <div className="flex items-center justify-between mb-2">
              <h3
                id="board-theme-section-title"
                className="text-xs font-bold uppercase tracking-[0.14em] text-slate-300/90"
              >
                {t('custom.boardThemeSection')}
              </h3>
              <span className="text-[11px] font-medium text-amber-300/90">
                {t(`custom.theme.${boardTheme}.name` as TranslationKey)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {BOARD_THEMES.map((theme) => {
                const isSelected = boardTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    data-testid={`board-theme-option-${theme.id}`}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectBoardTheme(theme.id)}
                    className={`group flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                      isSelected
                        ? 'bg-amber-400/[0.1] border-amber-300/70 shadow-[0_6px_20px_-8px_rgba(245,185,66,0.45)]'
                        : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/12'
                    }`}
                  >
                    <MiniBoardSwatch theme={theme} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-sm font-bold text-white truncate">
                          {t(`custom.theme.${theme.id}.name` as TranslationKey)}
                        </span>
                        {isSelected && (
                          <span className="flex items-center justify-center w-5 h-5 rounded-full bg-amber-400 text-[#111827] shrink-0">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-300/75 leading-snug mt-0.5 line-clamp-2">
                        {t(`custom.theme.${theme.id}.desc` as TranslationKey)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Section 2: 3 Capture FX Options */}
          <section aria-labelledby="capture-fx-section-title">
            <div className="flex items-center justify-between mb-2">
              <h3
                id="capture-fx-section-title"
                className="text-xs font-bold uppercase tracking-[0.14em] text-slate-300/90"
              >
                {t('custom.captureFxSection')}
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {CAPTURE_FX_OPTIONS.map((fx) => {
                const isSelected = captureFx === fx.id;
                return (
                  <button
                    key={fx.id}
                    type="button"
                    data-testid={`capture-fx-option-${fx.id}`}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectCaptureFx(fx.id)}
                    className={`flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                      isSelected
                        ? `${fx.activeCardBorderClass} shadow-md`
                        : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/12'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br border shrink-0 ${fx.previewBadgeClass}`}
                    >
                      <FxIcon id={fx.id} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-white">
                        {t(`custom.fx.${fx.id}.name` as TranslationKey)}
                      </span>
                      <p className="text-[11px] text-slate-300/75 leading-snug mt-0.5">
                        {t(`custom.fx.${fx.id}.desc` as TranslationKey)}
                      </p>
                    </div>
                    <span
                      className={`flex items-center justify-center w-5 h-5 rounded-full border shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-white text-[#111827] border-white'
                          : 'border-white/25 bg-transparent'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Live FX Preview Mini Arena */}
          <div className="rounded-2xl bg-white/[0.04] border border-white/12 p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">
                  {t('custom.previewStageLabel')}
                </p>
                <p className="text-[10px] text-slate-400 leading-snug">
                  {t('custom.previewStageHint')}
                </p>
              </div>
              <button
                type="button"
                data-testid="preview-fx-btn"
                onClick={() => firePreviewFx()}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 hover:from-amber-200 hover:to-amber-400 text-[#111827] font-bold text-xs px-3.5 py-2 shadow-[0_6px_16px_-6px_rgba(245,185,66,0.7)] transition-all duration-200 active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {t('custom.previewFxBtn')}
              </button>
            </div>

            <div
              ref={stageRef}
              className={`relative w-full h-28 sm:h-32 rounded-2xl bg-gradient-to-b ${boardThemeConfig.frameGradientClass} p-[5px] border ${boardThemeConfig.frameBorderClass} overflow-hidden`}
            >
              <div className="relative w-full h-full rounded-[11px] overflow-hidden grid grid-cols-6 grid-rows-2">
                {Array.from({ length: 12 }).map((_, idx) => {
                  const r = Math.floor(idx / 6);
                  const c = idx % 6;
                  const isLight = (r + c) % 2 === 0;
                  return (
                    <div
                      key={idx}
                      style={{
                        backgroundColor: isLight
                          ? boardThemeConfig.lightSquareBg
                          : boardThemeConfig.darkSquareBg,
                        backgroundImage: isLight
                          ? boardThemeConfig.lightSquareGradient
                          : boardThemeConfig.darkSquareGradient,
                        boxShadow: boardThemeConfig.squareBorderShadow,
                      }}
                    />
                  );
                })}

                {/* Center target piece */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
                  <div
                    key={pulseCount}
                    className={`w-16 h-16 flex items-center justify-center ${
                      isFlashing ? 'animate-piece-impact' : ''
                    }`}
                  >
                    <ChessPieceSvg
                      type="q"
                      color="w"
                      className="w-full h-full piece-shadow-white"
                    />
                  </div>
                </div>

                {/* Real ImpactCanvasEngine overlay */}
                <canvas
                  ref={canvasRef}
                  data-testid="fx-preview-canvas"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 w-full h-full"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
