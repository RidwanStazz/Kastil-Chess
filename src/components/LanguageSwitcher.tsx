import { Globe } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export function LanguageSwitcher({ compact = false, className = '' }: LanguageSwitcherProps) {
  const { lang, setLang, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t('lang.ariaLabel')}
      data-testid="language-switcher"
      className={`inline-flex items-center gap-1 rounded-full backdrop-blur-md bg-white/[0.08] border border-white/15 p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] shrink-0 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center text-slate-300/80 ${
          compact ? 'pl-1.5 pr-0.5' : 'pl-2 pr-0.5'
        }`}
      >
        <Globe className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      </span>

      <button
        type="button"
        onClick={() => setLang('id')}
        aria-pressed={lang === 'id'}
        data-testid="lang-btn-id"
        className={`rounded-full font-display font-bold uppercase tracking-wide transition-all duration-200 active:scale-[0.98] cursor-pointer ${
          compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        } ${
          lang === 'id'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-200/85 hover:text-white hover:bg-white/10'
        }`}
      >
        ID
      </button>

      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        data-testid="lang-btn-en"
        className={`rounded-full font-display font-bold uppercase tracking-wide transition-all duration-200 active:scale-[0.98] cursor-pointer ${
          compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        } ${
          lang === 'en'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-200/85 hover:text-white hover:bg-white/10'
        }`}
      >
        EN
      </button>
    </div>
  );
}
