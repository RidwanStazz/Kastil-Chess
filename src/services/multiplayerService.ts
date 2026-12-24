import { Chess, type Square } from 'chess.js';
import { aiWorkerClient } from '../game/aiWorkerClient';
import {
  CHAT_MAX_MESSAGES,
  createDefaultRoomMeta,
  DEFAULT_TIME_CONTROL_SEC,
  generateRoomCode,
  INITIAL_CHESS_FEN,
  isValidEmoteContent,
  isValidRoomCode,
  mergeRoomChatMessages,
  mergeRoomVoiceNotes,
  normalizeRoomChatMessage,
  normalizeRoomCode,
  normalizeRoomMeta,
  normalizeRoomRecord,
  normalizeRoomVoiceNote,
  normalizeTimeControlSec,
  resolveHostColor,
  sanitizeAudioDataUrl,
  sanitizeChatText,
  SIMULATED_CHAT_REPLIES,
  VOICE_MAX_NOTES,
  VOICE_MAX_SERVER_DATA_URL_LENGTH,
  VOICE_MIN_DURATION_MS,
} from '../game/multiplayerLogic';
import { resolveUnauthorizedAction } from '../game/accountLogic';
import {
  apiRequest,
  clearSession,
  getConnectionMode,
  loadActiveLocalProfile,
  loginAsGuest,
  type ApiFetchResult,
} from './accountService';
import type { PlayerProfile } from '../types/account';
import type { AiDifficultyConfig, ColorPreference, PieceColor, PromotionPiece } from '../types/chess';
import type {
  MultiplayerRoom,
  OpenRoomsResult,
  RoomApiResult,
  RoomChatMessage,
  RoomLastMove,
  RoomVoiceNote,
  TimeControlSec,
} from '../types/multiplayer';

const LOCAL_ROOMS_STORAGE_KEY = 'kastil_chess_local_rooms_v1';
const LOCAL_CHAT_STORAGE_KEY = 'kastil_chess_local_chat_v1';
const LOCAL_VOICE_STORAGE_KEY = 'kastil_chess_local_voice_v1';
const BROADCAST_CHANNEL_NAME = 'kastil_chess_mp';
const MAX_STORED_ROOMS = 25;
const MAX_STORED_VOICE_ROOMS = 8;

const SIMULATED_FRIEND_AI_CONFIG: AiDifficultyConfig = {
  depth: 2,
  quiescenceDepth: 2,
  blunderRate: 0.16,
  topNRandom: 2,
  noiseCp: 22,
  pstWeight: 0.9,
  timeLimitMs: 350,
  thinkMinMs: 700,
  thinkMaxMs: 1100,
};

const SIMULATED_FRIENDS: Array<{
  name: string;
  avatar: PlayerProfile['avatarId'];
  elo: number;
}> = [
  { name: 'Raka (Bot)', avatar: 'crystal-rook', elo: 845 },
  { name: 'Sinta (Bot)', avatar: 'royal-queen', elo: 815 },
  { name: 'Bagas (Bot)', avatar: 'mystic-bishop', elo: 790 },
];

let channelInstance: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!channelInstance) {
    try {
      channelInstance = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return channelInstance;
}

function broadcastRoomUpdate(room: MultiplayerRoom): void {
  const ch = getBroadcastChannel();
  if (!ch) return;
  try {
    ch.postMessage({ type: 'room_updated', room });
  } catch {
    // Ignore channel errors inside restricted WebViews
  }
}

function broadcastChatUpdate(roomCode: string, messages: RoomChatMessage[]): void {
  const ch = getBroadcastChannel();
  if (!ch) return;
  try {
    ch.postMessage({ type: 'room_chat_updated', roomCode, messages });
  } catch {
    // Ignore channel errors inside restricted WebViews
  }
}

function broadcastVoiceUpdate(roomCode: string, voiceNotes: RoomVoiceNote[]): void {
  const ch = getBroadcastChannel();
  if (!ch) return;
  try {
    ch.postMessage({ type: 'room_voice_updated', roomCode, voiceNotes });
  } catch {
    // Ignore channel errors inside restricted WebViews
  }
}

export function subscribeRoomBroadcast(
  onUpdate: (room: MultiplayerRoom) => void
): () => void {
  const ch = getBroadcastChannel();
  if (!ch) return () => {};
  const handler = (event: MessageEvent<{ type?: string; room?: unknown }>) => {
    if (event.data?.type === 'room_updated') {
      const normalized = normalizeRoomRecord(event.data.room);
      if (normalized) {
        onUpdate(normalized);
      }
    }
  };
  ch.addEventListener('message', handler);
  return () => ch.removeEventListener('message', handler);
}

export function subscribeRoomChatBroadcast(
  onChatUpdate: (roomCode: string, messages: RoomChatMessage[]) => void
): () => void {
  const ch = getBroadcastChannel();
  if (!ch) return () => {};
  const handler = (
    event: MessageEvent<{ type?: string; roomCode?: unknown; messages?: unknown }>
  ) => {
    if (event.data?.type === 'room_chat_updated' && typeof event.data.roomCode === 'string') {
      const code = normalizeRoomCode(event.data.roomCode);
      if (!isValidRoomCode(code) || !Array.isArray(event.data.messages)) return;
      const list = event.data.messages
        .map((item) => normalizeRoomChatMessage(item))
        .filter((m): m is RoomChatMessage => m !== null);
      onChatUpdate(code, list);
    }
  };
  ch.addEventListener('message', handler);
  return () => ch.removeEventListener('message', handler);
}

export function subscribeRoomVoiceBroadcast(
  onVoiceUpdate: (roomCode: string, voiceNotes: RoomVoiceNote[]) => void
): () => void {
  const ch = getBroadcastChannel();
  if (!ch) return () => {};
  const handler = (
    event: MessageEvent<{ type?: string; roomCode?: unknown; voiceNotes?: unknown }>
  ) => {
    if (event.data?.type === 'room_voice_updated' && typeof event.data.roomCode === 'string') {
      const code = normalizeRoomCode(event.data.roomCode);
      if (!isValidRoomCode(code) || !Array.isArray(event.data.voiceNotes)) return;
      const list = event.data.voiceNotes
        .map((item) => normalizeRoomVoiceNote(item))
        .filter((n): n is RoomVoiceNote => n !== null);
      onVoiceUpdate(code, list);
    }
  };
  ch.addEventListener('message', handler);
  return () => ch.removeEventListener('message', handler);
}

function loadLocalChatMap(): Record<string, RoomChatMessage[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_CHAT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, RoomChatMessage[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const code = normalizeRoomCode(k);
      if (!isValidRoomCode(code) || !Array.isArray(v)) continue;
      out[code] = mergeRoomChatMessages(
        [],
        v
          .map((item) => normalizeRoomChatMessage(item))
          .filter((m): m is RoomChatMessage => m !== null)
      );
    }
    return out;
  } catch {
    return {};
  }
}

