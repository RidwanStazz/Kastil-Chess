import type { AvatarId, ConnectionMode, PlayerProfile } from './account';
import type { PieceColor, PromotionPiece } from './chess';

export type RoomStatus = 'waiting' | 'playing' | 'finished' | 'cancelled';

export type TimeControlSec = 0 | 60 | 180 | 300 | 600;

export const TIME_CONTROL_OPTIONS: readonly TimeControlSec[] = [0, 60, 180, 300, 600] as const;

export interface RoomEmote {
  id: string;
  senderId: string;
  content: string;
  ts: number;
}

export interface RoomMeta {
  timeControlSec: TimeControlSec;
  whiteTimeMs: number;
  blackTimeMs: number;
  turnStartedAt: number | null;
  drawOfferBy: string | null;
  rematchRequestedBy: string | null;
  rematchRoomCode: string | null;
  lastEmote: RoomEmote | null;
}

export interface RoomLastMove {
  from: string;
  to: string;
  promotion?: PromotionPiece;
  captured?: string;
  san?: string;
}

export interface MultiplayerRoom {
  roomCode: string;
  hostId: string;
  hostName: string;
  hostAvatar: AvatarId;
  hostElo: number;
  guestId: string | null;
  guestName: string | null;
  guestAvatar: AvatarId | null;
  guestElo: number | null;
  hostColor: PieceColor;
  fen: string;
  pgn: string;
  lastMove: RoomLastMove | null;
  turn: PieceColor;
  status: RoomStatus;
  winner: PieceColor | 'draw' | null;
  endReason: string | null;
  moveCount: number;
  createdAt: string;
  updatedAt: string;
  isSimulated?: boolean;
  meta?: RoomMeta;
}

export interface RoomChatMessage {
  id: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: number;
}

export interface RoomVoiceNote {
  id: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  audioData: string;
  durationMs: number;
  createdAt: number;
}

export interface RoomApiResult {
  ok: boolean;
  error?: string;
  status?: number;
  unauthorized?: boolean;
  connectionMode: ConnectionMode;
  room?: MultiplayerRoom;
  rematchRoom?: MultiplayerRoom;
  message?: RoomChatMessage;
  messages?: RoomChatMessage[];
  voiceNote?: RoomVoiceNote;
  voiceNotes?: RoomVoiceNote[];
  guestRefreshedProfile?: PlayerProfile;
}

export interface OpenRoomsResult {
  ok: boolean;
  connectionMode: ConnectionMode;
  rooms: MultiplayerRoom[];
}
