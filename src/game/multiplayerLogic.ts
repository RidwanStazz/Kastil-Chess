import { isValidAvatarId } from './avatars';
import type { AvatarId } from '../types/account';
import type { ColorPreference, PieceColor, PromotionPiece } from '../types/chess';
import type { MultiplayerRoom, RoomLastMove, RoomStatus } from '../types/multiplayer';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INITIAL_CHESS_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

/**
 * Builds an absolute deep link URL for inviting a friend directly into a room.
 */
export function buildInviteRoomUrl(origin: string, roomCode: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanCode = normalizeRoomCode(roomCode);
  return `${cleanOrigin}/?room=${cleanCode}`;
}

/**
 * Builds a WhatsApp share deep link containing the invite message and room URL.
 */
export function buildWhatsAppShareUrl(inviteMessage: string, inviteUrl: string): string {
  const combined = `${inviteMessage.trim()} ${inviteUrl.trim()}`.trim();
  return `https://wa.me/?text=${encodeURIComponent(combined)}`;
}

/**
 * Detects mobile browsers (Android/iOS) or Capacitor native WebView wrappers.
 */
export function isMobileOrCapacitorEnvironment(
  userAgent: string,
  hasCapacitor: boolean
): boolean {
  if (hasCapacitor) return true;
  return /Android|iPhone|iPad|iPod/i.test(userAgent);
}

/**
 * Checks if a rejected Share API promise was intentionally cancelled by the user.
 */
export function isShareCancellationError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
  if (name === 'AbortError') return true;
  const message = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
  return /cancel/i.test(message);
}

/**
 * Extracts and validates a 6-character ?room=XXXXXX invite code from URL search string.
 */