function saveLocalChatMap(map: Record<string, RoomChatMessage[]>): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map)
      .sort((a, b) => {
        const lastA = a[1][a[1].length - 1]?.createdAt ?? 0;
        const lastB = b[1][b[1].length - 1]?.createdAt ?? 0;
        return lastB - lastA;
      })
      .slice(0, MAX_STORED_ROOMS);
    window.localStorage.setItem(
      LOCAL_CHAT_STORAGE_KEY,
      JSON.stringify(Object.fromEntries(entries))
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function getLocalRoomChatMessages(roomCode: string): RoomChatMessage[] {
  const code = normalizeRoomCode(roomCode);
  if (!isValidRoomCode(code)) return [];
  const map = loadLocalChatMap();
  return map[code] ?? [];
}

function appendLocalRoomChatMessage(
  roomCode: string,
  msg: RoomChatMessage
): RoomChatMessage[] {
  const code = normalizeRoomCode(roomCode);
  const map = loadLocalChatMap();
  const next = mergeRoomChatMessages(map[code] ?? [], [msg], CHAT_MAX_MESSAGES);
  map[code] = next;
  saveLocalChatMap(map);
  broadcastChatUpdate(code, next);
  return next;
}

function loadLocalVoiceMap(): Record<string, RoomVoiceNote[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_VOICE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, RoomVoiceNote[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const code = normalizeRoomCode(k);
      if (!isValidRoomCode(code) || !Array.isArray(v)) continue;
      out[code] = mergeRoomVoiceNotes(
        [],
        v
          .map((item) => normalizeRoomVoiceNote(item))
          .filter((n): n is RoomVoiceNote => n !== null),
        VOICE_MAX_NOTES
      );
    }
    return out;
  } catch {
    return {};
  }
}

function saveLocalVoiceMap(map: Record<string, RoomVoiceNote[]>): void {
  if (typeof window === 'undefined') return;
  const sorted = Object.entries(map)
    .sort((a, b) => {
      const lastA = a[1][a[1].length - 1]?.createdAt ?? 0;
      const lastB = b[1][b[1].length - 1]?.createdAt ?? 0;
      return lastB - lastA;
    })
    .slice(0, MAX_STORED_VOICE_ROOMS);
  try {
    window.localStorage.setItem(LOCAL_VOICE_STORAGE_KEY, JSON.stringify(Object.fromEntries(sorted)));
  } catch {
    try {
      window.localStorage.setItem(
        LOCAL_VOICE_STORAGE_KEY,
        JSON.stringify(Object.fromEntries(sorted.slice(0, 2)))
      );
    } catch {
      // Ignore storage quota issues
    }
  }
}

export function getLocalRoomVoiceNotes(roomCode: string): RoomVoiceNote[] {
  const code = normalizeRoomCode(roomCode);
  if (!isValidRoomCode(code)) return [];
  const map = loadLocalVoiceMap();
  return map[code] ?? [];
}

function appendLocalRoomVoiceNote(
  roomCode: string,
  note: RoomVoiceNote
): RoomVoiceNote[] {
  const code = normalizeRoomCode(roomCode);
  const map = loadLocalVoiceMap();
  const next = mergeRoomVoiceNotes(map[code] ?? [], [note], VOICE_MAX_NOTES);
  map[code] = next;
  saveLocalVoiceMap(map);
  broadcastVoiceUpdate(code, next);
  return next;
}

function loadLocalRooms(): MultiplayerRoom[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_ROOMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeRoomRecord(item))
      .filter((r): r is MultiplayerRoom => r !== null);
  } catch {
    return [];
  }
}

function saveLocalRooms(rooms: MultiplayerRoom[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = [...rooms]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX_STORED_ROOMS);
    window.localStorage.setItem(LOCAL_ROOMS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota issues
  }
}

function upsertLocalRoom(room: MultiplayerRoom): MultiplayerRoom {
  const rooms = loadLocalRooms();
  const idx = rooms.findIndex((r) => r.roomCode === room.roomCode);
  if (idx >= 0) {
    rooms[idx] = room;
  } else {
    rooms.unshift(room);
  }
  saveLocalRooms(rooms);
  broadcastRoomUpdate(room);
  return room;
}

