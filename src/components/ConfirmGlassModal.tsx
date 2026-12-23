import { LogOut, Swords } from 'lucide-react';

interface ConfirmGlassModalProps {
  variant: 'leave-match' | 'exit-app';
  title: string;
  subtitle: string;
  cancelLabel: string;
  confirmLabel: string;
  testIdPrefix: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmGlassModal({
  variant,
  title,
  subtitle,
  cancelLabel,
  confirmLabel,
  testIdPrefix,
  onCancel,
  onConfirm,
}: ConfirmGlassModalProps) {
  const isExit = variant === 'exit-app';

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid={`${testIdPrefix}-modal`}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-3xl backdrop-blur-xl bg-[#162034]/94 border border-white/18 p-6 shadow-[0_32px_72px_-16px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.22)] text-center animate-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`mx-auto flex items-center justify-center w-14 h-14 rounded-2xl mb-4 border shadow-inner ${
            isExit
              ? 'bg-gradient-to-br from-amber-400/24 to-amber-500/10 border-amber-300/35 text-amber-300'
              : 'bg-gradient-to-br from-rose-500/24 to-rose-500/10 border-rose-400/35 text-rose-200'
          }`}
        >
          {isExit ? <LogOut className="w-6 h-6" /> : <Swords className="w-6 h-6" />}
        </div>

        <h2 className="font-display font-bold text-xl text-white tracking-tight">
          {title}
        </h2>
        <p className="text-sm text-slate-300/80 mt-1.5 leading-relaxed">
          {subtitle}
        </p>

        <div className="grid grid-cols-2 gap-2.5 mt-6">
          <button
            type="button"
            data-testid={`${testIdPrefix}-cancel`}
            onClick={onCancel}
            className="py-2.5 px-4 rounded-full font-display font-semibold text-sm bg-white/10 hover:bg-white/16 border border-white/15 text-slate-100 transition-all duration-200 active:scale-[0.98] cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            data-testid={`${testIdPrefix}-confirm`}
            onClick={onConfirm}
            className={`py-2.5 px-4 rounded-full font-display font-bold text-sm transition-all duration-200 active:scale-[0.98] cursor-pointer ${
              isExit
                ? 'bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_10px_24px_-8px_rgba(245,185,66,0.55)]'
                : 'bg-gradient-to-b from-rose-400 to-rose-500 text-white hover:from-rose-300 hover:to-rose-400 shadow-[0_10px_24px_-8px_rgba(244,63,94,0.55)]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
