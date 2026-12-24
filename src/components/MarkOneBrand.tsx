import { useEffect, useId, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface MonogramProps {
  size?: 'xs' | 'md' | 'lg';
  className?: string;
}

export function MarkOneMonogram({ size = 'md', className = '' }: MonogramProps) {
  const uid = useId().replace(/:/g, '');
  const gradGold = `m1_gold_${uid}`;
  const gradGlow = `m1_glow_${uid}`;

  const dimClass =
    size === 'xs'
      ? 'w-4 h-4'
      : size === 'lg'
        ? 'w-14 h-14'
        : 'w-8 h-8';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`${dimClass} shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={gradGold} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="48%" stopColor="#F5B942" />
          <stop offset="100%" stopColor="#C87E15" />
        </linearGradient>
        <linearGradient id={gradGlow} x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="rgba(255,255,255,0.45)" />
          <stop offset="100%" stopColor="rgba(245,185,66,0.08)" />
        </linearGradient>
      </defs>

      {/* Precision octagon frame */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="15"
        fill="rgba(11,16,29,0.72)"
        stroke={`url(#${gradGold})`}
        strokeWidth="2.4"
      />
      <rect
        x="7.5"
        y="7.5"
        width="49"
        height="49"
        rx="12"
        stroke={`url(#${gradGlow})`}
        strokeWidth="1"
      />

      {/* Geometric 'M' */}
      <path
        d="M15 44V21.5C15 20.67 15.67 20 16.5 20H19.4C20.06 20 20.67 20.34 21.02 20.9L27.5 31.3L33.98 20.9C34.33 20.34 34.94 20 35.6 20H38.5C39.33 20 40 20.67 40 21.5V44H35.2V28.8L29.15 38.35C28.4 39.53 26.6 39.53 25.85 38.35L19.8 28.8V44H15Z"
        fill={`url(#${gradGold})`}
      />

      {/* Sharp architectural '1' */}
      <path
        d="M44.2 24.4L47.8 20H50.6V44H45.6V27.1L42.8 29.2L41.1 25.8L44.2 24.4Z"
        fill="#FFFBEB"
      />
      <rect x="42.4" y="41.4" width="10.4" height="2.6" rx="1.3" fill={`url(#${gradGold})`} />
    </svg>
  );
}

interface StudioSplashProps {
  onDone: () => void;
}

export function StudioSplash({ onDone }: StudioSplashProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const finishedRef = useRef(false);

  useEffect(() => {
    const dismissNow = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onDone();
    };

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 1150);

    const doneTimer = window.setTimeout(dismissNow, 1500);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  const handleTapSkip = () => {
    if (finishedRef.current) return;
    setFadingOut(true);
    window.setTimeout(() => {
      if (!finishedRef.current) {
        finishedRef.current = true;
        onDone();
      }
    }, 220);
  };

  return (
    <div
      role="status"
      aria-label="Mark One Studio Intro"
      data-testid="studio-splash"
      onClick={handleTapSkip}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#1a2234] via-[#111827] to-[#0b101d] px-6 select-none cursor-pointer transition-opacity duration-350 ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Ambient studio radial gold + slate glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] h-[340px] rounded-full bg-amber-400/12 blur-[100px]" />
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[240px] rounded-full bg-sky-400/10 blur-[110px]" />
      </div>

      <div className="relative z-10 flex flex-col items-center animate-modal-pop">
        <div className="flex items-center justify-center p-4 rounded-2xl backdrop-blur-xl bg-white/[0.08] border border-amber-300/35 shadow-[0_24px_60px_-14px_rgba(245,185,66,0.38),inset_0_1px_0_rgba(255,255,255,0.28)]">
          <MarkOneMonogram size="lg" className="drop-shadow-[0_6px_18px_rgba(245,185,66,0.35)]" />
        </div>

        <p className="mt-5 font-display font-bold tracking-[0.28em] text-xs uppercase text-amber-300/90 pl-[0.28em]">
          MARK ONE
        </p>
        <p className="mt-1.5 tracking-[0.22em] text-[10px] font-medium uppercase text-slate-300/65 pl-[0.22em]">
          ORIGINAL CREATION
        </p>
      </div>
    </div>
  );
}

interface MarkOneSignatureBadgeProps {
  onClick?: () => void;
}

export function MarkOneSignatureBadge({ onClick }: MarkOneSignatureBadgeProps) {
  const { t } = useLanguage();

  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="mark-one-signature-badge"
      aria-label={t('brand.badgeAria')}
      className="inline-flex items-center gap-2 rounded-full backdrop-blur-md bg-white/[0.06] hover:bg-white/[0.11] border border-white/12 hover:border-amber-300/35 px-3.5 py-1.5 text-[11px] font-medium text-slate-300/85 hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] transition-all duration-200 active:scale-[0.98] cursor-pointer"
    >
      <MarkOneMonogram size="xs" />
      <span className="whitespace-nowrap">
        Crafted by{' '}
        <span className="font-display font-bold tracking-wide text-amber-300/95">
          MARK ONE™
        </span>{' '}
        <span className="text-slate-400">• v1.0</span>
      </span>
    </button>
  );
}

