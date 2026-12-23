import { extractBearerToken, jsonResponse, toPublicUser } from './_crypto';
import type { CampaignProgressRow, Env, PagesFunction, UserRow } from './_types';

const VALID_AVATARS = new Set([
  'golden-knight',
  'royal-queen',
  'shadow-king',
  'crystal-rook',
  'mystic-bishop',
  'iron-pawn',
]);

interface StageRec {
  stageId: number;
  unlocked: boolean;
  cleared: boolean;
  stars: number;
  wins: number;
  draws: number;
  losses: number;
  bestPlies: number | null;
}

function defaultStageMap(): Record<string, StageRec> {
  const out: Record<string, StageRec> = {};
  for (let i = 1; i <= 5; i += 1) {
    out[String(i)] = {
      stageId: i,
      unlocked: i === 1,
      cleared: false,
      stars: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      bestPlies: null,
    };
  }
  return out;
}

function parseStageMap(rawJson: string | null | undefined, unlockedStage: number): Record<string, StageRec> {
  const base = defaultStageMap();
  if (!rawJson) return base;

  let parsed: Record<string, unknown> = {};
  try {
    const obj = JSON.parse(rawJson);
    if (obj && typeof obj === 'object') {
      parsed =
        (obj as { stages?: Record<string, unknown> }).stages ?? (obj as Record<string, unknown>);
    }
  } catch {
    return base;
  }

  for (let i = 1; i <= 5; i += 1) {
    const item = parsed[String(i)];
    if (item && typeof item === 'object') {
      const r = item as Record<string, unknown>;
      base[String(i)] = {
        stageId: i,
        unlocked: i === 1 ? true : Boolean(r.unlocked) || i <= unlockedStage,
        cleared: Boolean(r.cleared),
        stars: Math.min(3, Math.max(0, Math.floor(Number(r.stars) || 0))),
        wins: Math.max(0, Math.floor(Number(r.wins) || 0)),
        draws: Math.max(0, Math.floor(Number(r.draws) || 0)),
        losses: Math.max(0, Math.floor(Number(r.losses) || 0)),
        bestPlies:
          typeof r.bestPlies === 'number' && Number.isFinite(r.bestPlies) && r.bestPlies > 0
            ? Math.floor(r.bestPlies)
            : null,
      };
    } else if (i <= unlockedStage) {
      base[String(i)].unlocked = true;
    }
  }
  return base;
}

function mergeStageMaps(
  current: Record<string, StageRec>,
  incoming: Record<string, StageRec>
): { merged: Record<string, StageRec>; highestUnlocked: number } {
  const merged = defaultStageMap();
  let highestUnlocked = 1;

  for (let i = 1; i <= 5; i += 1) {
    const key = String(i);
    const a = current[key] ?? merged[key];
    const b = incoming[key] ?? merged[key];
    const unlocked = i === 1 ? true : Boolean(a.unlocked || b.unlocked);
    if (unlocked && i > highestUnlocked) highestUnlocked = i;

    const bestPlies =
      a.bestPlies !== null && b.bestPlies !== null
        ? Math.min(a.bestPlies, b.bestPlies)
        : a.bestPlies ?? b.bestPlies;

    merged[key] = {
      stageId: i,
      unlocked,
      cleared: Boolean(a.cleared || b.cleared),
      stars: Math.max(a.stars, b.stars),
      wins: Math.max(a.wins, b.wins),
      draws: Math.max(a.draws, b.draws),
      losses: Math.max(a.losses, b.losses),
      bestPlies,
    };
  }

  return { merged, highestUnlocked };
}

function computeSafeEloDelta(
  currentElo: number,
  opponentElo: number,
  result: 'win' | 'draw' | 'loss'
): number {
  const safePlayer = Math.min(3200, Math.max(100, Math.round(currentElo)));
  const safeOpponent = Math.min(2400, Math.max(300, Math.round(opponentElo)));
  const expected = 1 / (1 + Math.pow(10, (safeOpponent - safePlayer) / 400));
  const actual = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
  const raw = Math.round(28 * (actual - expected));
  if (result === 'win' && raw < 4) return 4;
  if (result === 'loss' && raw > -4) return -4;
  return raw;
}

async function authenticateRequest(request: Request, env: Env): Promise<UserRow | null> {
  const token = extractBearerToken(request);
  if (!token) return null;

  return env.DB.prepare(
    `SELECT id, username, display_name, is_guest, avatar_id, elo, wins, losses, draws, created_at, updated_at
     FROM users WHERE auth_token = ?1`
  )
    .bind(token)
    .first<UserRow>();
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: 'Database D1 belum terhubung.' }, 503);
  }

  const user = await authenticateRequest(request, env);
  if (!user) {
    return jsonResponse({ ok: false, error: 'Akses ditolak. Silakan masuk terlebih dahulu.' }, 401);
  }

  const row = await env.DB.prepare(
    'SELECT user_id, unlocked_stage, stage_stars, updated_at FROM campaign_progress WHERE user_id = ?1'
  )
    .bind(user.id)
    .first<CampaignProgressRow>();

  const stages = parseStageMap(row?.stage_stars, row?.unlocked_stage ?? 1);

  return jsonResponse({
    ok: true,
    user: toPublicUser(user),
    campaignProgress: {
      schemaVersion: 1,
      stages,
      updatedAt: row?.updated_at ?? new Date().toISOString(),
    },
  });
};

