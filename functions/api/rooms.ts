import { authenticateRequest } from './_auth';
import { jsonResponse } from './_crypto';
import type { Env, PagesFunction } from './_types';

const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED_TIME_CONTROLS = new Set([0, 60, 180, 300, 600]);
const DEFAULT_TIME_CONTROL_SEC = 300;
const ALLOWED_EMOTES = new Set(['😂', '🔥', '😱', '👏', 'GG!', 'Waduh!', 'Oops!']);
const EMOTE_COOLDOWN_MS = 2000;
const CHAT_COOLDOWN_MS = 1000;
const CHAT_MAX_LENGTH = 200;
const CHAT_FETCH_LIMIT = 50;
const VOICE_COOLDOWN_MS = 1000;
const VOICE_MAX_DATA_URL_LENGTH = 850000;
const VOICE_MIN_DURATION_MS = 400;
const VOICE_MAX_DURATION_MS = 10500;
const VOICE_FETCH_LIMIT = 15;
const TIMEOUT_TOLERANCE_MS = 500;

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

interface RoomEmote {
  id: string;
  senderId: string;
  content: string;
  ts: number;
}

interface RoomMeta {
  timeControlSec: number;
  whiteTimeMs: number;
  blackTimeMs: number;
  turnStartedAt: number | null;
  drawOfferBy: string | null;
  rematchRequestedBy: string | null;
  rematchRoomCode: string | null;
  lastEmote: RoomEmote | null;
}

interface RoomWithMeta extends RoomRow {
  meta: RoomMeta;
}

interface RoomMessageRow {
  id: string;
  room_code: string;
  sender_id: string;
  sender_name: string;
  text: string;
  created_at: number;
}

interface RoomVoiceNoteRow {
  id: string;
  room_code: string;
  sender_id: string;
  sender_name: string;
  audio_data: string;
  duration_ms: number;
  created_at: number;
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

function normalizeTimeControlSec(raw: unknown, fallback = DEFAULT_TIME_CONTROL_SEC): number {
  const num = Number(raw);
  return Number.isFinite(num) && ALLOWED_TIME_CONTROLS.has(num) ? num : fallback;
}

function createMeta(timeControlSec: number, turnStartedAt: number | null = null): RoomMeta {
  const safeSec = normalizeTimeControlSec(timeControlSec, 0);
  const initialMs = safeSec * 1000;
  return {
    timeControlSec: safeSec,
    whiteTimeMs: initialMs,
    blackTimeMs: initialMs,
    turnStartedAt: safeSec > 0 ? turnStartedAt : null,
    drawOfferBy: null,
    rematchRequestedBy: null,
    rematchRoomCode: null,
    lastEmote: null,
  };
}

function parseMetaJson(raw: string | null | undefined): RoomMeta {
  if (!raw) return createMeta(0, null);
  try {
    const r = JSON.parse(raw) as Record<string, unknown>;
    const timeControlSec = normalizeTimeControlSec(r.timeControlSec, 0);
    const fallbackMs = timeControlSec * 1000;
    const whiteRaw = Number(r.whiteTimeMs);
    const blackRaw = Number(r.blackTimeMs);
    const turnStartRaw =
      r.turnStartedAt === null || r.turnStartedAt === undefined ? null : Number(r.turnStartedAt);
    const rematchCode = normalizeCode(r.rematchRoomCode);

    let lastEmote: RoomEmote | null = null;
    if (r.lastEmote && typeof r.lastEmote === 'object') {
      const e = r.lastEmote as Record<string, unknown>;
      if (
        typeof e.id === 'string' &&
        typeof e.senderId === 'string' &&
        typeof e.content === 'string' &&
        ALLOWED_EMOTES.has(e.content) &&
        Number.isFinite(Number(e.ts))
      ) {
        lastEmote = {
          id: e.id.slice(0, 64),
          senderId: e.senderId.slice(0, 128),
          content: e.content,
          ts: Math.floor(Number(e.ts)),
        };
      }
    }

    return {
      timeControlSec,
      whiteTimeMs:
        timeControlSec > 0 && Number.isFinite(whiteRaw) ? Math.max(0, Math.floor(whiteRaw)) : fallbackMs,
      blackTimeMs:
        timeControlSec > 0 && Number.isFinite(blackRaw) ? Math.max(0, Math.floor(blackRaw)) : fallbackMs,
      turnStartedAt:
        timeControlSec > 0 && turnStartRaw !== null && Number.isFinite(turnStartRaw) && turnStartRaw > 0
          ? Math.floor(turnStartRaw)
          : null,
      drawOfferBy: typeof r.drawOfferBy === 'string' && r.drawOfferBy ? r.drawOfferBy : null,
      rematchRequestedBy:
        typeof r.rematchRequestedBy === 'string' && r.rematchRequestedBy ? r.rematchRequestedBy : null,
      rematchRoomCode: rematchCode,
      lastEmote,
    };
  } catch {
    return createMeta(0, null);
  }
}

let roomMetaTableReady = false;
let roomMessagesTableReady = false;
let roomVoiceNotesTableReady = false;

async function ensureRoomMetaTable(db: Env['DB']): Promise<void> {
  if (roomMetaTableReady) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS room_meta (
         room_code TEXT PRIMARY KEY,
         meta_json TEXT NOT NULL
       )`
    )
    .run();
  roomMetaTableReady = true;
}

async function ensureRoomMessagesTable(db: Env['DB']): Promise<void> {
  if (roomMessagesTableReady) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS room_messages (
         id TEXT PRIMARY KEY,
         room_code TEXT NOT NULL,
         sender_id TEXT NOT NULL,
         sender_name TEXT NOT NULL,
         text TEXT NOT NULL,
         created_at INTEGER NOT NULL
       )`
    )
    .run();
  await db
    .prepare(
      'CREATE INDEX IF NOT EXISTS idx_room_messages_room_created ON room_messages(room_code, created_at)'
    )
    .run();
  roomMessagesTableReady = true;
}