interface RoomCloudPayload extends Record<string, unknown> {
  ok: boolean;
  error?: string;
  room?: unknown;
  rematchRoom?: unknown;
  message?: unknown;
  messages?: unknown[];
  voiceNote?: unknown;
  voiceNotes?: unknown[];
}

async function runAuthenticatedRoomRequest(
  bodyPayload: Record<string, unknown>,
  actingProfile?: PlayerProfile | null
): Promise<{
  cloud: ApiFetchResult<RoomCloudPayload>;
  unauthorized?: boolean;
  guestRefreshedProfile?: PlayerProfile;
}> {
  const sendOnce = () =>
    apiRequest<RoomCloudPayload>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(bodyPayload),
    });

  const first = await sendOnce();
  const profile = actingProfile ?? loadActiveLocalProfile();
  const action = resolveUnauthorizedAction({
    reachable: first.reachable,
    status: first.status,
    isGuest: Boolean(profile?.isGuest),
    alreadyRetried: false,
  });

  if (action === 'retry_guest') {
    const refreshed = await loginAsGuest(profile?.avatarId ?? 'iron-pawn');
    if (refreshed.ok && refreshed.profile && refreshed.connectionMode === 'cloud') {
      const retried = await sendOnce();
      if (retried.reachable && retried.status === 401) {
        return {
          cloud: retried,
          unauthorized: true,
          guestRefreshedProfile: refreshed.profile,
        };
      }
      return {
        cloud: retried,
        guestRefreshedProfile: refreshed.profile,
      };
    }
    return { cloud: first, unauthorized: true };
  }

  if (action === 'logout_registered') {
    clearSession();
    return { cloud: first, unauthorized: true };
  }

  return { cloud: first };
}

export async function fetchOpenRooms(): Promise<OpenRoomsResult> {
  const cloud = await apiRequest<{ ok: boolean; rooms?: unknown[] }>(
    '/api/rooms?list=open',
    { method: 'GET' }
  );

  if (cloud.reachable && cloud.data && cloud.data.ok && Array.isArray(cloud.data.rooms)) {
    const rooms = cloud.data.rooms
      .map((r) => normalizeRoomRecord(r))
      .filter((r): r is MultiplayerRoom => r !== null);
    return { ok: true, connectionMode: 'cloud', rooms };
  }

  const localOpen = loadLocalRooms()
    .filter((r) => r.status === 'waiting')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 10);

  return { ok: true, connectionMode: 'local', rooms: localOpen };
}

export async function fetchRoomByCode(codeRaw: string): Promise<RoomApiResult> {
  const code = normalizeRoomCode(codeRaw);
  if (!isValidRoomCode(code)) {
    return {
      ok: false,
      error: 'Kode room harus 6 karakter huruf/angka.',
      connectionMode: getConnectionMode(),
    };
  }

  const cloud = await apiRequest<{
    ok: boolean;
    error?: string;
    room?: unknown;
    messages?: unknown[];
    voiceNotes?: unknown[];
  }>(`/api/rooms?code=${encodeURIComponent(code)}`, { method: 'GET' });

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        error: cloud.data.error || 'Room tidak ditemukan.',
        connectionMode: 'cloud',
      };
    }
    const room = normalizeRoomRecord(cloud.data.room);
    if (!room) {
      return { ok: false, error: 'Gagal memuat room. Periksa koneksi internetmu.', connectionMode: 'cloud' };
    }
    const messages = Array.isArray(cloud.data.messages)
      ? mergeRoomChatMessages(
          [],
          cloud.data.messages
            .map((m) => normalizeRoomChatMessage(m))
            .filter((m): m is RoomChatMessage => m !== null)
        )
      : [];
    const voiceNotes = Array.isArray(cloud.data.voiceNotes)
      ? mergeRoomVoiceNotes(
          [],
          cloud.data.voiceNotes
            .map((v) => normalizeRoomVoiceNote(v))
            .filter((v): v is RoomVoiceNote => v !== null)
        )
      : [];
    return { ok: true, connectionMode: 'cloud', room, messages, voiceNotes };
  }

  const local = loadLocalRooms().find((r) => r.roomCode === code) ?? null;
  if (!local) {
    return { ok: false, error: 'Room tidak ditemukan.', connectionMode: 'local' };
  }
  const messages = getLocalRoomChatMessages(code);
  const voiceNotes = getLocalRoomVoiceNotes(code);
  return { ok: true, connectionMode: 'local', room: local, messages, voiceNotes };
}