interface AboutMarkOneModalProps {
  onClose: () => void;
  onSecretOpenServerSettings?: () => void;
}

export function AboutMarkOneModal({
  onClose,
  onSecretOpenServerSettings,
}: AboutMarkOneModalProps) {
  const { t } = useLanguage();
  const tapCountRef = useRef(0);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleVersionTap = () => {
    if (!onSecretOpenServerSettings) return;
    tapCountRef.current += 1;
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      resetTimerRef.current = null;
      onClose();
      onSecretOpenServerSettings();
      return;
    }
    resetTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
      resetTimerRef.current = null;
    }, 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t('brand.modalAria')}
      data-testid="about-mark-one-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl backdrop-blur-xl bg-[#162034]/94 border border-white/18 p-6 shadow-[0_32px_72px_-16px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.22)] text-center animate-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-end -mt-1 -mr-1">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('brand.closeAria')}
            className="flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 border border-white/12 text-slate-200 transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mx-auto flex items-center justify-center w-20 h-20 rounded-2xl backdrop-blur-xl bg-gradient-to-b from-white/14 to-white/[0.04] border border-amber-300/40 shadow-[0_18px_42px_-10px_rgba(245,185,66,0.42),inset_0_1px_0_rgba(255,255,255,0.25)]">
          <MarkOneMonogram size="lg" className="drop-shadow-[0_4px_14px_rgba(245,185,66,0.4)]" />
        </div>

        <h2 className="mt-4 font-display font-bold text-xl tracking-[0.22em] uppercase text-white pl-[0.22em]">
          MARK ONE
        </h2>
        <p className="mt-1 text-[10px] font-semibold tracking-[0.22em] uppercase text-amber-300/90">
          ORIGINAL CREATION
        </p>

        <p className="mt-3.5 text-sm text-slate-200/85 leading-relaxed">
          {t('brand.bio')}
        </p>

        <button
          type="button"
          onClick={handleVersionTap}
          data-testid="markone-version-tap"
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] border border-white/12 px-3.5 py-1 text-[11px] font-mono font-medium text-amber-200 select-none cursor-default"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>{t('brand.versionPill')}</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 rounded-full font-display font-bold text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_10px_24px_-8px_rgba(245,185,66,0.5)] transition-all duration-200 active:scale-[0.98] cursor-pointer"
        >
          {t('common.close')}
        </button>
      </div>
    </div>
  );
}

export function MarkOneWatermark() {
  return (
    <div
      data-testid="gameover-mark-one-watermark"
      className="mt-4 pt-3 border-t border-white/10 flex items-center justify-center gap-2 text-[10px] font-semibold tracking-[0.18em] uppercase text-slate-300/75"
    >
      <MarkOneMonogram size="xs" />
      <span>KASTIL CHESS • BY MARK ONE</span>
    </div>
  );
}
