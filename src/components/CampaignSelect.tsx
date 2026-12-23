import { useState } from 'react';
import { ChevronLeft, Lock, Play, Shuffle, Star, Trophy } from 'lucide-react';
import { CAMPAIGN_STAGES } from '../game/campaignConfig';
import { getCampaignSummaryStats } from '../game/progressStore';
import { useLanguage } from '../i18n/LanguageContext';
import { getDifficultyTranslation } from '../i18n/i18nLogic';
import type { TranslationKey } from '../i18n/types';
import type {
  CampaignProgressState,
  CampaignStageConfig,
  ColorPreference,
} from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

interface CampaignSelectProps {
  progress: CampaignProgressState;
  initialStageId?: number;
  onBack: () => void;
  onStartStage: (stage: CampaignStageConfig, colorPreference: ColorPreference) => void;
}

function StagePortrait({
  stage,
  locked,
}: {
  stage: CampaignStageConfig;
  locked: boolean;
}) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="relative w-16 h-16 rounded-2xl border border-white/15 overflow-hidden shadow-inner shrink-0 bg-[#0f172a]">
      {!imgError ? (
        <img
          src={stage.portraitUrl}
          alt={stage.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover object-top transition-all duration-200 ${
            locked ? 'blur-[2px] brightness-75 scale-105' : ''
          }`}
        />
      ) : (
        <div
          className={`w-full h-full flex items-center justify-center bg-white/[0.06] p-2.5 ${
            locked ? 'blur-[2px] brightness-75' : ''
          }`}
        >
          <ChessPieceSvg
            type={
              stage.id === 5
                ? 'k'
                : stage.id === 4
                  ? 'q'
                  : stage.id === 3
                    ? 'b'
                    : stage.id === 2
                      ? 'n'
                      : 'p'
            }
            color={locked ? 'b' : 'w'}
            className="w-full h-full opacity-80"
          />
        </div>
      )}

      {locked && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center bg-slate-950/35 backdrop-blur-[1px]"
        >
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-white/15 border border-white/25 text-white shadow-md">
            <Lock className="w-4 h-4" />
          </span>
        </div>
      )}
    </div>
  );
}

export function CampaignSelect({
  progress,
  initialStageId = 1,
  onBack,
  onStartStage,
}: CampaignSelectProps) {
  const { lang, t } = useLanguage();
  const stats = getCampaignSummaryStats(progress);
  const [selectedStageId, setSelectedStageId] = useState<number>(() => {
    const rec = progress.stages[initialStageId];
    return rec?.unlocked ? initialStageId : 1;
  });
  const [colorPreference, setColorPreference] = useState<ColorPreference>('w');

  const selectedStage =
    CAMPAIGN_STAGES.find((s) => s.id === selectedStageId) ?? CAMPAIGN_STAGES[0];
  const selectedRec = progress.stages[selectedStage.id];
  const canPlaySelected = Boolean(selectedRec?.unlocked);

  return (
    <div
      className="relative min-h-[100dvh] w-full flex flex-col overflow-x-hidden"
      data-testid="campaign-select"
    >
      {/* Ambient radial backdrop glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[340px] rounded-full bg-sky-500/14 blur-[110px]" />
        <div className="absolute bottom-24 right-[-80px] w-[360px] h-[280px] rounded-full bg-amber-400/8 blur-[100px]" />
      </div>

      {/* Sticky Frosted Glass Top Navigation Bar */}
      <header className="sticky top-0 z-30 safe-area-top pb-3 px-3 sm:px-6 backdrop-blur-xl bg-white/[0.06] border-b border-white/10">
        <div className="max-w-3xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={onBack}
              aria-label={t('common.backToMenuAria')}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium text-white transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 -ml-1 shrink-0" />
              <span className="hidden sm:inline">{t('common.menuMain')}</span>
              <span className="sm:hidden">{t('common.menuShort')}</span>
            </button>
          </div>

          <h1 className="font-display font-bold text-sm sm:text-base tracking-tight text-white whitespace-nowrap text-center">
            {t('campaign.title')}
          </h1>

          <div className="flex items-center justify-end gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold text-slate-100 tabular-nums whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                {stats.clearedCount}/{stats.totalStages}
              </span>
              <span className="hidden sm:inline font-medium text-slate-300/85">
                {t('common.clearedShort')}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/10 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold text-slate-100 tabular-nums whitespace-nowrap">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
              <span>
                {stats.totalStars}/{stats.maxStars}
              </span>
              <span className="hidden sm:inline font-medium text-slate-300/85">
                {t('common.starsShort')}
              </span>
            </span>
          </div>
        </div>
      </header>

      {/* Single-Column Vertical Stage Stack */}
      <main className="relative z-10 flex-1 w-full px-3.5 sm:px-6 pt-5 pb-40 sm:pb-32">
        <div className="max-w-2xl mx-auto">
          <div className="mb-4 px-1">
            <p className="text-sm text-slate-300/80">
              {t('campaign.subtitle')}
            </p>
          </div>

          <div className="space-y-3.5">
            {CAMPAIGN_STAGES.map((stage) => {
              const rec = progress.stages[stage.id];
              const unlocked = Boolean(rec?.unlocked);
              const isSelected = selectedStage.id === stage.id;
              const stars = rec?.stars ?? 0;
              const diffLabel = getDifficultyTranslation(lang, stage.id);
              const stageDesc = t(`campaign.stage${stage.id}.desc` as TranslationKey);

              return (
                <button
                  key={stage.id}
                  type="button"
                  data-stage-card={stage.id}
                  disabled={!unlocked}
                  onClick={() => setSelectedStageId(stage.id)}
                  aria-label={
                    unlocked
                      ? t('campaign.stageUnlockedAria', { id: stage.id, name: stage.name })
                      : t('campaign.stageLockedAria', { id: stage.id, name: stage.name })
                  }
                  aria-pressed={isSelected}
                  className={`w-full text-left rounded-3xl backdrop-blur-md p-4 shadow-lg transition-all duration-200 active:scale-[0.98] ${
                    !unlocked
                      ? 'bg-white/[0.04] border border-white/[0.08] cursor-not-allowed'
                      : isSelected
                        ? 'bg-white/[0.11] border border-amber-300/70 shadow-[0_14px_38px_-12px_rgba(245,185,66,0.28),inset_0_1px_0_rgba(255,255,255,0.22)] cursor-pointer'
                        : 'bg-white/[0.06] hover:bg-white/[0.09] border border-white/10 hover:border-white/20 cursor-pointer'
                  }`}
                >
                  {/* Top Row: Pill Stage Badge + Stars / Lock Icon */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="inline-flex items-center rounded-full bg-white/10 border border-white/10 px-3 py-0.5 text-xs font-medium text-slate-200 tabular-nums whitespace-nowrap">
                      Stage {stage.id} • {diffLabel} • ~{stage.ratingEstimate} {t('common.elo')}
                    </span>

                    {unlocked ? (
                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        aria-label={t('campaign.starsAria', { stars })}
                      >
                        {[1, 2, 3].map((n) => (
                          <Star
                            key={n}
                            className={`w-4 h-4 ${
                              n <= stars
                                ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_6px_rgba(245,185,66,0.45)]'
                                : 'text-white/25'
                            }`}
                          />
                        ))}
                      </div>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white/10 border border-white/10 text-slate-300 shrink-0"
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>

                  {/* Body Row: Avatar + Name & Description */}
                  <div className="flex items-center gap-3.5">
                    <StagePortrait stage={stage} locked={!unlocked} />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2
                          className={`text-lg font-bold tracking-tight truncate ${
                            unlocked ? 'text-white' : 'text-slate-300/75'
                          }`}
                        >
                          {stage.name}
                        </h2>
                        {unlocked &&
                          rec &&
                          (rec.wins > 0 || rec.draws > 0 || rec.losses > 0) && (
                            <span className="text-[11px] font-mono tabular-nums text-slate-300/80 whitespace-nowrap shrink-0">
                              {rec.wins}
                              {t('common.winsShort')} · {rec.draws}
                              {t('common.drawsShort')} · {rec.losses}
                              {t('common.lossesShort')}
                            </span>
                          )}
                      </div>

                      <p
                        className={`text-xs sm:text-[13px] leading-relaxed mt-0.5 line-clamp-2 ${
                          unlocked ? 'text-slate-300/80' : 'text-slate-400/75'
                        }`}
                      >
                        {stageDesc}
                      </p>

                      {/* Bottom row: Difficulty Meter + Unlock Hint */}
                      <div className="flex items-center justify-between gap-3 mt-2.5">
                        <div className="flex items-center gap-1.5" aria-hidden="true">
                          {[1, 2, 3, 4, 5].map((lvl) => (
                            <span
                              key={lvl}
                              className="h-1.5 w-5 rounded-full transition-colors duration-200"
                              style={{
                                backgroundColor:
                                  lvl <= stage.difficultyLevel && unlocked
                                    ? stage.accentColor
                                    : 'rgba(255,255,255,0.12)',
                              }}
                            />
                          ))}
                        </div>

                        {!unlocked ? (
                          <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                            {t('campaign.lockedBadge')} · {t('campaign.winPreviousStage', { prev: stage.id - 1 })}
                          </span>
                        ) : isSelected ? (
                          <span className="text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                            {t('campaign.selected')}
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-emerald-300/85 whitespace-nowrap">
                            {t('campaign.unlockedBadge')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {/* Docked Sticky Frosted Glass Bottom Bar: Color Picker + Start Match CTA */}
      <footer className="fixed bottom-0 inset-x-0 z-30 safe-area-bottom pt-3 px-3.5 sm:px-6 backdrop-blur-xl bg-[#0d1424]/78 border-t border-white/10">
        <div className="max-w-2xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* iOS Segmented Pill Color Selector */}
          <div className="flex items-center justify-between sm:justify-start gap-2.5">
            <span className="text-xs font-medium text-slate-300/80 whitespace-nowrap hidden md:inline">
              {t('campaign.pieceColorLabel')}
            </span>
            <div className="flex-1 sm:flex-initial grid grid-cols-3 gap-1 p-1 rounded-full bg-white/[0.08] border border-white/12">
              <button
                type="button"
                aria-pressed={colorPreference === 'w'}
                onClick={() => setColorPreference('w')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                  colorPreference === 'w'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <span className="w-4 h-4 shrink-0">
                  <ChessPieceSvg type="k" color="w" className="w-full h-full" />
                </span>
                {t('common.white')}
              </button>

              <button
                type="button"
                aria-pressed={colorPreference === 'b'}
                onClick={() => setColorPreference('b')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                  colorPreference === 'b'
                    ? 'bg-slate-800 text-white border border-white/25 shadow-sm'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <span className="w-4 h-4 shrink-0">
                  <ChessPieceSvg type="k" color="b" className="w-full h-full" />
                </span>
                {t('common.black')}
              </button>

              <button
                type="button"
                aria-pressed={colorPreference === 'random'}
                onClick={() => setColorPreference('random')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                  colorPreference === 'random'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <Shuffle className="w-3.5 h-3.5 shrink-0" />
                {t('common.random')}
              </button>
            </div>
          </div>

          <button
            type="button"
            data-start-stage="true"
            disabled={!canPlaySelected}
            onClick={() => onStartStage(selectedStage, colorPreference)}
            className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full font-display font-bold text-sm sm:text-[15px] bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 hover:from-amber-200 hover:to-amber-300 shadow-[0_10px_28px_-8px_rgba(245,185,66,0.65),inset_0_1px_0_rgba(255,255,255,0.65)] disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200 active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>{t('campaign.startStage', { id: selectedStage.id })}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