export async function createRoom(
  profile: PlayerProfile,
  colorPref: ColorPreference,
  timeControlSec: TimeControlSec = DEFAULT_TIME_CONTROL_SEC
): Promise<RoomApiResult> {
  const safeTimeControl = normalizeTimeControlSec(timeControlSec, DEFAULT_TIME_CONTROL_SEC);
  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest(
    {
      action: 'create',
      hostColor: colorPref,
      timeControlSec: safeTimeControl,
    },
    profile
  );

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Gagal membuat room.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    const room = normalizeRoomRecord(cloud.data.room);
    if (!room) {
      return {
        ok: false,
        error: 'Gagal memuat room. Periksa koneksi internetmu.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    return { ok: true, connectionMode: 'cloud', room, guestRefreshedProfile };
  }

  // Graceful localStorage + BroadcastChannel fallback
  const existing = loadLocalRooms();
  let code = generateRoomCode();
  for (let i = 0; i < 6; i += 1) {
    if (!existing.some((r) => r.roomCode === code)) break;
    code = generateRoomCode();
  }

  const now = new Date().toISOString();
  const room: MultiplayerRoom = {
    roomCode: code,
    hostId: profile.id,
    hostName: profile.displayName,
    hostAvatar: profile.avatarId,
    hostElo: profile.elo,
    guestId: null,
    guestName: null,
    guestAvatar: null,
    guestElo: null,
    hostColor: resolveHostColor(colorPref),
    fen: INITIAL_CHESS_FEN,
    pgn: '',
    lastMove: null,
    turn: 'w',
    status: 'waiting',
    winner: null,
    endReason: null,
    moveCount: 0,
    createdAt: now,
    updatedAt: now,
    isSimulated: false,
    meta: createDefaultRoomMeta(safeTimeControl, null),
  };

  upsertLocalRoom(room);
  return { ok: true, connectionMode: 'local', room };
}

export async function joinRoom(
  profile: PlayerProfile,
  codeRaw: string
): Promise<RoomApiResult> {
  const code = normalizeRoomCode(codeRaw);
  if (!isValidRoomCode(code)) {
    return {
      ok: false,
      error: 'Masukkan kode room 6 karakter yang valid.',
      connectionMode: getConnectionMode(),
    };
  }

  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest(
    {
      action: 'join',
      roomCode: code,
    },
    profile
  );

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Gagal bergabung ke room.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    const room = normalizeRoomRecord(cloud.data.room);
    if (!room) {
      return {
        ok: false,
        error: 'Gagal memuat room. Periksa koneksi internetmu.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    return { ok: true, connectionMode: 'cloud', room, guestRefreshedProfile };
  }

  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing) {
    return {
      ok: false,
      error: 'Kode room tidak ditemukan.',
      connectionMode: 'local',
    };
  }
  if (existing.hostId === profile.id || existing.guestId === profile.id) {
    return { ok: true, connectionMode: 'local', room: existing };
  }
  if (existing.status !== 'waiting' || existing.guestId) {
    return {
      ok: false,
      error: 'Room sudah penuh atau pertandingan sudah selesai.',
      connectionMode: 'local',
    };
  }

  const existingMeta = normalizeRoomMeta(existing.meta);
  const updated: MultiplayerRoom = {
    ...existing,
    guestId: profile.id,
    guestName: profile.displayName,
    guestAvatar: profile.avatarId,
    guestElo: profile.elo,
    status: 'playing',
    updatedAt: new Date().toISOString(),
    meta: {
      ...existingMeta,
      turnStartedAt: existingMeta.timeControlSec > 0 ? Date.now() : null,
    },
  };

  upsertLocalRoom(updated);
  return { ok: true, connectionMode: 'local', room: updated };
}

export async function submitOnlineMove(
  roomCode: string,
  payload: {
    fen: string;
    pgn: string;
    turn: PieceColor;
    lastMove: RoomLastMove;
    status: 'playing' | 'finished';
    winner: PieceColor | 'draw' | null;
    endReason: string | null;
  }
): Promise<RoomApiResult> {
  const code = normalizeRoomCode(roomCode);

  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest({
    action: 'move',
    roomCode: code,
    ...payload,
  });

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Gagal mengirim langkah.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    const room = normalizeRoomRecord(cloud.data.room);
    return { ok: true, connectionMode: 'cloud', room: room ?? undefined, guestRefreshedProfile };
  }

  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing) {
    return { ok: false, error: 'Room tidak ditemukan.', connectionMode: 'local' };
  }

  const nowMs = Date.now();
  const prevMeta = normalizeRoomMeta(existing.meta);
  const movedColor: PieceColor = existing.turn;
  const elapsed =
    prevMeta.timeControlSec > 0 && prevMeta.turnStartedAt !== null && prevMeta.turnStartedAt > 0
      ? Math.max(0, nowMs - prevMeta.turnStartedAt)
      : 0;

  const updated: MultiplayerRoom = {
    ...existing,
    fen: payload.fen,
    pgn: payload.pgn,
    turn: payload.turn,
    lastMove: payload.lastMove,
    status: payload.status,
    winner: payload.winner,
    endReason: payload.endReason,
    moveCount: existing.moveCount + 1,
    updatedAt: new Date(nowMs).toISOString(),
    meta: {
      ...prevMeta,
      whiteTimeMs: movedColor === 'w' ? Math.max(0, prevMeta.whiteTimeMs - elapsed) : prevMeta.whiteTimeMs,
      blackTimeMs: movedColor === 'b' ? Math.max(0, prevMeta.blackTimeMs - elapsed) : prevMeta.blackTimeMs,
      turnStartedAt:
        prevMeta.timeControlSec > 0 && payload.status === 'playing' ? nowMs : null,
      drawOfferBy: null,
    },
  };

  upsertLocalRoom(updated);
  return { ok: true, connectionMode: 'local', room: updated };
}

