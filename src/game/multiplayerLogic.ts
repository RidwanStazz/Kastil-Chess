import { isValidAvatarId } from './avatars';
import type { AvatarId } from '../types/account';
import type { ColorPreference, PieceColor, PromotionPiece } from '../types/chess';
import type {
  MultiplayerRoom,
  RoomChatMessage,
  RoomEmote,
  RoomLastMove,
  RoomMeta,
  RoomStatus,
  RoomVoiceNote,
  TimeControlSec,
} from '../types/multiplayer';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INITIAL_CHESS_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const ALLOWED_TIME_CONTROLS = new Set<number>([0, 60, 180, 300, 600]);
export const DEFAULT_TIME_CONTROL_SEC: TimeControlSec = 300;
export const EMOTE_COOLDOWN_MS = 2500;
export const EMOTE_DISPLAY_MS = 3000;
export const CHAT_MAX_LENGTH = 200;
export const CHAT_COOLDOWN_MS = 1000;
export const CHAT_PREVIEW_DISPLAY_MS = 3500;
export const CHAT_MAX_MESSAGES = 50;
export const VOICE_MAX_DURATION_MS = 10_000;
export const VOICE_MIN_DURATION_MS = 400;
export const VOICE_MAX_BLOB_BYTES = 600 * 1024;
export const VOICE_MAX_DATA_URL_LENGTH = 800_000;
export const VOICE_MAX_SERVER_DATA_URL_LENGTH = 850_000;
export const VOICE_MAX_NOTES = 15;
export const VOICE_COOLDOWN_MS = 1000;
export const VOICE_AUDIO_BITRATE = 24_000;
export const VOICE_PREVIEW_AUTOPLAY_MS = 4500;
export const VOICE_PREVIEW_BLOCKED_MS = 8000;
export const VOICE_PREFERRED_MIME_TYPES = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/webm',
  '',
] as const;
export const LOW_TIME_WARNING_MS = 15_000;

export const CHAT_QUICK_REPLIES = {
  id: ['Mantap!', 'Awas kena skak 👀', 'Santai bang 😂', 'Waduh blunder!', 'GGWP!'],
  en: ['Nice move!', 'Watch out 👀', 'Easy there 😂', 'Oops blunder!', 'GGWP!'],
} as const;

export const SIMULATED_CHAT_REPLIES = {
  id: [
    'Haha siap, giliranmu!',
    'Waduh tajam juga langkahmu 👀',
    'Santai, masih panjang gamenya 😂',
    'Mantap, lanjut terus!',
    'Hampir aja kena jebakan 😄',
  ],
  en: [
    'Haha alright, your move!',
    'Nice try! 😄',
    'Whoa, sharp move there 👀',
    'Good one, keep going!',
    'Almost fell for that 😂',
  ],
} as const;

export const QUICK_EMOTE_OPTIONS = [
  { key: 'laugh', label: '😂', text: '😂' },
  { key: 'fire', label: '🔥', text: '🔥' },
  { key: 'shock', label: '😱', text: '😱' },
  { key: 'clap', label: '👏', text: '👏' },
  { key: 'gg', label: 'GG!', text: 'GG!' },
  { key: 'oops', label: 'Waduh!', text: 'Waduh!' },
] as const;

export const ALLOWED_EMOTE_CONTENTS = new Set<string>([
  '😂',
  '🔥',
  '😱',
  '👏',
  'GG!',
  'Waduh!',
  'Oops!',
]);

export function normalizeTimeControlSec(
  raw: unknown,
  fallback: TimeControlSec = DEFAULT_TIME_CONTROL_SEC
): TimeControlSec {
  const num = Number(raw);
  if (Number.isFinite(num) && ALLOWED_TIME_CONTROLS.has(num)) {
    return num as TimeControlSec;
  }
  return fallback;
}