async function ensureRoomVoiceNotesTable(db: Env['DB']): Promise<void> {
  if (roomVoiceNotesTableReady) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS room_voice_notes (
         id TEXT PRIMARY KEY,
         room_code TEXT NOT NULL,
         sender_id TEXT NOT NULL,
         sender_name TEXT NOT NULL,
         audio_data TEXT NOT NULL,
         duration_ms INTEGER NOT NULL,
         created_at INTEGER NOT NULL
       )`
    )
    .run();
  await db
    .prepare(
      'CREATE INDEX IF NOT EXISTS idx_room_voice_notes_room_created ON room_voice_notes(room_code, created_at)'
    )
    .run();
  roomVoiceNotesTableReady = true;
}

function sanitizeChatText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, CHAT_MAX_LENGTH);
}

function sanitizeAudioDataUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 32 || trimmed.length > VOICE_MAX_DATA_URL_LENGTH) return null;
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx <= 0) return null;
  let header = trimmed.slice(0, commaIdx);
  const base64Payload = trimmed.slice(commaIdx + 1).replace(/\s+/g, '');
  if (/^data:video\/mp4(?:;[a-z0-9=._+-]+)*;base64$/i.test(header)) {
    header = 'data:audio/mp4;base64';
  }
  if (
    !/^data:audio\/(?:mp4|webm|ogg|mpeg|mp3|aac|wav|x-wav|x-m4a|3gpp)(?:;[a-z0-9=._+-]+)*;base64$/i.test(
      header
    )
  ) {
    return null;
  }
  if (!base64Payload || base64Payload.length > VOICE_MAX_DATA_URL_LENGTH) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(base64Payload)) return null;
  return `${header},${base64Payload}`;
}

function normalizeMessageId(raw: unknown): string {
  if (typeof raw === 'string') {
    const clean = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (clean.length >= 6) return clean;
  }
  return crypto.randomUUID();
}

async function getRecentRoomMessages(
  db: Env['DB'],
  roomCode: string
): Promise<RoomMessageRow[]> {
  await ensureRoomMessagesTable(db);
  const res = await db
    .prepare(
      `SELECT id, room_code, sender_id, sender_name, text, created_at
       FROM (
         SELECT id, room_code, sender_id, sender_name, text, created_at
         FROM room_messages
         WHERE room_code = ?1
         ORDER BY created_at DESC
         LIMIT ?2
       )
       ORDER BY created_at ASC`
    )
    .bind(roomCode, CHAT_FETCH_LIMIT)
    .all<RoomMessageRow>();
  return res.results ?? [];
}

async function getRecentRoomVoiceNotes(
  db: Env['DB'],
  roomCode: string
): Promise<RoomVoiceNoteRow[]> {
  await ensureRoomVoiceNotesTable(db);
  const res = await db
    .prepare(
      `SELECT id, room_code, sender_id, sender_name, audio_data, duration_ms, created_at
       FROM (
         SELECT id, room_code, sender_id, sender_name, audio_data, duration_ms, created_at
         FROM room_voice_notes
         WHERE room_code = ?1
         ORDER BY created_at DESC
         LIMIT ?2
       )
       ORDER BY created_at ASC`
    )
    .bind(roomCode, VOICE_FETCH_LIMIT)
    .all<RoomVoiceNoteRow>();
  return res.results ?? [];
}

async function getRoomMeta(db: Env['DB'], roomCode: string): Promise<RoomMeta> {
  await ensureRoomMetaTable(db);
  const row = await db
    .prepare('SELECT meta_json FROM room_meta WHERE room_code = ?1')
    .bind(roomCode)
    .first<{ meta_json: string }>();
  return parseMetaJson(row?.meta_json);
}

async function saveRoomMeta(db: Env['DB'], roomCode: string, meta: RoomMeta): Promise<void> {
  await ensureRoomMetaTable(db);
  await db
    .prepare('INSERT OR REPLACE INTO room_meta (room_code, meta_json) VALUES (?1, ?2)')
    .bind(roomCode, JSON.stringify(meta))
    .run();
}

async function attachMetaToRooms(db: Env['DB'], rooms: RoomRow[]): Promise<RoomWithMeta[]> {
  if (rooms.length === 0) return [];
  await ensureRoomMetaTable(db);
  const placeholders = rooms.map((_, idx) => `?${idx + 1}`).join(', ');
  const metaRows = await db
    .prepare(`SELECT room_code, meta_json FROM room_meta WHERE room_code IN (${placeholders})`)
    .bind(...rooms.map((r) => r.room_code))
    .all<{ room_code: string; meta_json: string }>();

  const metaMap = new Map<string, RoomMeta>();
  for (const row of metaRows.results ?? []) {
    metaMap.set(row.room_code, parseMetaJson(row.meta_json));
  }

  return rooms.map((room) => ({
    ...room,
    meta: metaMap.get(room.room_code) ?? createMeta(0, null),
  }));
}

async function getRoomWithMeta(db: Env['DB'], roomCode: string): Promise<RoomWithMeta | null> {
  const room = await db
    .prepare(
      `SELECT room_code, host_id, host_name, host_avatar, host_elo,
              guest_id, guest_name, guest_avatar, guest_elo,
              host_color, fen, pgn, last_move_json, turn, status,
              winner, end_reason, move_count, created_at, updated_at
       FROM rooms WHERE room_code = ?1`
    )
    .bind(roomCode)
    .first<RoomRow>();
  if (!room) return null;
  const meta = await getRoomMeta(db, roomCode);
  return { ...room, meta };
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

    const rooms = await attachMetaToRooms(env.DB, result.results ?? []);
    return jsonResponse({
      ok: true,
      rooms,
    });
  }

  const code = normalizeCode(codeParam);
  if (!code) {
    return jsonResponse({ ok: false, error: 'Kode room tidak valid (6 karakter).' }, 400);
  }

  const room = await getRoomWithMeta(env.DB, code);
  if (!room) {
    return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
  }

  const [messages, voiceNotes] = await Promise.all([
    getRecentRoomMessages(env.DB, code),
    getRecentRoomVoiceNotes(env.DB, code),
  ]);
  return jsonResponse({ ok: true, room, messages, voiceNotes });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: 'Database D1 belum terhubung.' }, 503);
  }

  const session = await authenticateRequest(request, env);
  if (!session) {
    return jsonResponse(
      { ok: false, error: 'Silakan masuk terlebih dahulu untuk bermain online.' },
      401
    );
  }
  const user = session.user;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Format JSON tidak valid.' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action.toLowerCase() : '';
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();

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
    const timeControlSec = normalizeTimeControlSec(body.timeControlSec, DEFAULT_TIME_CONTROL_SEC);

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

    const meta = createMeta(timeControlSec, null);
    await saveRoomMeta(env.DB, roomCode, meta);

    const created = await getRoomWithMeta(env.DB, roomCode);
    return jsonResponse({ ok: true, room: created }, 201);
  }

  if (action === 'join') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid (6 karakter).' }, 400);
    }

    const existing = await getRoomWithMeta(env.DB, code);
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

    if (existing.meta.timeControlSec > 0 && existing.meta.turnStartedAt === null) {
      await saveRoomMeta(env.DB, code, {
        ...existing.meta,
        turnStartedAt: nowMs,
      });
    }

    const updated = await getRoomWithMeta(env.DB, code);
    return jsonResponse({ ok: true, room: updated });
  }

  if (action === 'move') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid.' }, 400);
    }

    const room = await getRoomWithMeta(env.DB, code);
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
    const fen =
      typeof body.fen === 'string' && body.fen.trim().length > 10 && body.fen.length < 180
        ? body.fen.trim()
        : null;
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
      .bind(fen, pgn, lastMoveJson, nextTurn, rawStatus, winner, endReason, now, code, myColor)
      .run();

    if ((moveRes.meta?.changes ?? 0) === 0) {
      return jsonResponse({ ok: false, error: 'Giliran telah berubah, coba segarkan room.' }, 409);
    }

    // Update clocks and clear any active draw offer on every move
    const nextMeta: RoomMeta = {
      ...room.meta,
      drawOfferBy: null,
    };
    if (nextMeta.timeControlSec > 0) {
      const elapsed =
        nextMeta.turnStartedAt !== null && nextMeta.turnStartedAt > 0
          ? Math.max(0, nowMs - nextMeta.turnStartedAt)
          : 0;
      if (myColor === 'w') {
        nextMeta.whiteTimeMs = Math.max(0, nextMeta.whiteTimeMs - elapsed);
      } else {
        nextMeta.blackTimeMs = Math.max(0, nextMeta.blackTimeMs - elapsed);
      }
      nextMeta.turnStartedAt = rawStatus === 'playing' ? nowMs : null;
    }
    await saveRoomMeta(env.DB, code, nextMeta);

    if (rawStatus === 'finished' && winner) {
      await applyMatchStatsToUsers(env, room, winner, now);
    }

    const updated = await getRoomWithMeta(env.DB, code);
    return jsonResponse({ ok: true, room: updated });
  }

  if (action === 'offer_draw') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid.' }, 400);
    }
    const room = await getRoomWithMeta(env.DB, code);
    if (!room) {
      return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
    }
    if (room.status !== 'playing') {
      return jsonResponse({ ok: false, error: 'Pertandingan tidak sedang berlangsung.' }, 409);
    }
    if (room.host_id !== user.id && room.guest_id !== user.id) {
      return jsonResponse({ ok: false, error: 'Kamu bukan pemain dalam room ini.' }, 403);
    }

    const nextMeta: RoomMeta = {
      ...room.meta,
      drawOfferBy: user.id,
    };
    await saveRoomMeta(env.DB, code, nextMeta);
    await env.DB.prepare('UPDATE rooms SET updated_at = ?1 WHERE room_code = ?2')
      .bind(now, code)
      .run();

    const updated = await getRoomWithMeta(env.DB, code);
    return jsonResponse({ ok: true, room: updated });
  }

  if (action === 'respond_draw') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    const response = body.response === 'accept' ? 'accept' : body.response === 'decline' ? 'decline' : null;
    if (!code || !response) {
      return jsonResponse({ ok: false, error: 'Permintaan respons remis tidak valid.' }, 400);
    }
    const room = await getRoomWithMeta(env.DB, code);
    if (!room) {
      return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
    }
    if (room.status !== 'playing') {
      return jsonResponse({ ok: false, error: 'Pertandingan tidak sedang berlangsung.' }, 409);
    }
    if (room.host_id !== user.id && room.guest_id !== user.id) {
      return jsonResponse({ ok: false, error: 'Kamu bukan pemain dalam room ini.' }, 403);
    }
    if (!room.meta.drawOfferBy || room.meta.drawOfferBy === user.id) {
      return jsonResponse({ ok: false, error: 'Tidak ada tawaran remis dari lawan.' }, 409);
    }

    if (response === 'decline') {
      await saveRoomMeta(env.DB, code, { ...room.meta, drawOfferBy: null });
      await env.DB.prepare('UPDATE rooms SET updated_at = ?1 WHERE room_code = ?2')
        .bind(now, code)
        .run();
      const updated = await getRoomWithMeta(env.DB, code);
      return jsonResponse({ ok: true, room: updated });
    }

    const res = await env.DB.prepare(
      `UPDATE rooms
       SET status = 'finished', winner = 'draw', end_reason = 'draw_agreement', updated_at = ?1
       WHERE room_code = ?2 AND status = 'playing'`
    )
      .bind(now, code)
      .run();

    await saveRoomMeta(env.DB, code, {
      ...room.meta,
      drawOfferBy: null,
      turnStartedAt: null,
    });

    if ((res.meta?.changes ?? 0) > 0) {
      await applyMatchStatsToUsers(env, room, 'draw', now);
    }

    const updated = await getRoomWithMeta(env.DB, code);
    return jsonResponse({ ok: true, room: updated });
  }

  if (action === 'timeout') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid.' }, 400);
    }
    const room = await getRoomWithMeta(env.DB, code);
    if (!room) {
      return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
    }
    if (room.host_id !== user.id && room.guest_id !== user.id) {
      return jsonResponse({ ok: false, error: 'Kamu bukan pemain dalam room ini.' }, 403);
    }
    if (room.status !== 'playing') {
      return jsonResponse({ ok: true, room });
    }
    if (room.meta.timeControlSec <= 0 || room.meta.turnStartedAt === null) {
      return jsonResponse({ ok: false, error: 'Room ini tidak menggunakan timer.' }, 409);
    }

    const elapsed = Math.max(0, nowMs - room.meta.turnStartedAt);
    const activeRemaining =
      room.turn === 'w' ? room.meta.whiteTimeMs - elapsed : room.meta.blackTimeMs - elapsed;

    if (activeRemaining > TIMEOUT_TOLERANCE_MS) {
      return jsonResponse({ ok: false, error: 'Waktu giliran belum habis.' }, 409);
    }

    const loserColor: 'w' | 'b' = room.turn === 'b' ? 'b' : 'w';
    const winnerColor: 'w' | 'b' = loserColor === 'w' ? 'b' : 'w';

    const res = await env.DB.prepare(
      `UPDATE rooms
       SET status = 'finished', winner = ?1, end_reason = 'timeout', updated_at = ?2
       WHERE room_code = ?3 AND status = 'playing'`
    )
      .bind(winnerColor, now, code)
      .run();

    await saveRoomMeta(env.DB, code, {
      ...room.meta,
      whiteTimeMs: loserColor === 'w' ? 0 : room.meta.whiteTimeMs,
      blackTimeMs: loserColor === 'b' ? 0 : room.meta.blackTimeMs,
      turnStartedAt: null,
      drawOfferBy: null,
    });

    if ((res.meta?.changes ?? 0) > 0) {
      await applyMatchStatsToUsers(env, room, winnerColor, now);
    }

    const updated = await getRoomWithMeta(env.DB, code);
    return jsonResponse({ ok: true, room: updated });
  }

  if (action === 'request_rematch') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid.' }, 400);
    }
    const room = await getRoomWithMeta(env.DB, code);
    if (!room) {
      return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
    }
    if (room.host_id !== user.id && room.guest_id !== user.id) {
      return jsonResponse({ ok: false, error: 'Kamu bukan pemain dalam room ini.' }, 403);
    }
    if (room.status !== 'finished' || !room.guest_id) {
      return jsonResponse({ ok: false, error: 'Rematch hanya tersedia setelah pertandingan selesai.' }, 409);
    }

    if (room.meta.rematchRoomCode) {
      const existingRematch = await getRoomWithMeta(env.DB, room.meta.rematchRoomCode);
      if (existingRematch) {
        return jsonResponse({ ok: true, room, rematchRoom: existingRematch });
      }
    }

    if (!room.meta.rematchRequestedBy || room.meta.rematchRequestedBy === user.id) {
      await saveRoomMeta(env.DB, code, {
        ...room.meta,
        rematchRequestedBy: user.id,
      });
      await env.DB.prepare('UPDATE rooms SET updated_at = ?1 WHERE room_code = ?2')
        .bind(now, code)
        .run();
      const updated = await getRoomWithMeta(env.DB, code);
      return jsonResponse({ ok: true, room: updated });
    }

    // Both players agreed to rematch — create a fresh playing room with swapped colors
    let newRoomCode = generateCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const taken = await env.DB.prepare('SELECT room_code FROM rooms WHERE room_code = ?1')
        .bind(newRoomCode)
        .first<{ room_code: string }>();
      if (!taken) break;
      newRoomCode = generateCode();
    }

    const hostUser = await env.DB.prepare('SELECT elo FROM users WHERE id = ?1')
      .bind(room.host_id)
      .first<{ elo: number }>();
    const guestUser = await env.DB.prepare('SELECT elo FROM users WHERE id = ?1')
      .bind(room.guest_id)
      .first<{ elo: number }>();

    const swappedHostColor: 'w' | 'b' = room.host_color === 'w' ? 'b' : 'w';

    await env.DB.prepare(
      `INSERT INTO rooms (
         room_code, host_id, host_name, host_avatar, host_elo,
         guest_id, guest_name, guest_avatar, guest_elo,
         host_color, fen, pgn, last_move_json, turn, status,
         winner, end_reason, move_count, created_at, updated_at
       ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, '', NULL, 'w', 'playing', NULL, NULL, 0, ?12, ?13)`
    )
      .bind(
        newRoomCode,
        room.host_id,
        room.host_name,
        room.host_avatar,
        hostUser?.elo ?? room.host_elo,
        room.guest_id,
        room.guest_name,
        room.guest_avatar,
        guestUser?.elo ?? room.guest_elo ?? 800,
        swappedHostColor,
        INITIAL_FEN,
        now,
        now
      )
      .run();

    const rematchMeta = createMeta(
      room.meta.timeControlSec,
      room.meta.timeControlSec > 0 ? nowMs : null
    );
    await saveRoomMeta(env.DB, newRoomCode, rematchMeta);
    await saveRoomMeta(env.DB, code, {
      ...room.meta,
      rematchRequestedBy: null,
      rematchRoomCode: newRoomCode,
    });
    await env.DB.prepare('UPDATE rooms SET updated_at = ?1 WHERE room_code = ?2')
      .bind(now, code)
      .run();

    const updatedOld = await getRoomWithMeta(env.DB, code);
    const createdRematch = await getRoomWithMeta(env.DB, newRoomCode);
    return jsonResponse({ ok: true, room: updatedOld, rematchRoom: createdRematch }, 201);
  }

  if (action === 'send_emote') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (!code || !ALLOWED_EMOTES.has(content)) {
      return jsonResponse({ ok: false, error: 'Emote tidak valid.' }, 400);
    }

    const room = await getRoomWithMeta(env.DB, code);
    if (!room) {
      return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
    }
    if (room.host_id !== user.id && room.guest_id !== user.id) {
      return jsonResponse({ ok: false, error: 'Kamu bukan pemain dalam room ini.' }, 403);
    }
    if (
      room.meta.lastEmote &&
      room.meta.lastEmote.senderId === user.id &&
      nowMs - room.meta.lastEmote.ts < EMOTE_COOLDOWN_MS
    ) {
      return jsonResponse({ ok: false, error: 'Tunggu sebentar sebelum mengirim emote lagi.' }, 429);
    }

    const emoteId = `${nowMs}_${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`;
    await saveRoomMeta(env.DB, code, {
      ...room.meta,
      lastEmote: {
        id: emoteId,
        senderId: user.id,
        content,
        ts: nowMs,
      },
    });
    await env.DB.prepare('UPDATE rooms SET updated_at = ?1 WHERE room_code = ?2')
      .bind(now, code)
      .run();

    const updated = await getRoomWithMeta(env.DB, code);
    return jsonResponse({ ok: true, room: updated });
  }

  if (action === 'send_chat') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    const text = sanitizeChatText(body.text);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid.' }, 400);
    }
    if (!text) {
      return jsonResponse({ ok: false, error: 'Pesan tidak boleh kosong.' }, 400);
    }

    const room = await getRoomWithMeta(env.DB, code);
    if (!room) {
      return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
    }
    if (room.host_id !== user.id && room.guest_id !== user.id) {
      return jsonResponse({ ok: false, error: 'Kamu bukan pemain dalam room ini.' }, 403);
    }

    await ensureRoomMessagesTable(env.DB);
    const msgId = normalizeMessageId(body.id);

    const existingMsg = await env.DB.prepare(
      'SELECT id, room_code, sender_id, sender_name, text, created_at FROM room_messages WHERE id = ?1'
    )
      .bind(msgId)
      .first<RoomMessageRow>();

    if (existingMsg && existingMsg.room_code === code && existingMsg.sender_id === user.id) {
      const messages = await getRecentRoomMessages(env.DB, code);
      return jsonResponse({ ok: true, message: existingMsg, messages });
    }

    const lastBySender = await env.DB.prepare(
      'SELECT created_at FROM room_messages WHERE room_code = ?1 AND sender_id = ?2 ORDER BY created_at DESC LIMIT 1'
    )
      .bind(code, user.id)
      .first<{ created_at: number }>();

    if (lastBySender && nowMs - lastBySender.created_at < CHAT_COOLDOWN_MS) {
      return jsonResponse(
        { ok: false, error: 'Tunggu sebentar sebelum mengirim pesan lagi.' },
        429
      );
    }

    const safeSenderName =
      typeof user.display_name === 'string' && user.display_name.trim()
        ? user.display_name.trim().slice(0, 48)
        : 'Player';

    await env.DB.prepare(
      `INSERT OR IGNORE INTO room_messages (id, room_code, sender_id, sender_name, text, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
    )
      .bind(msgId, code, user.id, safeSenderName, text, nowMs)
      .run();

    const saved =
      (await env.DB.prepare(
        'SELECT id, room_code, sender_id, sender_name, text, created_at FROM room_messages WHERE id = ?1'
      )
        .bind(msgId)
        .first<RoomMessageRow>()) ?? {
        id: msgId,
        room_code: code,
        sender_id: user.id,
        sender_name: safeSenderName,
        text,
        created_at: nowMs,
      };

    const messages = await getRecentRoomMessages(env.DB, code);
    return jsonResponse({ ok: true, message: saved, messages }, 201);
  }

  if (action === 'send_voice') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    const audioData = sanitizeAudioDataUrl(body.audioData ?? body.audio_data);
    const rawDuration = Number(body.durationMs ?? body.duration_ms);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid.' }, 400);
    }
    if (!audioData) {
      return jsonResponse({ ok: false, error: 'Format atau ukuran rekaman suara tidak valid.' }, 400);
    }
    if (!Number.isFinite(rawDuration) || rawDuration < VOICE_MIN_DURATION_MS) {
      return jsonResponse({ ok: false, error: 'Durasi rekaman terlalu singkat.' }, 400);
    }
    const durationMs = Math.min(VOICE_MAX_DURATION_MS, Math.round(rawDuration));

    const room = await getRoomWithMeta(env.DB, code);
    if (!room) {
      return jsonResponse({ ok: false, error: 'Room tidak ditemukan.' }, 404);
    }
    if (room.host_id !== user.id && room.guest_id !== user.id) {
      return jsonResponse({ ok: false, error: 'Kamu bukan pemain dalam room ini.' }, 403);
    }

    await ensureRoomVoiceNotesTable(env.DB);
    const noteId = normalizeMessageId(body.id);

    const existingVoice = await env.DB.prepare(
      'SELECT id, room_code, sender_id, sender_name, audio_data, duration_ms, created_at FROM room_voice_notes WHERE id = ?1'
    )
      .bind(noteId)
      .first<RoomVoiceNoteRow>();

    if (existingVoice && existingVoice.room_code === code && existingVoice.sender_id === user.id) {
      const voiceNotes = await getRecentRoomVoiceNotes(env.DB, code);
      return jsonResponse({ ok: true, voiceNote: existingVoice, voiceNotes });
    }

    const lastBySender = await env.DB.prepare(
      'SELECT created_at FROM room_voice_notes WHERE room_code = ?1 AND sender_id = ?2 ORDER BY created_at DESC LIMIT 1'
    )
      .bind(code, user.id)
      .first<{ created_at: number }>();

    if (lastBySender && nowMs - lastBySender.created_at < VOICE_COOLDOWN_MS) {
      return jsonResponse(
        { ok: false, error: 'Tunggu sebentar sebelum mengirim voice note lagi.' },
        429
      );
    }

    const safeSenderName =
      typeof user.display_name === 'string' && user.display_name.trim()
        ? user.display_name.trim().slice(0, 48)
        : 'Player';

    await env.DB.prepare(
      `INSERT OR IGNORE INTO room_voice_notes (id, room_code, sender_id, sender_name, audio_data, duration_ms, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    )
      .bind(noteId, code, user.id, safeSenderName, audioData, durationMs, nowMs)
      .run();

    // Auto-prune oldest clips so max 15 voice notes remain per room
    await env.DB.prepare(
      `DELETE FROM room_voice_notes
       WHERE room_code = ?1
         AND id NOT IN (
           SELECT id FROM room_voice_notes
           WHERE room_code = ?1
           ORDER BY created_at DESC
           LIMIT ?2
         )`
    )
      .bind(code, VOICE_FETCH_LIMIT)
      .run();

    const saved =
      (await env.DB.prepare(
        'SELECT id, room_code, sender_id, sender_name, audio_data, duration_ms, created_at FROM room_voice_notes WHERE id = ?1'
      )
        .bind(noteId)
        .first<RoomVoiceNoteRow>()) ?? {
        id: noteId,
        room_code: code,
        sender_id: user.id,
        sender_name: safeSenderName,
        audio_data: audioData,
        duration_ms: durationMs,
        created_at: nowMs,
      };

    const voiceNotes = await getRecentRoomVoiceNotes(env.DB, code);
    return jsonResponse({ ok: true, voiceNote: saved, voiceNotes }, 201);
  }

  if (action === 'resign' || action === 'cancel') {
    const code = normalizeCode(body.roomCode ?? body.room_code ?? body.code);
    if (!code) {
      return jsonResponse({ ok: false, error: 'Kode room tidak valid.' }, 400);
    }

    const room = await getRoomWithMeta(env.DB, code);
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

      const updated = await getRoomWithMeta(env.DB, code);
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

      await saveRoomMeta(env.DB, code, {
        ...room.meta,
        drawOfferBy: null,
        turnStartedAt: null,
      });

      if ((res.meta?.changes ?? 0) > 0) {
        await applyMatchStatsToUsers(env, room, winner, now);
      }

      const updated = await getRoomWithMeta(env.DB, code);
      return jsonResponse({ ok: true, room: updated });
    }

    return jsonResponse({ ok: true, room });
  }

  return jsonResponse({ ok: false, error: 'Action room tidak dikenali.' }, 400);
};
