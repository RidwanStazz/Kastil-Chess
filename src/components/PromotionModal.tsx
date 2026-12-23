import { useLanguage } from '../i18n/LanguageContext';
import type { TranslationKey } from '../i18n/types';
import type { PieceColor, PromotionPiece } from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

interface PromotionModalProps {
  color: PieceColor;
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

const PROMO_OPTIONS: PromotionPiece[] = ['q', 'r', 'b', 'n'];

export function PromotionModal({ color, onSelect, onCancel }: PromotionModalProps) {
  const { t } = useLanguage();
  const colorLabel = t(color === 'w' ? 'common.white' : 'common.black');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t('promo.ariaLabel')}
    >
      <div className="w-full max-w-xs rounded-3xl backdrop-blur-xl bg-[#162034]/90 border border-white/18 p-5 shadow-2xl animate-modal-pop">
        <h2 className="font-display font-bold text-lg text-white text-center tracking-tight">
          {t('promo.title')}
        </h2>
        <p className="text-xs text-slate-300/80 text-center mt-1">
          {t('promo.subtitle', { color: colorLabel })}
        </p>

        <div className="grid grid-cols-2 gap-3 mt-4">
          {PROMO_OPTIONS.map((piece) => {
            const pieceName = t(`piece.${piece}` as TranslationKey);
            return (
              <button
                key={piece}
                type="button"
                onClick={() => onSelect(piece)}
                aria-label={t('promo.optionAria', { piece: pieceName })}
                className="flex flex-col items-center justify-center gap-1.5 min-h-[88px] rounded-2xl bg-white/[0.08] border border-white/12 hover:border-amber-300/65 hover:bg-white/[0.14] transition-all duration-200 active:scale-[0.98] cursor-pointer"
              >
                <div className="w-12 h-12">
                  <ChessPieceSvg type={piece} color={color} className="w-full h-full" />
                </div>
                <span className="text-xs font-semibold text-white">
                  {pieceName}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="mt-4 w-full py-2.5 px-4 rounded-full text-xs font-semibold bg-white/[0.08] hover:bg-white/14 border border-white/10 text-slate-200 transition-all duration-200 active:scale-[0.98] cursor-pointer"
        >
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}