export function createDefaultRoomMeta(
  timeControlSec: TimeControlSec = DEFAULT_TIME_CONTROL_SEC,
  turnStartedAt: number | null = null
): RoomMeta {
  const safeSec = normalizeTimeControlSec(timeControlSec, DEFAULT_TIME_CONTROL_SEC);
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

export function createLegacyRoomMeta(): RoomMeta {
  return createDefaultRoomMeta(0, null);
}

export function normalizeRoomEmote(raw: unknown): RoomEmote | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id) return null;
  if (typeof r.senderId !== 'string' || !r.senderId) return null;
  if (typeof r.content !== 'string' || !ALLOWED_EMOTE_CONTENTS.has(r.content)) return null;
  const ts = Number(r.ts);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  return {
    id: r.id.slice(0, 64),
    senderId: r.senderId.slice(0, 128),
    content: r.content,
    ts: Math.floor(ts),
  };
}

export function normalizeRoomMeta(raw: unknown): RoomMeta {
  if (!raw || typeof raw !== 'object') {
    return createLegacyRoomMeta();
  }
  const r = raw as Record<string, unknown>;
  const timeControlSec = normalizeTimeControlSec(r.timeControlSec, 0);
  const fallbackMs = timeControlSec * 1000;
  const whiteRaw = Number(r.whiteTimeMs);
  const blackRaw = Number(r.blackTimeMs);
  const turnStartRaw = r.turnStartedAt === null || r.turnStartedAt === undefined ? null : Number(r.turnStartedAt);
  const rematchCodeRaw = typeof r.rematchRoomCode === 'string' ? normalizeRoomCode(r.rematchRoomCode) : '';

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
    rematchRoomCode: isValidRoomCode(rematchCodeRaw) ? rematchCodeRaw : null,
    lastEmote: normalizeRoomEmote(r.lastEmote),
  };
}

export function formatTimeControlLabel(sec: TimeControlSec): string {
  if (sec <= 0) return '∞';
  return `${Math.round(sec / 60)}m`;
}

export function formatClockMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00';
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function computeRemainingClocks(
  meta: RoomMeta | null | undefined,
  turn: PieceColor,
  isPlaying: boolean,
  nowMs: number
): { whiteMs: number; blackMs: number; timedOutColor: PieceColor | null } | null {
  if (!meta || meta.timeControlSec <= 0) return null;
  let whiteMs = Math.max(0, meta.whiteTimeMs);
  let blackMs = Math.max(0, meta.blackTimeMs);

  if (isPlaying && meta.turnStartedAt !== null && meta.turnStartedAt > 0) {
    const elapsed = Math.max(0, nowMs - meta.turnStartedAt);
    if (turn === 'w') {
      whiteMs = Math.max(0, whiteMs - elapsed);
    } else {
      blackMs = Math.max(0, blackMs - elapsed);
    }
  }

  let timedOutColor: PieceColor | null = null;
  if (isPlaying) {
    if (turn === 'w' && whiteMs <= 0) timedOutColor = 'w';
    else if (turn === 'b' && blackMs <= 0) timedOutColor = 'b';
  }

  return { whiteMs, blackMs, timedOutColor };
}

export function isValidEmoteContent(raw: unknown): raw is string {
  return typeof raw === 'string' && ALLOWED_EMOTE_CONTENTS.has(raw);
}

export function canSendEmote(
  lastSentAtMs: number | null,
  nowMs: number,
  cooldownMs: number = EMOTE_COOLDOWN_MS
): boolean {
  if (lastSentAtMs === null || lastSentAtMs <= 0) return true;
  return nowMs - lastSentAtMs >= cooldownMs;
}

export function sanitizeChatText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, CHAT_MAX_LENGTH);
}

export function canSendChatMessage(
  lastSentAtMs: number | null,
  nowMs: number,
  cooldownMs: number = CHAT_COOLDOWN_MS
): boolean {
  if (lastSentAtMs === null || lastSentAtMs <= 0) return true;
  return nowMs - lastSentAtMs >= cooldownMs;
}

