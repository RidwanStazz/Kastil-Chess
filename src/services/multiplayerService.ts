import { Chess, type Square } from 'chess.js';
import { aiWorkerClient } from '../game/aiWorkerClient';
import {
  createDefaultRoomMeta,
  DEFAULT_TIME_CONTROL_SEC,
  generateRoomCode,
  INITIAL_CHESS_FEN,
  isValidEmoteContent,
  isValidRoomCode,
  normalizeRoomCode,
  normalizeRoomMeta,
  normalizeRoomRecord,
  normalizeTimeControlSec,
  resolveHostColor,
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
  RoomLastMove,
  TimeControlSec,
} from '../types/multiplayer';

const LOCAL_ROOMS_STORAGE_KEY = 'kastil_chess_local_rooms_v1';
const BROADCAST_CHANNEL_NAME = 'kastil_chess_mp';
const MAX_STORED_ROOMS = 25;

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
  { name: 'Raka (Simulasi)', avatar: 'crystal-rook', elo: 845 },
  { name: 'Sinta (Simulasi)', avatar: 'royal-queen', elo: 815 },
  { name: 'Bagas (Simulasi)', avatar: 'mystic-bishop', elo: 790 },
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

  const cloud = await apiRequest<{ ok: boolean; error?: string; room?: unknown }>(
    `/api/rooms?code=${encodeURIComponent(code)}`,
    { method: 'GET' }
  );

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
      return { ok: false, error: 'Data room tidak valid.', connectionMode: 'cloud' };
    }
    return { ok: true, connectionMode: 'cloud', room };
  }

  const local = loadLocalRooms().find((r) => r.roomCode === code) ?? null;
  if (!local) {
    return { ok: false, error: 'Room tidak ditemukan di lokal.', connectionMode: 'local' };
  }
  return { ok: true, connectionMode: 'local', room: local };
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
        error: 'Respons room dari server tidak valid.',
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
        error: 'Respons room tidak valid.',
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
    return { ok: false, error: 'Room lokal tidak ditemukan.', connectionMode: 'local' };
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