export async function resignOrCancelRoom(
  roomCode: string,
  action: 'resign' | 'cancel',
  actingPlayerColor?: PieceColor
): Promise<RoomApiResult> {
  const code = normalizeRoomCode(roomCode);

  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest({
    action,
    roomCode: code,
  });

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Gagal memproses permintaan.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    const room = normalizeRoomRecord(cloud.data.room);
    return { ok: true, connectionMode: 'cloud', room: room ?? undefined, guestRefreshedProfile };
  }

  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing) {
    return { ok: false, error: 'Room tidak ditemukan.', connectionMode: 'local' };
  }

  const now = new Date().toISOString();
  if (action === 'cancel' || existing.status === 'waiting') {
    const cancelled: MultiplayerRoom = {
      ...existing,
      status: 'cancelled',
      endReason: 'cancelled',
      updatedAt: now,
    };
    upsertLocalRoom(cancelled);
    return { ok: true, connectionMode: 'local', room: cancelled };
  }

  const winner: PieceColor = actingPlayerColor === 'w' ? 'b' : 'w';
  const prevMeta = normalizeRoomMeta(existing.meta);
  const finished: MultiplayerRoom = {
    ...existing,
    status: 'finished',
    winner,
    endReason: 'resign',
    updatedAt: now,
    meta: {
      ...prevMeta,
      drawOfferBy: null,
      turnStartedAt: null,
    },
  };
  upsertLocalRoom(finished);
  return { ok: true, connectionMode: 'local', room: finished };
}

export async function offerDraw(
  roomCode: string,
  senderId: string
): Promise<RoomApiResult> {
  const code = normalizeRoomCode(roomCode);
  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest({
    action: 'offer_draw',
    roomCode: code,
  });

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Gagal menawarkan remis.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    return {
      ok: true,
      connectionMode: 'cloud',
      room: normalizeRoomRecord(cloud.data.room) ?? undefined,
      guestRefreshedProfile,
    };
  }

  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing || existing.status !== 'playing') {
    return { ok: false, error: 'Room tidak ditemukan.', connectionMode: 'local' };
  }
  const prevMeta = normalizeRoomMeta(existing.meta);
  const updated: MultiplayerRoom = {
    ...existing,
    updatedAt: new Date().toISOString(),
    meta: { ...prevMeta, drawOfferBy: senderId },
  };
  upsertLocalRoom(updated);
  return { ok: true, connectionMode: 'local', room: updated };
}

export async function respondDraw(
  roomCode: string,
  response: 'accept' | 'decline'
): Promise<RoomApiResult> {
  const code = normalizeRoomCode(roomCode);
  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest({
    action: 'respond_draw',
    roomCode: code,
    response,
  });

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Gagal merespons remis.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    return {
      ok: true,
      connectionMode: 'cloud',
      room: normalizeRoomRecord(cloud.data.room) ?? undefined,
      guestRefreshedProfile,
    };
  }

  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing || existing.status !== 'playing') {
    return { ok: false, error: 'Room tidak ditemukan.', connectionMode: 'local' };
  }
  const prevMeta = normalizeRoomMeta(existing.meta);
  const updated: MultiplayerRoom =
    response === 'decline'
      ? {
          ...existing,
          updatedAt: new Date().toISOString(),
          meta: { ...prevMeta, drawOfferBy: null },
        }
      : {
          ...existing,
          status: 'finished',
          winner: 'draw',
          endReason: 'draw_agreement',
          updatedAt: new Date().toISOString(),
          meta: { ...prevMeta, drawOfferBy: null, turnStartedAt: null },
        };
  upsertLocalRoom(updated);
  return { ok: true, connectionMode: 'local', room: updated };
}

export async function claimTimeout(roomCode: string): Promise<RoomApiResult> {
  const code = normalizeRoomCode(roomCode);
  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest({
    action: 'timeout',
    roomCode: code,
  });

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Waktu belum habis.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    return {
      ok: true,
      connectionMode: 'cloud',
      room: normalizeRoomRecord(cloud.data.room) ?? undefined,
      guestRefreshedProfile,
    };
  }

  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing) {
    return { ok: false, error: 'Room tidak ditemukan.', connectionMode: 'local' };
  }
  if (existing.status !== 'playing') {
    return { ok: true, connectionMode: 'local', room: existing };
  }

  const prevMeta = normalizeRoomMeta(existing.meta);
  const loserColor: PieceColor = existing.turn;
  const winnerColor: PieceColor = loserColor === 'w' ? 'b' : 'w';
  const finished: MultiplayerRoom = {
    ...existing,
    status: 'finished',
    winner: winnerColor,
    endReason: 'timeout',
    updatedAt: new Date().toISOString(),
    meta: {
      ...prevMeta,
      whiteTimeMs: loserColor === 'w' ? 0 : prevMeta.whiteTimeMs,
      blackTimeMs: loserColor === 'b' ? 0 : prevMeta.blackTimeMs,
      turnStartedAt: null,
      drawOfferBy: null,
    },
  };
  upsertLocalRoom(finished);
  return { ok: true, connectionMode: 'local', room: finished };
}

function createLocalRematchRoom(existing: MultiplayerRoom): {
  oldRoom: MultiplayerRoom;
  rematchRoom: MultiplayerRoom;
} {
  const rooms = loadLocalRooms();
  let newCode = generateRoomCode();
  for (let i = 0; i < 6; i += 1) {
    if (!rooms.some((r) => r.roomCode === newCode)) break;
    newCode = generateRoomCode();
  }

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const prevMeta = normalizeRoomMeta(existing.meta);
  const swappedHostColor: PieceColor = existing.hostColor === 'w' ? 'b' : 'w';

  const rematchRoom: MultiplayerRoom = {
    roomCode: newCode,
    hostId: existing.hostId,
    hostName: existing.hostName,
    hostAvatar: existing.hostAvatar,
    hostElo: existing.hostElo,
    guestId: existing.guestId,
    guestName: existing.guestName,
    guestAvatar: existing.guestAvatar,
    guestElo: existing.guestElo,
    hostColor: swappedHostColor,
    fen: INITIAL_CHESS_FEN,
    pgn: '',
    lastMove: null,
    turn: 'w',
    status: 'playing',
    winner: null,
    endReason: null,
    moveCount: 0,
    createdAt: now,
    updatedAt: now,
    isSimulated: existing.isSimulated,
    meta: createDefaultRoomMeta(
      prevMeta.timeControlSec,
      prevMeta.timeControlSec > 0 ? nowMs : null
    ),
  };

  const oldRoom: MultiplayerRoom = {
    ...existing,
    updatedAt: now,
    meta: {
      ...prevMeta,
      rematchRequestedBy: null,
      rematchRoomCode: newCode,
    },
  };

  upsertLocalRoom(rematchRoom);
  upsertLocalRoom(oldRoom);
  return { oldRoom, rematchRoom };
}

