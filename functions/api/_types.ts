export interface D1Meta {
  changes?: number;
  duration?: number;
  last_row_id?: number;
}

export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  DB: D1Database;
}

export interface EventContext<E = Env> {
  request: Request;
  env: E;
  params: Record<string, string | string[]>;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  data: Record<string, unknown>;
}

export type PagesFunction<E = Env> = (context: EventContext<E>) => Response | Promise<Response>;

export interface UserRow {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  is_guest: number;
  avatar_id: string;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
  auth_token: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicUserPayload {
  id: string;
  username: string;
  displayName: string;
  isGuest: boolean;
  avatarId: string;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignProgressRow {
  user_id: string;
  unlocked_stage: number;
  stage_stars: string;
  updated_at: string;
}
