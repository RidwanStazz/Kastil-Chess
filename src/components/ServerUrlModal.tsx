import { useState, type FormEvent } from 'react';
import { Check, Globe, RotateCcw, Server, X } from 'lucide-react';
import { getApiBaseUrl, setApiBaseUrl, validateServerUrl } from '../config/api';
import { translateServiceMessage } from '../i18n/i18nLogic';
import { useLanguage } from '../i18n/LanguageContext';

interface ServerUrlModalProps {
  onClose: () => void;
  onSaved: (normalizedUrl: string) => void;
}

export function ServerUrlModal({ onClose, onSaved }: ServerUrlModalProps) {
  const { lang, t } = useLanguage();
  const [urlInput, setUrlInput] = useState(() => getApiBaseUrl());
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const err = validateServerUrl(urlInput);
    if (err) {
      setError(err);
      return;
    }
    const saved = setApiBaseUrl(urlInput);
    onSaved(saved);
    onClose();
  };

  const handleReset = () => {
    const saved = setApiBaseUrl('');
    setUrlInput('');
    setError(null);
    onSaved(saved);
    onClose();
  };

  const localizedError = translateServiceMessage(lang, error);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t('server.ariaLabel')}
      data-testid="server-url-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl backdrop-blur-xl bg-[#162034]/92 border border-white/18 p-5 sm:p-6 shadow-[0_32px_72px_-16px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.22)] animate-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-11 h-11 rounded-2xl bg-sky-500/18 border border-sky-300/30 text-sky-200">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-white tracking-tight">
                {t('server.title')}
              </h2>
              <p className="text-xs text-slate-300/80">{t('server.subtitle')}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('server.closeAria')}
            className="flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 transition-all active:scale-[0.98] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="custom-server-url"
              className="block text-xs font-medium text-slate-300/90 mb-1.5 ml-1"
            >
              {t('server.label')}
            </label>
            <div className="relative">
              <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                id="custom-server-url"
                type="text"
                placeholder={t('server.placeholder')}
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-2xl bg-white/[0.07] border border-white/15 focus:border-amber-300/70 focus:outline-none pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-400/70 transition-colors"
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5 ml-1 leading-relaxed">
              {t('server.helperBefore')}{' '}
              <span className="font-mono text-slate-300">https://nama-app.pages.dev</span>.
            </p>
          </div>

          {localizedError && (
            <p
              role="alert"
              className="rounded-2xl bg-rose-500/18 border border-rose-400/35 px-3.5 py-2 text-xs font-medium text-rose-200"
            >
              {localizedError}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 transition-all active:scale-[0.98] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('server.defaultBtn')}</span>
            </button>
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full font-display font-bold text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_8px_22px_-8px_rgba(245,185,66,0.55)] transition-all active:scale-[0.98] cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{t('server.saveBtn')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
