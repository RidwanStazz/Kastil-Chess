import { CAMPAIGN_STAGES, getNextStageId } from './campaignConfig';
import type { CampaignProgressState, StageProgressRecord } from '../types/chess';

export const CAMPAIGN_PROGRESS_STORAGE_KEY = 'kastil_chess_campaign_progress_v1';
export const CAMPAIGN_SCHEMA_VERSION = 1;

export interface MatchResultUpdateInput {
  stageId: number;
  result: 'win' | 'draw' | 'loss';
  totalPlies: number;
  materialDiffForPlayer: number;
}

export interface MatchResultUpdateOutput {
  state: CampaignProgressState;
  starsEarned: 0 | 1 | 2 | 3;
  newlyUnlockedStageId: number | null;
}

export function createDefaultProgressState(): CampaignProgressState {
  const stages: Record<number, StageProgressRecord> = {};
  for (const s of CAMPAIGN_STAGES) {
    stages[s.id] = {
      stageId: s.id,
      unlocked: s.id === 1,
      cleared: false,
      stars: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      bestPlies: null,
    };
  }
  return {
    schemaVersion: CAMPAIGN_SCHEMA_VERSION,
    stages,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Pure star calculator (1-3 stars) on winning a campaign stage:
 * - 1 star: defeated the stage
 * - 2 stars: win cleanly in <= 60 full moves or with material lead >= +3
 * - 3 stars: fast or dominant win (<= 35 full moves or material lead >= +7)
 */
export function calculateStarsForVictory(
  totalPlies: number,
  materialDiffForPlayer: number
): 1 | 2 | 3 {
  const fullMoves = Math.ceil(totalPlies / 2);
  if (fullMoves <= 35 || materialDiffForPlayer >= 7) {
    return 3;
  }
  if (fullMoves <= 60 || materialDiffForPlayer >= 3) {
    return 2;
  }
  return 1;
}

/**
 * Pure state transition — easy to unit-test and sync directly with Cloudflare D1 API later.
 */
export function applyCampaignMatchResult(
  prev: CampaignProgressState,
  input: MatchResultUpdateInput
): MatchResultUpdateOutput {
  const next: CampaignProgressState = {
    schemaVersion: CAMPAIGN_SCHEMA_VERSION,
    stages: { ...prev.stages },
    updatedAt: new Date().toISOString(),
  };

  const current = prev.stages[input.stageId] ?? {
    stageId: input.stageId,
    unlocked: input.stageId === 1,
    cleared: false,
    stars: 0 as const,
    wins: 0,
    draws: 0,
    losses: 0,
    bestPlies: null,
  };

  const updated: StageProgressRecord = { ...current };
  let starsEarned: 0 | 1 | 2 | 3 = 0;
  let newlyUnlockedStageId: number | null = null;

  if (input.result === 'win') {
    starsEarned = calculateStarsForVictory(input.totalPlies, input.materialDiffForPlayer);
    updated.wins += 1;
    updated.cleared = true;
    updated.stars = Math.max(updated.stars, starsEarned) as 0 | 1 | 2 | 3;
    updated.bestPlies =
      updated.bestPlies === null ? input.totalPlies : Math.min(updated.bestPlies, input.totalPlies);

    const nextStageId = getNextStageId(input.stageId);
    if (nextStageId !== null) {
      const nextStageRec = prev.stages[nextStageId] ?? {
        stageId: nextStageId,
        unlocked: false,
        cleared: false,
        stars: 0 as const,
        wins: 0,
        draws: 0,
        losses: 0,
        bestPlies: null,
      };
      if (!nextStageRec.unlocked) {
        newlyUnlockedStageId = nextStageId;
      }
      next.stages[nextStageId] = { ...nextStageRec, unlocked: true };
    }
  } else if (input.result === 'draw') {
    updated.draws += 1;
  } else {
    updated.losses += 1;
  }

  next.stages[input.stageId] = updated;
  return { state: next, starsEarned, newlyUnlockedStageId };
}

export function normalizeProgressState(raw: unknown): CampaignProgressState {
  const fallback = createDefaultProgressState();
  if (!raw || typeof raw !== 'object') return fallback;

  const candidate = raw as Partial<CampaignProgressState>;
  if (!candidate.stages || typeof candidate.stages !== 'object') return fallback;

  const stages: Record<number, StageProgressRecord> = {};
  for (const s of CAMPAIGN_STAGES) {
    const rec = candidate.stages[s.id];
    if (rec && typeof rec === 'object') {
      stages[s.id] = {
        stageId: s.id,
        unlocked: s.id === 1 ? true : Boolean(rec.unlocked),
        cleared: Boolean(rec.cleared),
        stars: Math.min(3, Math.max(0, Number(rec.stars) || 0)) as 0 | 1 | 2 | 3,
        wins: Math.max(0, Number(rec.wins) || 0),
        draws: Math.max(0, Number(rec.draws) || 0),
        losses: Math.max(0, Number(rec.losses) || 0),
        bestPlies: typeof rec.bestPlies === 'number' && rec.bestPlies > 0 ? rec.bestPlies : null,
      };
    } else {
      stages[s.id] = fallback.stages[s.id];
    }
  }

  return {
    schemaVersion: CAMPAIGN_SCHEMA_VERSION,
    stages,
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : fallback.updatedAt,
  };
}

export function loadCampaignProgress(): CampaignProgressState {
  if (typeof window === 'undefined') return createDefaultProgressState();
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_PROGRESS_STORAGE_KEY);
    if (!raw) return createDefaultProgressState();
    return normalizeProgressState(JSON.parse(raw));
  } catch {
    return createDefaultProgressState();
  }
}

export function saveCampaignProgress(state: CampaignProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CAMPAIGN_PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota/access errors inside restricted WebViews
  }
}

export function resetCampaignProgress(): CampaignProgressState {
  const fresh = createDefaultProgressState();
  saveCampaignProgress(fresh);
  return fresh;
}

/**
 * Clean summary helper for Stage Select header & future Cloudflare D1 sync payload.
 */
export function getCampaignSummaryStats(state: CampaignProgressState): {
  clearedCount: number;
  totalStages: number;
  totalStars: number;
  maxStars: number;
  totalWins: number;
} {
  let clearedCount = 0;
  let totalStars = 0;
  let totalWins = 0;
  for (const s of CAMPAIGN_STAGES) {
    const rec = state.stages[s.id];
    if (rec) {
      if (rec.cleared) clearedCount += 1;
      totalStars += rec.stars;
      totalWins += rec.wins;
    }
  }
  return {
    clearedCount,
    totalStages: CAMPAIGN_STAGES.length,
    totalStars,
    maxStars: CAMPAIGN_STAGES.length * 3,
    totalWins,
  };
}

/**
 * Future Stage 3 Cloudflare D1 sync contract:
 * exportProgressForSync() / mergeRemoteProgress()
 */
export function exportProgressForSync(state: CampaignProgressState): string {
  return JSON.stringify(state);
}
