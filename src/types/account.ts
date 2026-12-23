import type { CampaignProgressState } from './chess';

export type AvatarId =
  | 'golden-knight'
  | 'royal-queen'
  | 'shadow-king'
  | 'crystal-rook'
  | 'mystic-bishop'
  | 'iron-pawn';

export type ConnectionMode = 'cloud' | 'local';

export type AuthModalMode = 'login' | 'register' | 'upgrade';

export interface PlayerProfile {
  id: string;
  username: string;
  displayName: string;
  isGuest: boolean;
  avatarId: AvatarId;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
  createdAt: string;
  updatedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  username: string;
  displayName: string;
  isGuest: boolean;
  avatarId: AvatarId;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface AuthSessionResult {
  ok: boolean;
  error?: string;
  status?: number;
  unauthorized?: boolean;
  connectionMode: ConnectionMode;
  profile?: PlayerProfile;
  campaignProgress?: CampaignProgressState;
}

export interface ProfileMutationResult {
  ok: boolean;
  error?: string;
  status?: number;
  unauthorized?: boolean;
  connectionMode: ConnectionMode;
  profile?: PlayerProfile;
  campaignProgress?: CampaignProgressState;
  eloDelta?: number;
}

export type SessionVerifyStatus =
  | 'none'
  | 'valid'
  | 'guest_refreshed'
  | 'expired'
  | 'offline';

export interface SessionVerifyResult {
  status: SessionVerifyStatus;
  connectionMode: ConnectionMode;
  profile?: PlayerProfile;
  campaignProgress?: CampaignProgressState;
}

export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
  connectionMode: ConnectionMode;
}