const handleUpdate: PagesFunction<Env> = async ({ request, env }) => {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: 'Database D1 belum terhubung.' }, 503);
  }

  const user = await authenticateRequest(request, env);
  if (!user) {
    return jsonResponse({ ok: false, error: 'Akses ditolak. Silakan masuk terlebih dahulu.' }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Format JSON tidak valid.' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action.toLowerCase() : 'update_profile';
  const now = new Date().toISOString();

  if (action === 'update_profile') {
    const rawName = body.displayName ?? body.display_name;
    const rawAvatar = body.avatarId ?? body.avatar_id;

    let nextName = user.display_name;
    if (rawName !== undefined) {
      if (typeof rawName !== 'string') {
        return jsonResponse({ ok: false, error: 'Nama tampilan tidak valid.' }, 400);
      }
      const trimmed = rawName.trim();
      if (trimmed.length < 2 || trimmed.length > 32) {
        return jsonResponse({ ok: false, error: 'Nama tampilan harus 2–32 karakter.' }, 400);
      }
      nextName = trimmed;
    }

    let nextAvatar = user.avatar_id;
    if (rawAvatar !== undefined) {
      if (typeof rawAvatar !== 'string' || !VALID_AVATARS.has(rawAvatar)) {
        return jsonResponse({ ok: false, error: 'Pilihan avatar tidak valid.' }, 400);
      }
      nextAvatar = rawAvatar;
    }

    await env.DB.prepare(
      'UPDATE users SET display_name = ?1, avatar_id = ?2, updated_at = ?3 WHERE id = ?4'
    )
      .bind(nextName, nextAvatar, now, user.id)
      .run();

    return jsonResponse({
      ok: true,
      user: toPublicUser({
        ...user,
        display_name: nextName,
        avatar_id: nextAvatar,
        updated_at: now,
      }),
    });
  }

  if (action === 'record_match') {
    const result = body.result;
    if (result !== 'win' && result !== 'draw' && result !== 'loss') {
      return jsonResponse({ ok: false, error: 'Hasil pertandingan tidak valid.' }, 400);
    }

    const opponentElo =
      typeof body.opponentElo === 'number' && Number.isFinite(body.opponentElo)
        ? body.opponentElo
        : 800;

    const rawDelta = computeSafeEloDelta(user.elo, opponentElo, result);
    const nextElo = Math.min(3200, Math.max(100, user.elo + rawDelta));
    const appliedDelta = nextElo - user.elo;
    const winInc = result === 'win' ? 1 : 0;
    const drawInc = result === 'draw' ? 1 : 0;
    const lossInc = result === 'loss' ? 1 : 0;

    await env.DB.prepare(
      `UPDATE users
       SET elo = ?1, wins = wins + ?2, draws = draws + ?3, losses = losses + ?4, updated_at = ?5
       WHERE id = ?6`
    )
      .bind(nextElo, winInc, drawInc, lossInc, now, user.id)
      .run();

    const updatedUser = toPublicUser({
      ...user,
      elo: nextElo,
      wins: user.wins + winInc,
      draws: user.draws + drawInc,
      losses: user.losses + lossInc,
      updated_at: now,
    });

    return jsonResponse({
      ok: true,
      eloDelta: appliedDelta,
      user: updatedUser,
    });
  }

  if (action === 'sync_campaign') {
    const existing = await env.DB.prepare(
      'SELECT user_id, unlocked_stage, stage_stars, updated_at FROM campaign_progress WHERE user_id = ?1'
    )
      .bind(user.id)
      .first<CampaignProgressRow>();

    const currentStages = parseStageMap(existing?.stage_stars, existing?.unlocked_stage ?? 1);
    const incomingRaw = body.campaignProgress ?? body.stage_stars ?? {};
    const incomingStages = parseStageMap(JSON.stringify(incomingRaw), 1);

    const { merged, highestUnlocked } = mergeStageMaps(currentStages, incomingStages);

    await env.DB.prepare(
      `INSERT INTO campaign_progress (user_id, unlocked_stage, stage_stars, updated_at)
       VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(user_id) DO UPDATE SET
         unlocked_stage = excluded.unlocked_stage,
         stage_stars = excluded.stage_stars,
         updated_at = excluded.updated_at`
    )
      .bind(user.id, highestUnlocked, JSON.stringify(merged), now)
      .run();

    return jsonResponse({
      ok: true,
      user: toPublicUser(user),
      campaignProgress: {
        schemaVersion: 1,
        stages: merged,
        updatedAt: now,
      },
    });
  }

  return jsonResponse({ ok: false, error: 'Action profil tidak dikenali.' }, 400);
};

export const onRequestPut = handleUpdate;
export const onRequestPost = handleUpdate;