export async function requestRematch(
  roomCode: string,
  senderId: string
): Promise<RoomApiResult> {
  const code = normalizeRoomCode(roomCode);
  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest({
    action: 'request_rematch',
    roomCode: code,
  });

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Gagal meminta rematch.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    return {
      ok: true,
      connectionMode: 'cloud',
      room: normalizeRoomRecord(cloud.data.room) ?? undefined,
      rematchRoom: normalizeRoomRecord(cloud.data.rematchRoom) ?? undefined,
      guestRefreshedProfile,
    };
  }

  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing || existing.status !== 'finished') {
    return { ok: false, error: 'Room tidak ditemukan.', connectionMode: 'local' };
  }

  const prevMeta = normalizeRoomMeta(existing.meta);
  if (prevMeta.rematchRoomCode) {
    const found = loadLocalRooms().find((r) => r.roomCode === prevMeta.rematchRoomCode);
    if (found) {
      return { ok: true, connectionMode: 'local', room: existing, rematchRoom: found };
    }
  }

  if (!prevMeta.rematchRequestedBy || prevMeta.rematchRequestedBy === senderId) {
    const updated: MultiplayerRoom = {
      ...existing,
      updatedAt: new Date().toISOString(),
      meta: { ...prevMeta, rematchRequestedBy: senderId },
    };
    upsertLocalRoom(updated);
    return { ok: true, connectionMode: 'local', room: updated };
  }

  const { oldRoom, rematchRoom } = createLocalRematchRoom(existing);
  return { ok: true, connectionMode: 'local', room: oldRoom, rematchRoom };
}

export async function sendEmote(
  roomCode: string,
  senderId: string,
  content: string
): Promise<RoomApiResult> {
  if (!isValidEmoteContent(content)) {
    return { ok: false, error: 'Emote tidak valid.', connectionMode: getConnectionMode() };
  }
  const code = normalizeRoomCode(roomCode);
  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest({
    action: 'send_emote',
    roomCode: code,
    content,
  });

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Gagal mengirim emote.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    return {
      ok: true,
      connectionMode: 'cloud',
      room: normalizeRoomRecord(cloud.data.room) ?? undefined,
      guestRefreshedProfile,
    };
  }

  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing) {
    return { ok: false, error: 'Room tidak ditemukan.', connectionMode: 'local' };
  }
  const nowMs = Date.now();
  const prevMeta = normalizeRoomMeta(existing.meta);
  const updated: MultiplayerRoom = {
    ...existing,
    updatedAt: new Date(nowMs).toISOString(),
    meta: {
      ...prevMeta,
      lastEmote: {
        id: `${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
        senderId,
        content,
        ts: nowMs,
      },
    },
  };
  upsertLocalRoom(updated);
  return { ok: true, connectionMode: 'local', room: updated };
}

export function simulateFriendAcceptRematch(roomCode: string): {
  oldRoom: MultiplayerRoom;
  rematchRoom: MultiplayerRoom;
} | null {
  const code = normalizeRoomCode(roomCode);
  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing || !existing.isSimulated || existing.status !== 'finished') return null;
  const prevMeta = normalizeRoomMeta(existing.meta);
  if (prevMeta.rematchRoomCode) {
    const found = loadLocalRooms().find((r) => r.roomCode === prevMeta.rematchRoomCode);
    if (found) return { oldRoom: existing, rematchRoom: found };
  }
  return createLocalRematchRoom(existing);
}

export function simulateFriendEmote(
  roomCode: string,
  content: string
): MultiplayerRoom | null {
  const code = normalizeRoomCode(roomCode);
  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing || !existing.isSimulated || !existing.guestId) return null;
  if (!isValidEmoteContent(content)) return null;
  const nowMs = Date.now();
  const prevMeta = normalizeRoomMeta(existing.meta);
  const updated: MultiplayerRoom = {
    ...existing,
    updatedAt: new Date(nowMs).toISOString(),
    meta: {
      ...prevMeta,
      lastEmote: {
        id: `${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
        senderId: existing.guestId,
        content,
        ts: nowMs,
      },
    },
  };
  return upsertLocalRoom(updated);
}