export function normalizeRoomChatMessage(raw: unknown): RoomChatMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const idRaw = r.id;
  const roomRaw = r.roomCode ?? r.room_code;
  const senderIdRaw = r.senderId ?? r.sender_id;
  const senderNameRaw = r.senderName ?? r.sender_name;
  const text = sanitizeChatText(r.text);
  const createdAt = Number(r.createdAt ?? r.created_at);

  if (typeof idRaw !== 'string' || !idRaw.trim()) return null;
  if (typeof roomRaw !== 'string') return null;
  const roomCode = normalizeRoomCode(roomRaw);
  if (!isValidRoomCode(roomCode)) return null;
  if (typeof senderIdRaw !== 'string' || !senderIdRaw.trim()) return null;
  if (!text) return null;
  if (!Number.isFinite(createdAt) || createdAt <= 0) return null;

  return {
    id: idRaw.trim().slice(0, 64),
    roomCode,
    senderId: senderIdRaw.trim().slice(0, 128),
    senderName:
      typeof senderNameRaw === 'string' && senderNameRaw.trim()
        ? senderNameRaw.trim().slice(0, 48)
        : 'Player',
    text,
    createdAt: Math.floor(createdAt),
  };
}

export function mergeRoomChatMessages(
  existing: readonly RoomChatMessage[],
  incoming: readonly RoomChatMessage[],
  maxCount: number = CHAT_MAX_MESSAGES
): RoomChatMessage[] {
  const map = new Map<string, RoomChatMessage>();
  for (const msg of existing) {
    map.set(msg.id, msg);
  }
  for (const msg of incoming) {
    map.set(msg.id, msg);
  }
  const merged = Array.from(map.values()).sort((a, b) => a.createdAt - b.createdAt);
  if (merged.length > maxCount) {
    return merged.slice(merged.length - maxCount);
  }
  return merged;
}

export function formatChatTime(createdAtMs: number): string {
  if (!Number.isFinite(createdAtMs) || createdAtMs <= 0) return '00:00';
  const d = new Date(createdAtMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatUnreadBadgeCount(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  const whole = Math.floor(count);
  if (whole > 9) return '9+';
  return String(whole);
}

export function selectSupportedAudioMimeType(
  isTypeSupported?: (mime: string) => boolean
): string {
  if (typeof isTypeSupported !== 'function') return '';
  for (const mime of VOICE_PREFERRED_MIME_TYPES) {
    if (!mime) return '';
    try {
      if (isTypeSupported(mime)) return mime;
    } catch {
      // Ignore probe error and try next codec
    }
  }
  return '';
}

export function normalizeAudioBlobMimeType(rawMime: string | null | undefined): string {
  const clean = typeof rawMime === 'string' ? rawMime.trim().toLowerCase() : '';
  if (!clean || clean.includes('mp4') || clean.startsWith('video/')) {
    return 'audio/mp4';
  }
  return clean;
}

export function normalizeAudioDataUrlPrefix(rawDataUrl: string): string {
  const trimmed = rawDataUrl.trim();
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx <= 0) return trimmed;
  const header = trimmed.slice(0, commaIdx);
  const payload = trimmed.slice(commaIdx + 1);
  if (/^data:(?:video\/mp4|application\/octet-stream)(?:;[^,]*)?;base64$/i.test(header)) {
    return `data:audio/mp4;base64,${payload}`;
  }
  return trimmed;
}

export function sanitizeAudioDataUrl(
  raw: unknown,
  maxLength: number = VOICE_MAX_DATA_URL_LENGTH
): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = normalizeAudioDataUrlPrefix(raw);
  if (normalized.length < 32 || normalized.length > maxLength) return null;
  const commaIdx = normalized.indexOf(',');
  if (commaIdx <= 0) return null;
  const header = normalized.slice(0, commaIdx);
  const base64Payload = normalized.slice(commaIdx + 1).replace(/\s+/g, '');
  if (
    !/^data:audio\/(?:mp4|webm|ogg|mpeg|mp3|aac|wav|x-wav|x-m4a|3gpp)(?:;[a-z0-9=._+-]+)*;base64$/i.test(
      header
    )
  ) {
    return null;
  }
  if (!base64Payload || base64Payload.length > maxLength) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(base64Payload)) return null;
  return `${header},${base64Payload}`;
}

