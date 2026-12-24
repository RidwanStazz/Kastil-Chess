import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../i18n/LanguageContext';

interface PWAInstallBannerProps {
  iosGuideOpen?: boolean;
  onIosGuideOpenChange?: (open: boolean) => void;
}

export function PWAInstallBanner({
  iosGuideOpen,
  onIosGuideOpenChange,
}: PWAInstallBannerProps = {}) {
  const { installMode, promptNativeInstall } = usePWAInstall();
  const [internalShowIOSGuide, setInternalShowIOSGuide] = useState(false);
  const { t } = useLanguage();

  const showIOSGuide = iosGuideOpen !== undefined ? iosGuideOpen : internalShowIOSGuide;
  const setShowIOSGuide = (next: boolean) => {
    if (onIosGuideOpenChange) {
      onIosGuideOpenChange(next);
    }
    setInternalShowIOSGuide(next);
  };

  if (installMode === 'hidden') {
    return null;
  }

  const handleInstallClick = () => {
    if (installMode === 'native-prompt') {
      void promptNativeInstall();
      return;
    }
    if (installMode === 'ios-guide') {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <div
        data-testid="pwa-install-banner"
        className="w-full mt-2 md:mt-3.5 flex items-center justify-between gap-2.5 md:gap-3 px-3 py-2 md:px-4 md:py-3 rounded-2xl md:rounded-3xl backdrop-blur-md bg-white/[0.07] border border-amber-300/30 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.16)]"
      >
        <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
          <img
            src="/icon-192.png"
            alt={t('pwa.iconAlt')}
            className="w-8 h-8 md:w-10 md:h-10 rounded-xl md:rounded-2xl border border-amber-300/35 shadow-sm shrink-0 object-cover"
          />
          <div className="min-w-0">
            <p className="text-xs md:text-sm font-bold text-white truncate">
              {t('pwa.title')}
            </p>
            <p className="text-[10px] md:text-xs text-slate-300/80 truncate">
              {t('pwa.subtitle')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleInstallClick}
          data-testid="pwa-install-btn"
          className="inline-flex items-center gap-1 md:gap-1.5 px-3 py-1.5 md:px-4 md:py-2 rounded-full font-display font-bold text-[11px] md:text-xs bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_8px_20px_-6px_rgba(245,185,66,0.55)] transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer shrink-0"
        >
          <Download className="w-3 h-3 md:w-3.5 md:h-3.5" />
          <span>{t('pwa.installBtn')}</span>
        </button>
      </div>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={t('pwa.iosModalAria')}
          data-testid="ios-install-guide-modal"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl backdrop-blur-xl bg-[#162034]/94 border border-white/18 p-5 sm:p-6 shadow-[0_32px_72px_-16px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.22)] animate-modal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-2xl bg-amber-400/18 border border-amber-300/35 text-amber-300 shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base text-white tracking-tight">
                    {t('pwa.iosTitle')}
                  </h2>
                  <p className="text-xs text-slate-300/75">
                    {t('pwa.iosSubtitle')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={t('pwa.iosCloseAria')}
                className="flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 border border-white/12 text-slate-200 transition-all cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 space-y-3 text-sm text-slate-100">
              <p className="leading-relaxed">
                {t('pwa.iosStepPrefix')}{' '}
                <strong className="text-amber-300">{t('pwa.iosShareWord')}</strong>{' '}
                {t('pwa.iosShareHint')} <span aria-hidden="true">→</span>{' '}
                {t('pwa.iosChooseWord')}{' '}
                <strong className="text-white">&apos;{t('pwa.iosAddHomeWord')}&apos;</strong>.
              </p>

              <div className="flex items-center justify-center gap-3 pt-1 text-xs text-slate-300/85">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/12 px-2.5 py-1.5">
                  <Share className="w-4 h-4 text-sky-300" />
                  <span>{t('pwa.iosShareWord')}</span>
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  →
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/12 px-2.5 py-1.5">
                  <PlusSquare className="w-4 h-4 text-amber-300" />
                  <span>{t('pwa.iosAddHomeWord')}</span>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full py-2.5 rounded-full font-display font-bold text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 transition-all active:scale-[0.98] cursor-pointer"
            >
              {t('pwa.iosUnderstand')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
