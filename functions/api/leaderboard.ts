import { jsonResponse } from './_crypto';
import type { Env, PagesFunction } from './_types';

interface LeaderboardRow {
  id: string;
  username: string;
  display_name: string;
  is_guest: number;
  avatar_id: string;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: 'Database D1 belum terhubung.' }, 503);
  }

  const result = await env.DB.prepare(
    `SELECT id, username, display_name, is_guest, avatar_id, elo, wins, losses, draws
     FROM users
     ORDER BY elo DESC, wins DESC
     LIMIT 20`
  ).all<LeaderboardRow>();

  const rows = result.results ?? [];
  const entries = rows.map((row, index) => ({
    rank: index + 1,
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    isGuest: row.is_guest === 1,
    avatarId: row.avatar_id,
    elo: row.elo,
    wins: row.wins,
    losses: row.losses,
    draws: row.draws,
  }));

  return jsonResponse({
    ok: true,
    entries,
  });
};
