import { extractBearerToken, jsonResponse } from './_crypto';
import type { Env, PagesFunction, UserRow } from './_types';

const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface RoomRow {
  room_code: string;
  host_id: string;
  host_name: string;
  host_avatar: string;
  host_elo: number;
  guest_id: string | null;
  guest_name: string | null;
  guest_avatar: string | null;
  guest_elo: number | null;
  host_color: string;
  fen: string;
  pgn: string;
  last_move_json: string | null;
  turn: string;
  status: string;
  winner: string | null;
  end_reason: string | null;
  move_count: number;
  created_at: string;
  updated_at: string;
}

function generateCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return out;
}

function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return /^[A-Z0-9]{6}$/.test(clean) ? clean : null;
}

function computeEloDelta(
  playerElo: number,
  opponentElo: number,
  result: 'win' | 'draw' | 'loss'
): number {
  const safePlayer = Math.min(3200, Math.max(100, Math.round(playerElo)));
  const safeOpponent = Math.min(3200, Math.max(100, Math.round(opponentElo)));
  const expected = 1 / (1 + Math.pow(10, (safeOpponent - safePlayer) / 400));
  const actual = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
  const raw = Math.round(28 * (actual - expected));
  if (result === 'win' && raw < 4) return 4;
  if (result === 'loss' && raw > -4) return -4;
  return raw;
}

function sanitizeLastMove(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.from !== 'string' || typeof r.to !== 'string') return null;
  if (!/^[a-h][1-8]$/.test(r.from) || !/^[a-h][1-8]$/.test(r.to)) return null;

  const clean: Record<string, string> = {
    from: r.from,
    to: r.to,
  };
  if (r.promotion === 'q' || r.promotion === 'r' || r.promotion === 'b' || r.promotion === 'n') {
    clean.promotion = r.promotion;
  }
  if (typeof r.captured === 'string' && /^[pnbrqk]$/i.test(r.captured)) {
    clean.captured = r.captured.toLowerCase();
  }
  if (typeof r.san === 'string' && r.san.length <= 16) {
    clean.san = r.san;
  }
  return JSON.stringify(clean);
}

async function authenticate(request: Request, env: Env): Promise<UserRow | null> {
  const token = extractBearerToken(request);
  if (!token) return null;
  return env.DB.prepare(
    `SELECT id, username, display_name, is_guest, avatar_id, elo, wins, losses, draws, created_at, updated_at
     FROM users WHERE auth_token = ?1`
  )
    .bind(token)
    .first<UserRow>();
}