export function decodeBase64DataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
  if (typeof dataUrl !== 'string') return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx <= 0) return null;
  const base64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
  if (!base64) return null;
  try {
    let binary: string;
    if (typeof atob === 'function') {
      binary = atob(base64);
    } else if (typeof Buffer !== 'undefined') {
      const buf = Buffer.from(base64, 'base64');
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    } else {
      return null;
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  } catch {
    return null;
  }
}

export function normalizeRoomVoiceNote(raw: unknown): RoomVoiceNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const idRaw = r.id;
  const roomRaw = r.roomCode ?? r.room_code;
  const senderIdRaw = r.senderId ?? r.sender_id;
  const senderNameRaw = r.senderName ?? r.sender_name;
  const audioData = sanitizeAudioDataUrl(
    r.audioData ?? r.audio_data,
    VOICE_MAX_SERVER_DATA_URL_LENGTH
  );
  const durationRaw = Number(r.durationMs ?? r.duration_ms);
  const createdAt = Number(r.createdAt ?? r.created_at);

  if (typeof idRaw !== 'string' || !idRaw.trim()) return null;
  if (typeof roomRaw !== 'string') return null;
  const roomCode = normalizeRoomCode(roomRaw);
  if (!isValidRoomCode(roomCode)) return null;
  if (typeof senderIdRaw !== 'string' || !senderIdRaw.trim()) return null;
  if (!audioData) return null;
  if (!Number.isFinite(durationRaw) || durationRaw < VOICE_MIN_DURATION_MS) return null;
  if (!Number.isFinite(createdAt) || createdAt <= 0) return null;

  return {
    id: idRaw.trim().slice(0, 64),
    roomCode,
    senderId: senderIdRaw.trim().slice(0, 128),
    senderName:
      typeof senderNameRaw === 'string' && senderNameRaw.trim()
        ? senderNameRaw.trim().slice(0, 48)
        : 'Player',
    audioData,
    durationMs: Math.min(10500, Math.round(durationRaw)),
    createdAt: Math.floor(createdAt),
  };
}

export function mergeRoomVoiceNotes(
  existing: readonly RoomVoiceNote[],
  incoming: readonly RoomVoiceNote[],
  maxCount: number = VOICE_MAX_NOTES
): RoomVoiceNote[] {
  const map = new Map<string, RoomVoiceNote>();
  for (const note of existing) {
    map.set(note.id, note);
  }
  for (const note of incoming) {
    map.set(note.id, note);
  }
  const merged = Array.from(map.values()).sort((a, b) => a.createdAt - b.createdAt);
  if (merged.length > maxCount) {
    return merged.slice(merged.length - maxCount);
  }
  return merged;
}

export function formatVoiceDuration(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return '0:00';
  const totalSec = Math.max(1, Math.min(60, Math.round(durationMs / 1000)));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatVoiceSecondsDecimal(elapsedMs: number): string {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return '0.0';
  const clamped = Math.min(VOICE_MAX_DURATION_MS, Math.max(0, elapsedMs));
  return (clamped / 1000).toFixed(1);
}

export type ChatTimelineItem =
  | { kind: 'text'; id: string; createdAt: number; message: RoomChatMessage }
  | { kind: 'voice'; id: string; createdAt: number; voiceNote: RoomVoiceNote };

export function buildUnifiedChatTimeline(
  messages: readonly RoomChatMessage[],
  voiceNotes: readonly RoomVoiceNote[]
): ChatTimelineItem[] {
  const items: ChatTimelineItem[] = [
    ...messages.map((message) => ({
      kind: 'text' as const,
      id: message.id,
      createdAt: message.createdAt,
      message,
    })),
    ...voiceNotes.map((voiceNote) => ({
      kind: 'voice' as const,
      id: voiceNote.id,
      createdAt: voiceNote.createdAt,
      voiceNote,
    })),
  ];
  return items.sort((a, b) => {
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    if (a.kind !== b.kind) return a.kind === 'text' ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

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
    meta: normalizeRoomMeta(r.meta),
  };
}