export async function sendRoomChat(
  roomCode: string,
  senderId: string,
  senderName: string,
  textRaw: string,
  clientMessageId?: string
): Promise<RoomApiResult> {
  const code = normalizeRoomCode(roomCode);
  const cleanText = sanitizeChatText(textRaw);
  if (!isValidRoomCode(code) || !cleanText) {
    return {
      ok: false,
      error: 'Pesan tidak valid.',
      connectionMode: getConnectionMode(),
    };
  }

  const msgId =
    clientMessageId && clientMessageId.trim().length >= 6
      ? clientMessageId.trim().slice(0, 64)
      : `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest({
    action: 'send_chat',
    roomCode: code,
    text: cleanText,
    id: msgId,
  });

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Gagal mengirim pesan.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    const message = normalizeRoomChatMessage(cloud.data.message) ?? undefined;
    const messages = Array.isArray(cloud.data.messages)
      ? mergeRoomChatMessages(
          [],
          cloud.data.messages
            .map((m) => normalizeRoomChatMessage(m))
            .filter((m): m is RoomChatMessage => m !== null)
        )
      : message
        ? [message]
        : undefined;
    return {
      ok: true,
      connectionMode: 'cloud',
      message,
      messages,
      guestRefreshedProfile,
    };
  }

  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing) {
    return { ok: false, error: 'Room tidak ditemukan.', connectionMode: 'local' };
  }

  const localMsg: RoomChatMessage = {
    id: msgId,
    roomCode: code,
    senderId,
    senderName: senderName.trim().slice(0, 48) || 'Player',
    text: cleanText,
    createdAt: Date.now(),
  };
  const messages = appendLocalRoomChatMessage(code, localMsg);
  return {
    ok: true,
    connectionMode: 'local',
    message: localMsg,
    messages,
  };
}

export function simulateFriendChatReply(
  roomCode: string,
  lang: 'id' | 'en' = 'id'
): { message: RoomChatMessage; messages: RoomChatMessage[] } | null {
  const code = normalizeRoomCode(roomCode);
  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing || !existing.isSimulated || !existing.guestId) return null;

  const pool = SIMULATED_CHAT_REPLIES[lang === 'en' ? 'en' : 'id'];
  const replyText = pool[Math.floor(Math.random() * pool.length)];
  const nowMs = Date.now();
  const msg: RoomChatMessage = {
    id: `sim_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
    roomCode: code,
    senderId: existing.guestId,
    senderName: existing.guestName || 'Lawan',
    text: replyText,
    createdAt: nowMs,
  };
  const messages = appendLocalRoomChatMessage(code, msg);
  return { message: msg, messages };
}

export async function sendRoomVoice(
  roomCode: string,
  senderId: string,
  senderName: string,
  audioDataRaw: string,
  durationMsRaw: number,
  clientNoteId?: string
): Promise<RoomApiResult> {
  const code = normalizeRoomCode(roomCode);
  const cleanAudio = sanitizeAudioDataUrl(audioDataRaw, VOICE_MAX_SERVER_DATA_URL_LENGTH);
  const durationMs = Math.min(10500, Math.round(Number(durationMsRaw) || 0));

  if (!isValidRoomCode(code)) {
    return {
      ok: false,
      error: 'Kode room tidak valid.',
      connectionMode: getConnectionMode(),
    };
  }
  if (!cleanAudio) {
    const tooLarge =
      typeof audioDataRaw === 'string' && audioDataRaw.length > VOICE_MAX_SERVER_DATA_URL_LENGTH;
    return {
      ok: false,
      error: tooLarge
        ? 'Ukuran rekaman suara melebihi batas maksimal.'
        : 'Format rekaman suara tidak didukung.',
      connectionMode: getConnectionMode(),
    };
  }
  if (durationMs < VOICE_MIN_DURATION_MS) {
    return {
      ok: false,
      error: 'Durasi rekaman suara terlalu singkat.',
      connectionMode: getConnectionMode(),
    };
  }

  const noteId =
    clientNoteId && clientNoteId.trim().length >= 6
      ? clientNoteId.trim().slice(0, 64)
      : `voice_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

  const { cloud, unauthorized, guestRefreshedProfile } = await runAuthenticatedRoomRequest({
    action: 'send_voice',
    roomCode: code,
    audioData: cleanAudio,
    durationMs,
    id: noteId,
  });

  if (unauthorized) {
    return {
      ok: false,
      unauthorized: true,
      status: 401,
      error: cloud.data?.error || 'Sesi login berakhir, silakan masuk kembali.',
      connectionMode: 'cloud',
      guestRefreshedProfile,
    };
  }

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        status: cloud.status,
        error: cloud.data.error || 'Gagal mengirim voice note.',
        connectionMode: 'cloud',
        guestRefreshedProfile,
      };
    }
    const voiceNote = normalizeRoomVoiceNote(cloud.data.voiceNote) ?? undefined;
    const voiceNotes = Array.isArray(cloud.data.voiceNotes)
      ? mergeRoomVoiceNotes(
          [],
          cloud.data.voiceNotes
            .map((v) => normalizeRoomVoiceNote(v))
            .filter((v): v is RoomVoiceNote => v !== null)
        )
      : voiceNote
        ? [voiceNote]
        : undefined;
    return {
      ok: true,
      connectionMode: 'cloud',
      voiceNote,
      voiceNotes,
      guestRefreshedProfile,
    };
  }

  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing) {
    return { ok: false, error: 'Room tidak ditemukan.', connectionMode: 'local' };
  }

  const localNote: RoomVoiceNote = {
    id: noteId,
    roomCode: code,
    senderId,
    senderName: senderName.trim().slice(0, 48) || 'Player',
    audioData: cleanAudio,
    durationMs,
    createdAt: Date.now(),
  };
  const voiceNotes = appendLocalRoomVoiceNote(code, localNote);
  return {
    ok: true,
    connectionMode: 'local',
    voiceNote: localNote,
    voiceNotes,
  };
}

export function createSimulatedVoiceDataUrl(durationMs = 1200): string {
  const sampleRate = 8000;
  const clampedMs = Math.max(500, Math.min(3000, Math.round(durationMs)));
  const numSamples = Math.floor((sampleRate * clampedMs) / 1000);
  const buffer = new Uint8Array(44 + numSamples);
  const view = new DataView(buffer.buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      buffer[offset + i] = str.charCodeAt(i);
    }
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); // 8-bit unsigned PCM
  writeAscii(36, 'data');
  view.setUint32(40, numSamples, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const freq = t < clampedMs / 2000 ? 523.25 : 659.25;
    const env = Math.sin(Math.PI * Math.min(1, i / numSamples));
    const sample = Math.round(128 + 38 * env * Math.sin(2 * Math.PI * freq * t));
    buffer[44 + i] = Math.max(0, Math.min(255, sample));
  }

  let binary = '';
  for (let i = 0; i < buffer.length; i += 1) {
    binary += String.fromCharCode(buffer[i]);
  }
  const base64 = typeof btoa === 'function' ? btoa(binary) : '';
  return `data:audio/wav;base64,${base64}`;
}

export function simulateFriendVoiceReply(
  roomCode: string,
  durationMs = 1400
): { voiceNote: RoomVoiceNote; voiceNotes: RoomVoiceNote[] } | null {
  const code = normalizeRoomCode(roomCode);
  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing || !existing.isSimulated || !existing.guestId) return null;

  const nowMs = Date.now();
  const voiceNote: RoomVoiceNote = {
    id: `sim_voice_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
    roomCode: code,
    senderId: existing.guestId,
    senderName: existing.guestName || 'Lawan',
    audioData: createSimulatedVoiceDataUrl(durationMs),
    durationMs,
    createdAt: nowMs,
  };
  const voiceNotes = appendLocalRoomVoiceNote(code, voiceNote);
  return { voiceNote, voiceNotes };
}