async function applyMatchStatsToUsers(
  env: Env,
  room: RoomRow,
  winner: 'w' | 'b' | 'draw',
  now: string
): Promise<void> {
  if (!room.guest_id) return;

  const hostUser = await env.DB.prepare('SELECT id, elo FROM users WHERE id = ?1')
    .bind(room.host_id)
    .first<{ id: string; elo: number }>();
  const guestUser = await env.DB.prepare('SELECT id, elo FROM users WHERE id = ?1')
    .bind(room.guest_id)
    .first<{ id: string; elo: number }>();

  const hostElo = hostUser?.elo ?? room.host_elo;
  const guestElo = guestUser?.elo ?? room.guest_elo ?? 800;

  const hostResult: 'win' | 'draw' | 'loss' =
    winner === 'draw' ? 'draw' : winner === room.host_color ? 'win' : 'loss';
  const guestResult: 'win' | 'draw' | 'loss' =
    winner === 'draw' ? 'draw' : hostResult === 'win' ? 'loss' : 'win';

  const hostDelta = computeEloDelta(hostElo, guestElo, hostResult);
  const guestDelta = computeEloDelta(guestElo, hostElo, guestResult);

  if (hostUser) {
    const nextHostElo = Math.min(3200, Math.max(100, hostElo + hostDelta));
    await env.DB.prepare(
      `UPDATE users
       SET elo = ?1, wins = wins + ?2, draws = draws + ?3, losses = losses + ?4, updated_at = ?5
       WHERE id = ?6`
    )
      .bind(
        nextHostElo,
        hostResult === 'win' ? 1 : 0,
        hostResult === 'draw' ? 1 : 0,
        hostResult === 'loss' ? 1 : 0,
        now,
        hostUser.id
      )
      .run();
  }

  if (guestUser) {
    const nextGuestElo = Math.min(3200, Math.max(100, guestElo + guestDelta));
    await env.DB.prepare(
      `UPDATE users
       SET elo = ?1, wins = wins + ?2, draws = draws + ?3, losses = losses + ?4, updated_at = ?5
       WHERE id = ?6`
    )
      .bind(
        nextGuestElo,
        guestResult === 'win' ? 1 : 0,
        guestResult === 'draw' ? 1 : 0,
        guestResult === 'loss' ? 1 : 0,
        now,
        guestUser.id
      )
      .run();
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: 'Database D1 belum terhubung.' }, 503);
  }

  const url = new URL(request.url);
  const listMode = url.searchParams.get('list');
  const codeParam = url.searchParams.get('code');

  if (listMode === 'open') {
    const result = await env.DB.prepare(
      `SELECT room_code, host_id, host_name, host_avatar, host_elo,
              guest_id, guest_name, guest_avatar, guest_elo,
              host_color, fen, pgn, last_move_json, turn, status,
              winner, end_reason, move_count, created_at, updated_at
       FROM rooms
       WHERE status = 'waiting'
       ORDER BY updated_at DESC
       LIMIT 10`
    ).all<RoomRow>();

    return jsonResponse({
      ok: true,
      rooms: result.results ?? [],
    });
  }

  const code = normalizeCode(codeParam);
  if (!code) {
    return jsonResponse({ ok: false, error: 'Kode room tidak valid (6 karakter).' }, 400);
  }

  const room = await env.DB.prepare(
    `SELECT room_code, host_id, host_name, host_avatar, host_elo,
            guest_id, guest_name, guest_avatar, guest_elo,
            host_color, fen, pgn, last_move_json, turn, status,
            winner, end_reason, move_count, created_at, updated_at
     FROM rooms WHERE room_code = ?1`
  )
    .bind(code)
    .first<RoomRow>();

  if (!room) {
    return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
  }

  return jsonResponse({ ok: true, room });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: 'Database D1 belum terhubung.' }, 503);
  }

  const user = await authenticate(request, env);
  if (!user) {
    return jsonResponse(
      { ok: false, error: 'Silakan masuk terlebih dahulu untuk bermain online.' },
      401
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Format JSON tidak valid.' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action.toLowerCase() : '';
  const now = new Date().toISOString();

  if (action === 'create') {
    const pref = body.hostColor ?? body.host_color;
    const hostColor: 'w' | 'b' =
      pref === 'b'
        ? 'b'
        : pref === 'w'
          ? 'w'
          : crypto.getRandomValues(new Uint8Array(1))[0] % 2 === 0
            ? 'w'
            : 'b';

    let roomCode = generateCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const existing = await env.DB.prepare('SELECT room_code FROM rooms WHERE room_code = ?1')
        .bind(roomCode)
        .first<{ room_code: string }>();
      if (!existing) break;
      roomCode = generateCode();
    }

    await env.DB.prepare(
      `INSERT INTO rooms (
         room_code, host_id, host_name, host_avatar, host_elo,
         guest_id, guest_name, guest_avatar, guest_elo,
         host_color, fen, pgn, last_move_json, turn, status,
         winner, end_reason, move_count, created_at, updated_at
       ) VALUES (?1, ?2, ?3, ?4, ?5, NULL, NULL, NULL, NULL, ?6, ?7, '', NULL, 'w', 'waiting', NULL, NULL, 0, ?8, ?9)`
    )
      .bind(
        roomCode,
        user.id,
        user.display_name,
        user.avatar_id,
        user.elo,
        hostColor,
        INITIAL_FEN,
        now,
        now
      )
      .run();

    const created = await env.DB.prepare('SELECT * FROM rooms WHERE room_code = ?1')
      .bind(roomCode)
      .first<RoomRow>();

    return jsonResponse({ ok: true, room: created }, 201);
  }

  if (action === 'join') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid (6 karakter).' }, 400);
    }

    const existing = await env.DB.prepare('SELECT * FROM rooms WHERE room_code = ?1')
      .bind(code)
      .first<RoomRow>();

    if (!existing) {
      return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
    }
    if (existing.host_id === user.id || existing.guest_id === user.id) {
      return jsonResponse({ ok: true, room: existing });
    }
    if (existing.status !== 'waiting' || existing.guest_id) {
      return jsonResponse({ ok: false, error: 'Room sudah penuh atau telah dimulai.' }, 409);
    }

    const updateRes = await env.DB.prepare(
      `UPDATE rooms
       SET guest_id = ?1, guest_name = ?2, guest_avatar = ?3, guest_elo = ?4,
           status = 'playing', updated_at = ?5
       WHERE room_code = ?6 AND status = 'waiting' AND guest_id IS NULL`
    )
      .bind(user.id, user.display_name, user.avatar_id, user.elo, now, code)
      .run();

    if ((updateRes.meta?.changes ?? 0) === 0) {
      return jsonResponse({ ok: false, error: 'Room sudah diisi pemain lain.' }, 409);
    }

    const updated = await env.DB.prepare('SELECT * FROM rooms WHERE room_code = ?1')
      .bind(code)
      .first<RoomRow>();

    return jsonResponse({ ok: true, room: updated });
  }

  if (action === 'move') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid.' }, 400);
    }

    const room = await env.DB.prepare('SELECT * FROM rooms WHERE room_code = ?1')
      .bind(code)
      .first<RoomRow>();

    if (!room) {
      return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
    }
    if (room.status !== 'playing') {
      return jsonResponse({ ok: false, error: 'Pertandingan belum dimulai atau sudah berakhir.' }, 409);
    }

    const isHost = room.host_id === user.id;
    const isGuest = room.guest_id === user.id;
    if (!isHost && !isGuest) {
      return jsonResponse({ ok: false, error: 'Kamu bukan pemain dalam room ini.' }, 403);
    }

    const myColor = isHost ? room.host_color : room.host_color === 'w' ? 'b' : 'w';
    if (room.turn !== myColor) {
      return jsonResponse({ ok: false, error: 'Bukan giliranmu untuk melangkah.' }, 409);
    }

    const lastMoveJson = sanitizeLastMove(body.lastMove ?? body.last_move_json);
    const fen = typeof body.fen === 'string' && body.fen.trim().length > 10 && body.fen.length < 180 ? body.fen.trim() : null;
    const pgn = typeof body.pgn === 'string' && body.pgn.length < 12000 ? body.pgn : room.pgn;
    const nextTurn = body.turn === 'w' || body.turn === 'b' ? body.turn : myColor === 'w' ? 'b' : 'w';

    if (!lastMoveJson || !fen) {
      return jsonResponse({ ok: false, error: 'Data langkah tidak lengkap.' }, 400);
    }

    const rawStatus = body.status === 'finished' ? 'finished' : 'playing';
    const winner: 'w' | 'b' | 'draw' | null =
      rawStatus === 'finished' &&
      (body.winner === 'w' || body.winner === 'b' || body.winner === 'draw')
        ? body.winner
        : null;
    const endReason =
      rawStatus === 'finished' && typeof body.endReason === 'string'
        ? body.endReason.slice(0, 40)
        : null;

    const moveRes = await env.DB.prepare(
      `UPDATE rooms
       SET fen = ?1, pgn = ?2, last_move_json = ?3, turn = ?4,
           status = ?5, winner = ?6, end_reason = ?7,
           move_count = move_count + 1, updated_at = ?8
       WHERE room_code = ?9 AND status = 'playing' AND turn = ?10`
    )
      .bind(
        fen,
        pgn,
        lastMoveJson,
        nextTurn,
        rawStatus,
        winner,
        endReason,
        now,
        code,
        myColor
      )
      .run();

    if ((moveRes.meta?.changes ?? 0) === 0) {
      return jsonResponse({ ok: false, error: 'Giliran telah berubah, coba segarkan room.' }, 409);
    }

    if (rawStatus === 'finished' && winner) {
      await applyMatchStatsToUsers(env, room, winner, now);
    }

    const updated = await env.DB.prepare('SELECT * FROM rooms WHERE room_code = ?1')
      .bind(code)
      .first<RoomRow>();

    return jsonResponse({ ok: true, room: updated });
  }

  if (action === 'resign' || action === 'cancel') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid.' }, 400);
    }

    const room = await env.DB.prepare('SELECT * FROM rooms WHERE room_code = ?1')
      .bind(code)
      .first<RoomRow>();

    if (!room) {
      return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
    }

    const isHost = room.host_id === user.id;
    const isGuest = room.guest_id === user.id;
    if (!isHost && !isGuest) {
      return jsonResponse({ ok: false, error: 'Kamu bukan pemain dalam room ini.' }, 403);
    }

    if (room.status === 'waiting') {
      if (!isHost) {
        return jsonResponse({ ok: false, error: 'Hanya host yang dapat membatalkan room.' }, 403);
      }
      await env.DB.prepare(
        "UPDATE rooms SET status = 'cancelled', end_reason = 'cancelled', updated_at = ?1 WHERE room_code = ?2"
      )
        .bind(now, code)
        .run();

      const updated = await env.DB.prepare('SELECT * FROM rooms WHERE room_code = ?1')
        .bind(code)
        .first<RoomRow>();
      return jsonResponse({ ok: true, room: updated });
    }

    if (room.status === 'playing') {
      const myColor = isHost ? room.host_color : room.host_color === 'w' ? 'b' : 'w';
      const winner: 'w' | 'b' = myColor === 'w' ? 'b' : 'w';

      const res = await env.DB.prepare(
        `UPDATE rooms
         SET status = 'finished', winner = ?1, end_reason = 'resign', updated_at = ?2
         WHERE room_code = ?3 AND status = 'playing'`
      )
        .bind(winner, now, code)
        .run();

      if ((res.meta?.changes ?? 0) > 0) {
        await applyMatchStatsToUsers(env, room, winner, now);
      }

      const updated = await env.DB.prepare('SELECT * FROM rooms WHERE room_code = ?1')
        .bind(code)
        .first<RoomRow>();
      return jsonResponse({ ok: true, room: updated });
    }

    return jsonResponse({ ok: true, room });
  }

  return jsonResponse({ ok: false, error: 'Action room tidak dikenali.' }, 400);
};
