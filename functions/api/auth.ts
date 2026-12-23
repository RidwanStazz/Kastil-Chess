import {
  authenticateRequest,
  createUserSession,
  revokeSessionToken,
} from './_auth';
import {
  extractBearerToken,
  generateAuthToken,
  hashPassword,
  jsonResponse,
  toPublicUser,
  verifyPassword,
} from './_crypto';
import type { CampaignProgressRow, Env, PagesFunction, UserRow } from './_types';

const VALID_AVATARS = new Set([
  'golden-knight',
  'royal-queen',
  'shadow-king',
  'crystal-rook',
  'mystic-bishop',
  'iron-pawn',
]);

function validateUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 24) return null;
  if (!/^[a-z0-9_]+$/.test(trimmed)) return null;
  return trimmed;
}

function validateDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 32) return null;
  return trimmed;
}

function validatePassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length < 6 || raw.length > 128) return null;
  return raw;
}

function parseCampaignRow(row: CampaignProgressRow | null) {
  const defaultStages: Record<string, Record<string, unknown>> = {};
  for (let i = 1; i <= 5; i += 1) {
    defaultStages[String(i)] = {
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

  if (!row) {
    return {
      schemaVersion: 1,
      stages: defaultStages,
      updatedAt: new Date().toISOString(),
    };
  }

  let parsedStars: Record<string, unknown> = {};
  try {
    const raw = JSON.parse(row.stage_stars);
    if (raw && typeof raw === 'object') {
      parsedStars = (raw as { stages?: Record<string, unknown> }).stages ?? (raw as Record<string, unknown>);
    }
  } catch {
    parsedStars = {};
  }

  for (let i = 1; i <= 5; i += 1) {
    const entry = parsedStars[String(i)];
    if (entry && typeof entry === 'object') {
      const r = entry as Record<string, unknown>;
      defaultStages[String(i)] = {
        stageId: i,
        unlocked: i === 1 ? true : Boolean(r.unlocked) || i <= row.unlocked_stage,
        cleared: Boolean(r.cleared),
        stars: Math.min(3, Math.max(0, Number(r.stars) || 0)),
        wins: Math.max(0, Number(r.wins) || 0),
        draws: Math.max(0, Number(r.draws) || 0),
        losses: Math.max(0, Number(r.losses) || 0),
        bestPlies: typeof r.bestPlies === 'number' && r.bestPlies > 0 ? r.bestPlies : null,
      };
    } else if (i <= row.unlocked_stage) {
      defaultStages[String(i)].unlocked = true;
    }
  }

  return {
    schemaVersion: 1,
    stages: defaultStages,
    updatedAt: row.updated_at,
  };
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: 'Database D1 belum terhubung.' }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Format JSON tidak valid.' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action.toLowerCase() : '';
  const now = new Date().toISOString();

  if (action === 'register') {
    const username = validateUsername(body.username);
    const displayName = validateDisplayName(body.displayName ?? body.display_name);
    const password = validatePassword(body.password);
    const avatarId =
      typeof body.avatarId === 'string' && VALID_AVATARS.has(body.avatarId)
        ? body.avatarId
        : 'golden-knight';

    if (!username) {
      return jsonResponse(
        { ok: false, error: 'Username harus 3–24 karakter (huruf, angka, atau _).' },
        400
      );
    }
    if (!displayName) {
      return jsonResponse(
        { ok: false, error: 'Nama tampilan harus 2–32 karakter.' },
        400
      );
    }
    if (!password) {
      return jsonResponse({ ok: false, error: 'Password minimal 6 karakter.' }, 400);
    }

    const existing = await env.DB.prepare('SELECT id FROM users WHERE username = ?1')
      .bind(username)
      .first<{ id: string }>();
    if (existing) {
      return jsonResponse({ ok: false, error: 'Username sudah digunakan.' }, 409);
    }

    const id = crypto.randomUUID();
    const passwordHash = await hashPassword(password);
    const authToken = generateAuthToken();

    await env.DB.prepare(
      `INSERT INTO users (id, username, display_name, password_hash, is_guest, avatar_id, elo, wins, losses, draws, auth_token, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, 0, ?5, 800, 0, 0, 0, ?6, ?7, ?8)`
    )
      .bind(id, username, displayName, passwordHash, avatarId, authToken, now, now)
      .run();

    await createUserSession(env.DB, id, authToken, now);

    const initialCampaign = parseCampaignRow(null);
    await env.DB.prepare(
      `INSERT INTO campaign_progress (user_id, unlocked_stage, stage_stars, updated_at)
       VALUES (?1, 1, ?2, ?3)`
    )
      .bind(id, JSON.stringify(initialCampaign.stages), now)
      .run();

    const created = await env.DB.prepare(
      `SELECT id, username, display_name, is_guest, avatar_id, elo, wins, losses, draws, created_at, updated_at
       FROM users WHERE id = ?1`
    )
      .bind(id)
      .first<UserRow>();

    return jsonResponse(
      {
        ok: true,
        authToken,
        user: created ? toPublicUser(created) : null,
        campaignProgress: initialCampaign,
      },
      201
    );
  }

  if (action === 'login') {
    const username = validateUsername(body.username);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password) {
      return jsonResponse({ ok: false, error: 'Username dan password wajib diisi.' }, 400);
    }

    const user = await env.DB.prepare(
      `SELECT id, username, display_name, password_hash, is_guest, avatar_id, elo, wins, losses, draws, auth_token, created_at, updated_at
       FROM users WHERE username = ?1`
    )
      .bind(username)
      .first<UserRow>();

    if (!user || user.is_guest === 1) {
      return jsonResponse({ ok: false, error: 'Username atau password salah.' }, 401);
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      return jsonResponse({ ok: false, error: 'Username atau password salah.' }, 401);
    }

    const newToken = generateAuthToken();
    await createUserSession(env.DB, user.id, newToken, now);
    await env.DB.prepare('UPDATE users SET updated_at = ?1 WHERE id = ?2')
      .bind(now, user.id)
      .run();

    const progressRow = await env.DB.prepare(
      'SELECT user_id, unlocked_stage, stage_stars, updated_at FROM campaign_progress WHERE user_id = ?1'
    )
      .bind(user.id)
      .first<CampaignProgressRow>();

    return jsonResponse({
      ok: true,
      authToken: newToken,
      user: toPublicUser({ ...user, updated_at: now }),
      campaignProgress: parseCampaignRow(progressRow),
    });
  }

  if (action === 'guest') {
    const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 6);
    const id = crypto.randomUUID();
    const username = `guest_${suffix}`;
    const displayName = `Tamu ${suffix.slice(0, 4).toUpperCase()}`;
    const randomPass = generateAuthToken();
    const passwordHash = await hashPassword(randomPass);
    const authToken = generateAuthToken();
    const avatarId =
      typeof body.avatarId === 'string' && VALID_AVATARS.has(body.avatarId)
        ? body.avatarId
        : 'iron-pawn';

    await env.DB.prepare(
      `INSERT INTO users (id, username, display_name, password_hash, is_guest, avatar_id, elo, wins, losses, draws, auth_token, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, 1, ?5, 800, 0, 0, 0, ?6, ?7, ?8)`
    )
      .bind(id, username, displayName, passwordHash, avatarId, authToken, now, now)
      .run();

    await createUserSession(env.DB, id, authToken, now);

    const initialCampaign = parseCampaignRow(null);
    await env.DB.prepare(
      `INSERT INTO campaign_progress (user_id, unlocked_stage, stage_stars, updated_at)
       VALUES (?1, 1, ?2, ?3)`
    )
      .bind(id, JSON.stringify(initialCampaign.stages), now)
      .run();

    const created = await env.DB.prepare(
      `SELECT id, username, display_name, is_guest, avatar_id, elo, wins, losses, draws, created_at, updated_at
       FROM users WHERE id = ?1`
    )
      .bind(id)
      .first<UserRow>();

    return jsonResponse(
      {
        ok: true,
        authToken,
        user: created ? toPublicUser(created) : null,
        campaignProgress: initialCampaign,
      },
      201
    );
  }

  if (action === 'upgrade') {
    const session = await authenticateRequest(request, env);
    if (!session) {
      return jsonResponse({ ok: false, error: 'Token sesi tidak valid.' }, 401);
    }

    const guestUser = session.user;
    if (guestUser.is_guest !== 1) {
      return jsonResponse({ ok: false, error: 'Akun ini sudah berstatus permanen.' }, 400);
    }

    const username = validateUsername(body.username);
    const displayName = validateDisplayName(body.displayName ?? body.display_name);
    const password = validatePassword(body.password);

    if (!username) {
      return jsonResponse(
        { ok: false, error: 'Username harus 3–24 karakter (huruf, angka, atau _).' },
        400
      );
    }
    if (!displayName) {
      return jsonResponse({ ok: false, error: 'Nama tampilan harus 2–32 karakter.' }, 400);
    }
    if (!password) {
      return jsonResponse({ ok: false, error: 'Password minimal 6 karakter.' }, 400);
    }

    const taken = await env.DB.prepare(
      'SELECT id FROM users WHERE username = ?1 AND id != ?2'
    )
      .bind(username, guestUser.id)
      .first<{ id: string }>();
    if (taken) {
      return jsonResponse({ ok: false, error: 'Username sudah digunakan.' }, 409);
    }

    const passwordHash = await hashPassword(password);
    const newToken = generateAuthToken();

    await env.DB.prepare(
      `UPDATE users
       SET username = ?1, display_name = ?2, password_hash = ?3, is_guest = 0, updated_at = ?4
       WHERE id = ?5`
    )
      .bind(username, displayName, passwordHash, now, guestUser.id)
      .run();

    await createUserSession(env.DB, guestUser.id, newToken, now);
    await revokeSessionToken(env.DB, session.token);

    const upgraded = await env.DB.prepare(
      `SELECT id, username, display_name, is_guest, avatar_id, elo, wins, losses, draws, created_at, updated_at
       FROM users WHERE id = ?1`
    )
      .bind(guestUser.id)
      .first<UserRow>();

    const progressRow = await env.DB.prepare(
      'SELECT user_id, unlocked_stage, stage_stars, updated_at FROM campaign_progress WHERE user_id = ?1'
    )
      .bind(guestUser.id)
      .first<CampaignProgressRow>();

    return jsonResponse({
      ok: true,
      authToken: newToken,
      user: upgraded ? toPublicUser(upgraded) : null,
      campaignProgress: parseCampaignRow(progressRow),
    });
  }

  if (action === 'logout') {
    const token = extractBearerToken(request);
    if (token) {
      await revokeSessionToken(env.DB, token);
    }
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ ok: false, error: 'Action autentikasi tidak dikenali.' }, 400);
};