/**
 * Preview-only helper: adds a simulated friend into a waiting local room
 * so the full multiplayer flow can be tested right inside AI Studio.
 */
export function simulateFriendJoin(roomCode: string): MultiplayerRoom | null {
  const code = normalizeRoomCode(roomCode);
  const existing = loadLocalRooms().find((r) => r.roomCode === code);
  if (!existing || existing.status !== 'waiting') return null;

  const friend = SIMULATED_FRIENDS[Math.floor(Math.random() * SIMULATED_FRIENDS.length)];
  const existingMeta = normalizeRoomMeta(existing.meta);
  const updated: MultiplayerRoom = {
    ...existing,
    guestId: `simulated_friend_${code.toLowerCase()}`,
    guestName: friend.name,
    guestAvatar: friend.avatar,
    guestElo: friend.elo,
    status: 'playing',
    isSimulated: true,
    updatedAt: new Date().toISOString(),
    meta: {
      ...existingMeta,
      turnStartedAt: existingMeta.timeControlSec > 0 ? Date.now() : null,
    },
  };

  return upsertLocalRoom(updated);
}

/**
 * Computes a realistic reply for the simulated friend in preview mode
 * by reusing the existing Blob Web Worker AI kernel.
 */
export async function computeSimulatedFriendReply(
  room: MultiplayerRoom
): Promise<MultiplayerRoom | null> {
  if (!room.isSimulated || room.status !== 'playing') return null;

  const best = await aiWorkerClient.requestBestMove(room.fen, SIMULATED_FRIEND_AI_CONFIG);
  if (!best) return null;

  const chess = new Chess(room.fen);
  const move = chess.move({
    from: best.from as Square,
    to: best.to as Square,
    promotion: best.promotion as PromotionPiece | undefined,
  });
  if (!move) return null;

  const isOver = chess.isGameOver();
  let winner: PieceColor | 'draw' | null = null;
  let endReason: string | null = null;
  if (isOver) {
    if (chess.isCheckmate()) {
      winner = move.color;
      endReason = 'checkmate';
    } else if (chess.isStalemate()) {
      winner = 'draw';
      endReason = 'stalemate';
    } else {
      winner = 'draw';
      endReason = 'draw';
    }
  }

  const nowMs = Date.now();
  const prevMeta = normalizeRoomMeta(room.meta);
  const movedColor: PieceColor = room.turn;
  const elapsed =
    prevMeta.timeControlSec > 0 && prevMeta.turnStartedAt !== null && prevMeta.turnStartedAt > 0
      ? Math.max(0, nowMs - prevMeta.turnStartedAt)
      : 0;

  const nextRoom: MultiplayerRoom = {
    ...room,
    fen: chess.fen(),
    pgn: chess.pgn(),
    turn: chess.turn(),
    lastMove: {
      from: move.from,
      to: move.to,
      promotion: move.promotion as PromotionPiece | undefined,
      captured: move.captured,
      san: move.san,
    },
    status: isOver ? 'finished' : 'playing',
    winner,
    endReason,
    moveCount: room.moveCount + 1,
    updatedAt: new Date(nowMs).toISOString(),
    meta: {
      ...prevMeta,
      whiteTimeMs: movedColor === 'w' ? Math.max(0, prevMeta.whiteTimeMs - elapsed) : prevMeta.whiteTimeMs,
      blackTimeMs: movedColor === 'b' ? Math.max(0, prevMeta.blackTimeMs - elapsed) : prevMeta.blackTimeMs,
      turnStartedAt: prevMeta.timeControlSec > 0 && !isOver ? nowMs : null,
      drawOfferBy: null,
    },
  };

  return upsertLocalRoom(nextRoom);
}
