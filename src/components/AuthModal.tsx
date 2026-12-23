import { useState, type FormEvent } from 'react';
import { Loader2, ShieldCheck, Sparkles, UserCheck, UserPlus, X } from 'lucide-react';
import { translateServiceMessage } from '../i18n/i18nLogic';
import { useLanguage } from '../i18n/LanguageContext';
import type { AuthModalMode, ConnectionMode, PlayerProfile } from '../types/account';
import { PlayerAvatar } from './PlayerAvatar';

interface AuthModalProps {
  initialMode?: AuthModalMode;
  connectionMode: ConnectionMode;
  guestProfile?: PlayerProfile | null;
  onClose: () => void;
  onLogin: (username: string, password: string) => Promise<string | null>;
  onRegister: (username: string, displayName: string, password: string) => Promise<string | null>;
  onGuest: () => Promise<string | null>;
  onUpgradeGuest: (
    username: string,
    displayName: string,
    password: string
  ) => Promise<string | null>;
}

export function AuthModal({
  initialMode = 'login',
  connectionMode,
  guestProfile,
  onClose,
  onLogin,
  onRegister,
  onGuest,
  onUpgradeGuest,
}: AuthModalProps) {
  const { lang, t } = useLanguage();
  const isUpgrade = initialMode === 'upgrade' && Boolean(guestProfile?.isGuest);
  const [tab, setTab] = useState<'login' | 'register'>(
    initialMode === 'register' ? 'register' : 'login'
  );
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState(
    isUpgrade && guestProfile ? guestProfile.displayName : ''
  );
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      let errMsg: string | null = null;
      if (isUpgrade) {
        errMsg = await onUpgradeGuest(username, displayName, password);
      } else if (tab === 'register') {
        errMsg = await onRegister(username, displayName, password);
      } else {
        errMsg = await onLogin(username, password);
      }
      if (errMsg) {
        setError(errMsg);
      } else {
        onClose();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGuestClick = async () => {
    setError(null);
    setLoading(true);
    try {
      const errMsg = await onGuest();
      if (errMsg) {
        setError(errMsg);
      } else {
        onClose();
      }
    } finally {
      setLoading(false);
    }
  };

  const localizedError = translateServiceMessage(lang, error);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={
        isUpgrade
          ? t('auth.upgradeTitle')
          : tab === 'register'
            ? t('auth.registerTitle')
            : t('auth.loginAria')
      }
      data-testid="auth-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl backdrop-blur-xl bg-[#162034]/92 border border-white/18 p-5 sm:p-6 shadow-[0_32px_72px_-16px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.22)] animate-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {isUpgrade && guestProfile ? (
              <PlayerAvatar avatarId={guestProfile.avatarId} size="md" selected />
            ) : (
              <div className="flex items-center justify-center w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400/28 to-amber-500/10 border border-amber-300/35 text-amber-300">
                {isUpgrade ? (
                  <Sparkles className="w-5 h-5" />
                ) : tab === 'register' ? (
                  <UserPlus className="w-5 h-5" />
                ) : (
                  <UserCheck className="w-5 h-5" />
                )}
              </div>
            )}
            <div>
              <h2 className="font-display font-bold text-xl text-white tracking-tight leading-tight">
                {isUpgrade
                  ? t('auth.upgradeTitle')
                  : tab === 'register'
                    ? t('auth.registerTitle')
                    : t('auth.loginTitle')}
              </h2>
              <p className="text-xs text-slate-300/80 mt-0.5 flex items-center gap-1.5">
                <span
                  className={`inline-block w-1.5 h-1.5 rounded-full ${
                    connectionMode === 'cloud' ? 'bg-emerald-400' : 'bg-sky-400'
                  }`}
                />
                {connectionMode === 'cloud'
                  ? t('common.cloudConnected')
                  : t('auth.localPreviewNote')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('auth.closeAria')}
            className="flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 transition-all duration-200 active:scale-[0.98] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Upgrade note */}
        {isUpgrade && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-amber-400/10 border border-amber-300/25 px-3.5 py-2.5 text-xs text-amber-100/90 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <span>{t('auth.upgradeNote')}</span>
          </div>
        )}

        {/* Segmented Tab Switcher (only when not upgrading) */}
        {!isUpgrade && (
          <div className="mt-5 grid grid-cols-2 gap-1 p-1 rounded-full bg-white/[0.08] border border-white/12">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              aria-pressed={tab === 'login'}
              className={`py-2 px-3 rounded-full text-xs font-semibold transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                tab === 'login'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              {t('auth.tabLogin')}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              aria-pressed={tab === 'register'}
              className={`py-2 px-3 rounded-full text-xs font-semibold transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                tab === 'register'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              {t('auth.tabRegister')}
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="auth-username"
              className="block text-xs font-medium text-slate-300/90 mb-1.5 ml-1"
            >
              {t('auth.usernameLabel')}
            </label>
            <input
              id="auth-username"
              type="text"
              autoComplete="username"
              placeholder={t('auth.usernamePlaceholder')}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={loading}
              className="w-full rounded-2xl bg-white/[0.07] border border-white/15 focus:border-amber-300/70 focus:outline-none px-4 py-2.5 text-sm text-white placeholder:text-slate-400/70 transition-colors"
            />
          </div>

          {(isUpgrade || tab === 'register') && (
            <div>
              <label
                htmlFor="auth-displayname"
                className="block text-xs font-medium text-slate-300/90 mb-1.5 ml-1"
              >
                {t('auth.displayNameLabel')}
              </label>
              <input
                id="auth-displayname"
                type="text"
                autoComplete="nickname"
                placeholder={t('auth.displayNamePlaceholder')}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={loading}
                className="w-full rounded-2xl bg-white/[0.07] border border-white/15 focus:border-amber-300/70 focus:outline-none px-4 py-2.5 text-sm text-white placeholder:text-slate-400/70 transition-colors"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-slate-300/90 mb-1.5 ml-1"
            >
              {t('auth.passwordLabel')}
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={isUpgrade || tab === 'register' ? 'new-password' : 'current-password'}
              placeholder={t('auth.passwordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              className="w-full rounded-2xl bg-white/[0.07] border border-white/15 focus:border-amber-300/70 focus:outline-none px-4 py-2.5 text-sm text-white placeholder:text-slate-400/70 transition-colors"
            />
          </div>

          {localizedError && (
            <p
              role="alert"
              className="rounded-2xl bg-rose-500/18 border border-rose-400/35 px-3.5 py-2 text-xs font-medium text-rose-200"
            >
              {localizedError}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-full font-display font-bold text-sm bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_10px_28px_-8px_rgba(245,185,66,0.6),inset_0_1px_0_rgba(255,255,255,0.65)] disabled:opacity-50 transition-all duration-200 active:scale-[0.98] cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {isUpgrade
                ? t('auth.submitUpgrade')
                : tab === 'register'
                  ? t('auth.submitRegister')
                  : t('auth.submitLogin')}
            </span>
          </button>
        </form>

        {/* One-Click Guest Option */}
        {!isUpgrade && (
          <>
            <div className="my-4 flex items-center gap-3 text-[11px] text-slate-400">
              <div className="flex-1 h-px bg-white/10" />
              <span>{t('common.or')}</span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            <button
              type="button"
              onClick={handleGuestClick}
              disabled={loading}
              data-testid="guest-login-btn"
              className="w-full flex items-center justify-center gap-2 py-2.5 px-5 rounded-full text-sm font-semibold bg-white/10 hover:bg-white/15 border border-white/15 text-white transition-all duration-200 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-sky-300" />
              <span>{t('auth.guestBtn')}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
