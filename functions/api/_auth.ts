import { extractBearerToken } from './_crypto';
import type { D1Database, Env, UserRow } from './_types';

export interface AuthenticatedSession {
  user: UserRow;
  token: string;
}

const CREATE_SESSIONS_TABLE_SQL = `CREATE TABLE IF NOT EXISTS user_sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL
)`;

const CREATE_SESSIONS_INDEX_SQL = `CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id)`;

let sessionsSchemaEnsured = false;

/**
 * Ensures the multi-device `user_sessions` table exists at runtime
 * without requiring a manual D1 migration.
 */
export async function ensureSessionsTable(db: D1Database): Promise<void> {
  if (sessionsSchemaEnsured) return;
  try {
    await db.prepare(CREATE_SESSIONS_TABLE_SQL).run();
    await db.prepare(CREATE_SESSIONS_INDEX_SQL).run();
    sessionsSchemaEnsured = true;
  } catch {
    // Allow retry on subsequent requests if a transient D1 error occurred
  }
}

/**
 * Stores a new device session token without removing tokens from other devices.
 */
export async function createUserSession(
  db: D1Database,
  userId: string,
  token: string,
  createdAt: string
): Promise<void> {
  await ensureSessionsTable(db);
  await db
    .prepare(
      `INSERT OR REPLACE INTO user_sessions (token, user_id, created_at)
       VALUES (?1, ?2, ?3)`
    )
    .bind(token, userId, createdAt)
    .run();
}

/**
 * Revokes only the caller's session token so other signed-in devices stay active.
 */
export async function revokeSessionToken(db: D1Database, token: string): Promise<void> {
  await ensureSessionsTable(db);
  try {
    await db.prepare('DELETE FROM user_sessions WHERE token = ?1').bind(token).run();
  } catch {
    // Ignore if row is already absent
  }
  try {
    await db
      .prepare('UPDATE users SET auth_token = NULL WHERE auth_token = ?1')
      .bind(token)
      .run();
  } catch {
    // Ignore legacy column update errors
  }
}

/**
 * Authenticates a Bearer token across `user_sessions` (multi-device)
 * with graceful backward-compatible fallback to legacy `users.auth_token`.
 */
export async function authenticateRequest(
  request: Request,
  env: Env
): Promise<AuthenticatedSession | null> {
  const token = extractBearerToken(request);
  if (!token || !env?.DB) return null;

  await ensureSessionsTable(env.DB);

  try {
    const multiSessionUser = await env.DB.prepare(
      `SELECT u.id, u.username, u.display_name, u.is_guest, u.avatar_id,
              u.elo, u.wins, u.losses, u.draws, u.created_at, u.updated_at
       FROM user_sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.token = ?1`
    )
      .bind(token)
      .first<UserRow>();

    if (multiSessionUser) {
      return { user: multiSessionUser, token };
    }
  } catch {
    // Fall back to legacy single-token column if JOIN fails unexpectedly
  }

  const legacyUser = await env.DB.prepare(
    `SELECT id, username, display_name, is_guest, avatar_id,
            elo, wins, losses, draws, created_at, updated_at
     FROM users WHERE auth_token = ?1`
  )
    .bind(token)
    .first<UserRow>();

  if (!legacyUser) return null;

  // Best-effort backfill into user_sessions so subsequent checks stay unified
  try {
    await createUserSession(env.DB, legacyUser.id, token, new Date().toISOString());
  } catch {
    // Non-fatal
  }

  return { user: legacyUser, token };
}
