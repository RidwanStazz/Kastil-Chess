import { CAMPAIGN_STAGES } from './campaignConfig';
import { isValidAvatarId } from './avatars';
import { CAMPAIGN_SCHEMA_VERSION, createDefaultProgressState } from './progressStore';
import type { AvatarId, LeaderboardEntry, PlayerProfile } from '../types/account';
import type { CampaignProgressState, StageProgressRecord } from '../types/chess';

export const DEFAULT_PLAYER_ELO = 800;
export const MIN_PLAYER_ELO = 100;
export const MAX_PLAYER_ELO = 3200;

/**
 * Standard Elo delta computation used for both local fallback and server validation.
 */
export function calculateEloDelta(
  playerElo: number,
  opponentElo: number,
  result: 'win' | 'draw' | 'loss',
  kFactor = 28
): number {
  const safePlayer = Math.min(MAX_PLAYER_ELO, Math.max(MIN_PLAYER_ELO, Math.round(playerElo)));
  const safeOpponent = Math.min(MAX_PLAYER_ELO, Math.max(MIN_PLAYER_ELO, Math.round(opponentElo)));
  const expected = 1 / (1 + Math.pow(10, (safeOpponent - safePlayer) / 400));
  const actual = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
  const raw = Math.round(kFactor * (actual - expected));
  // Guarantee a modest reward on win against lower-rated opponents and at least -1 on loss
  if (result === 'win' && raw < 4) return 4;
  if (result === 'loss' && raw > -4) return -4;
  return raw;
}

export function applyEloUpdate(
  currentElo: number,
  opponentElo: number,
  result: 'win' | 'draw' | 'loss',
  kFactor = 28
): { newElo: number; eloDelta: number } {
  const rawDelta = calculateEloDelta(currentElo, opponentElo, result, kFactor);
  const newElo = Math.min(MAX_PLAYER_ELO, Math.max(MIN_PLAYER_ELO, Math.round(currentElo + rawDelta)));
  return { newElo, eloDelta: newElo - Math.round(currentElo) };
}

export function calculateWinRate(wins: number, draws: number, losses: number): number {
  const total = Math.max(0, wins) + Math.max(0, draws) + Math.max(0, losses);
  if (total === 0) return 0;
  return Math.round((Math.max(0, wins) / total) * 100);
}

/**
 * Monotonic merge between local campaign progress and remote cloud progress.
 * Guarantees no unlocked stage, cleared flag, star, or best ply record is ever lost.
 */
export function mergeCampaignProgress(
  local: CampaignProgressState,
  remote: CampaignProgressState
): CampaignProgressState {
  const fallback = createDefaultProgressState();
  const stages: Record<number, StageProgressRecord> = {};

  for (const s of CAMPAIGN_STAGES) {
    const a = local.stages[s.id] ?? fallback.stages[s.id];
    const b = remote.stages[s.id] ?? fallback.stages[s.id];
    const bestPlies =
      a.bestPlies !== null && b.bestPlies !== null
        ? Math.min(a.bestPlies, b.bestPlies)
        : a.bestPlies ?? b.bestPlies;

    stages[s.id] = {
      stageId: s.id,
      unlocked: s.id === 1 ? true : Boolean(a.unlocked || b.unlocked),
      cleared: Boolean(a.cleared || b.cleared),
      stars: Math.max(a.stars, b.stars) as 0 | 1 | 2 | 3,
      wins: Math.max(a.wins, b.wins),
      draws: Math.max(a.draws, b.draws),
      losses: Math.max(a.losses, b.losses),
      bestPlies,
    };
  }

  return {
    schemaVersion: CAMPAIGN_SCHEMA_VERSION,
    stages,
    updatedAt: new Date().toISOString(),
  };
}

export function getHighestUnlockedStage(state: CampaignProgressState): number {
  let maxStage = 1;
  for (const s of CAMPAIGN_STAGES) {
    if (state.stages[s.id]?.unlocked && s.id > maxStage) {
      maxStage = s.id;
    }
  }
  return maxStage;
}

export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (trimmed.length < 3) return 'Username minimal 3 karakter.';
  if (trimmed.length > 24) return 'Username maksimal 24 karakter.';
  if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
    return 'Username hanya boleh berisi huruf, angka, dan garis bawah (_).';
  }
  return null;
}