export function extractInviteRoomCodeFromSearch(search: string): string | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('room');
    if (!raw) return null;
    const normalized = normalizeRoomCode(raw);
    return isValidRoomCode(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

/**
 * Removes the `room` query parameter from a URL search string while preserving others.
 */
export function buildSearchWithoutRoomParam(search: string): string {
  if (!search) return '';
  try {
    const params = new URLSearchParams(search);
    params.delete('room');
    const rest = params.toString();
    return rest ? `?${rest}` : '';
  } catch {
    return '';
  }
}

export function resolveHostColor(pref: ColorPreference): PieceColor {
  if (pref === 'random') {
    return Math.random() < 0.5 ? 'w' : 'b';
  }
  return pref;
}

export function getPlayerColorInRoom(
  room: MultiplayerRoom,
  playerId: string | null | undefined
): PieceColor | null {
  if (!playerId) return null;
  if (room.hostId === playerId) return room.hostColor;
  if (room.guestId === playerId) return room.hostColor === 'w' ? 'b' : 'w';
  return null;
}

export function getOpponentInfoInRoom(
  room: MultiplayerRoom,
  playerId: string | null | undefined
): {
  id: string;
  name: string;
  avatarId: AvatarId;
  elo: number;
  color: PieceColor;
} | null {
  if (!playerId) return null;
  if (room.hostId === playerId) {
    if (!room.guestId) return null;
    return {
      id: room.guestId,
      name: room.guestName || 'Lawan',
      avatarId: room.guestAvatar || 'crystal-rook',
      elo: room.guestElo ?? 800,
      color: room.hostColor === 'w' ? 'b' : 'w',
    };
  }
  if (room.guestId === playerId) {
    return {
      id: room.hostId,
      name: room.hostName || 'Host',
      avatarId: room.hostAvatar || 'golden-knight',
      elo: room.hostElo ?? 800,
      color: room.hostColor,
    };
  }
  return null;
}

export function parseLastMoveJson(raw: unknown): RoomLastMove | null {
  if (!raw) return null;
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const r = obj as Record<string, unknown>;
  if (typeof r.from !== 'string' || typeof r.to !== 'string') return null;
  if (!/^[a-h][1-8]$/.test(r.from) || !/^[a-h][1-8]$/.test(r.to)) return null;

  const promo =
    r.promotion === 'q' || r.promotion === 'r' || r.promotion === 'b' || r.promotion === 'n'
      ? (r.promotion as PromotionPiece)
      : undefined;

  return {
    from: r.from,
    to: r.to,
    promotion: promo,
    captured: typeof r.captured === 'string' ? r.captured : undefined,
    san: typeof r.san === 'string' ? r.san : undefined,
  };
}

export function normalizeRoomRecord(raw: unknown): MultiplayerRoom | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const codeRaw = r.roomCode ?? r.room_code;
  if (typeof codeRaw !== 'string') return null;
  const roomCode = normalizeRoomCode(codeRaw);
  if (!isValidRoomCode(roomCode)) return null;

  const hostId = r.hostId ?? r.host_id;
  if (typeof hostId !== 'string' || !hostId) return null;

  const hostAvatarRaw = r.hostAvatar ?? r.host_avatar;
  const guestAvatarRaw = r.guestAvatar ?? r.guest_avatar;
  const hostColorRaw = r.hostColor ?? r.host_color;
  const turnRaw = r.turn;
  const statusRaw = r.status;
  const winnerRaw = r.winner;

  const status: RoomStatus =
    statusRaw === 'waiting' ||
    statusRaw === 'playing' ||
    statusRaw === 'finished' ||
    statusRaw === 'cancelled'
      ? statusRaw
      : 'waiting';

  const winner: PieceColor | 'draw' | null =
    winnerRaw === 'w' || winnerRaw === 'b' || winnerRaw === 'draw' ? winnerRaw : null;

  const now = new Date().toISOString();

  return {
    roomCode,
    hostId,
    hostName:
      typeof (r.hostName ?? r.host_name) === 'string'
        ? String(r.hostName ?? r.host_name)
        : 'Host',
    hostAvatar: isValidAvatarId(hostAvatarRaw) ? hostAvatarRaw : 'golden-knight',
    hostElo: Math.max(100, Math.round(Number(r.hostElo ?? r.host_elo) || 800)),
    guestId: typeof (r.guestId ?? r.guest_id) === 'string' ? String(r.guestId ?? r.guest_id) : null,
    guestName:
      typeof (r.guestName ?? r.guest_name) === 'string'
        ? String(r.guestName ?? r.guest_name)
        : null,
    guestAvatar: isValidAvatarId(guestAvatarRaw) ? guestAvatarRaw : null,
    guestElo:
      r.guestElo !== undefined && r.guestElo !== null
        ? Math.max(100, Math.round(Number(r.guestElo) || 800))
        : r.guest_elo !== undefined && r.guest_elo !== null
          ? Math.max(100, Math.round(Number(r.guest_elo) || 800))
          : null,
    hostColor: hostColorRaw === 'b' ? 'b' : 'w',
    fen:
      typeof r.fen === 'string' && r.fen.trim().length > 0 ? r.fen : INITIAL_CHESS_FEN,
    pgn: typeof r.pgn === 'string' ? r.pgn : '',
    lastMove: parseLastMoveJson(r.lastMove ?? r.last_move_json),
    turn: turnRaw === 'b' ? 'b' : 'w',
    status,
    winner,
    endReason:
      typeof (r.endReason ?? r.end_reason) === 'string'
        ? String(r.endReason ?? r.end_reason)
        : null,
    moveCount: Math.max(0, Math.floor(Number(r.moveCount ?? r.move_count) || 0)),
    createdAt:
      typeof (r.createdAt ?? r.created_at) === 'string'
        ? String(r.createdAt ?? r.created_at)
        : now,
    updatedAt:
      typeof (r.updatedAt ?? r.updated_at) === 'string'
        ? String(r.updatedAt ?? r.updated_at)
        : now,
    isSimulated: Boolean(r.isSimulated),
  };
}