export function validateDisplayName(displayName: string): string | null {
  const trimmed = displayName.trim();
  if (trimmed.length < 2) return 'Nama tampilan minimal 2 karakter.';
  if (trimmed.length > 32) return 'Nama tampilan maksimal 32 karakter.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 6) return 'Password minimal 6 karakter.';
  if (password.length > 128) return 'Password terlalu panjang.';
  return null;
}

export function normalizePlayerProfile(raw: unknown): PlayerProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.length > 0 ? r.id : null;
  const username = typeof r.username === 'string' && r.username.length > 0 ? r.username : null;
  if (!id || !username) return null;

  const displayName =
    typeof r.displayName === 'string' && r.displayName.trim().length > 0
      ? r.displayName.trim().slice(0, 32)
      : typeof r.display_name === 'string' && r.display_name.trim().length > 0
        ? r.display_name.trim().slice(0, 32)
        : username;

  const avatarCandidate = r.avatarId ?? r.avatar_id;
  const avatarId: AvatarId = isValidAvatarId(avatarCandidate) ? avatarCandidate : 'golden-knight';

  const isGuest = Boolean(r.isGuest ?? (r.is_guest === 1 || r.is_guest === true));
  const now = new Date().toISOString();

  return {
    id,
    username,
    displayName,
    isGuest,
    avatarId,
    elo: Math.min(
      MAX_PLAYER_ELO,
      Math.max(MIN_PLAYER_ELO, Math.round(Number(r.elo) || DEFAULT_PLAYER_ELO))
    ),
    wins: Math.max(0, Math.floor(Number(r.wins) || 0)),
    losses: Math.max(0, Math.floor(Number(r.losses) || 0)),
    draws: Math.max(0, Math.floor(Number(r.draws) || 0)),
    createdAt:
      typeof r.createdAt === 'string'
        ? r.createdAt
        : typeof r.created_at === 'string'
          ? r.created_at
          : now,
    updatedAt:
      typeof r.updatedAt === 'string'
        ? r.updatedAt
        : typeof r.updated_at === 'string'
          ? r.updated_at
          : now,
  };
}

export function sortAndRankLeaderboard(
  items: Array<Omit<LeaderboardEntry, 'rank'>>
): LeaderboardEntry[] {
  return [...items]
    .sort((a, b) => {
      if (b.elo !== a.elo) return b.elo - a.elo;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return a.displayName.localeCompare(b.displayName);
    })
    .slice(0, 20)
    .map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
}

export function formatShortElo(elo: number): string {
  return Math.round(elo).toLocaleString('id-ID');
}

export function getRankBadgeLabel(elo: number): string {
  if (elo >= 1600) return 'Grandmaster';
  if (elo >= 1400) return 'Master';
  if (elo >= 1200) return 'Ahli Taktik';
  if (elo >= 1000) return 'Pemain Klub';
  if (elo >= 850) return 'Penantang';
  return 'Pemula';
}

export const AUTH_TOKEN_KEY = 'kastil_chess_token';
export const AUTH_USER_KEY = 'kastil_chess_user';
export const LEGACY_ACTIVE_PROFILE_KEY = 'kastil_chess_active_profile_v1';

export type VerifyClassification =
  | 'valid'
  | 'expired_guest'
  | 'expired_registered'
  | 'offline';

export function classifySessionVerifyOutcome(input: {
  reachable: boolean;
  status: number;
  ok: boolean;
  isGuest: boolean;
}): VerifyClassification {
  if (!input.reachable || input.status === 0 || input.status === 503) {
    return 'offline';
  }
  if (input.status === 401) {
    return input.isGuest ? 'expired_guest' : 'expired_registered';
  }
  if (input.status >= 200 && input.status < 300 && input.ok) {
    return 'valid';
  }
  return 'offline';
}

export type MissingTokenAction = 'none' | 'refresh_guest' | 'expire_registered';

export function resolveMissingTokenAction(input: {
  cloudReachable: boolean;
  hasProfile: boolean;
  isGuest: boolean;
}): MissingTokenAction {
  if (!input.hasProfile || !input.cloudReachable) return 'none';
  return input.isGuest ? 'refresh_guest' : 'expire_registered';
}

export type UnauthorizedAction = 'retry_guest' | 'logout_registered' | 'none';

export function resolveUnauthorizedAction(input: {
  reachable: boolean;
  status: number;
  isGuest: boolean;
  alreadyRetried: boolean;
}): UnauthorizedAction {
  if (!input.reachable || input.status !== 401) return 'none';
  if (input.isGuest && !input.alreadyRetried) return 'retry_guest';
  if (!input.isGuest) return 'logout_registered';
  return 'none';
}
