import { buildApiUrl } from '../config/api';
import {
  applyEloUpdate,
  AUTH_TOKEN_KEY,
  AUTH_USER_KEY,
  classifySessionVerifyOutcome,
  DEFAULT_PLAYER_ELO,
  LEGACY_ACTIVE_PROFILE_KEY,
  mergeCampaignProgress,
  normalizePlayerProfile,
  resolveMissingTokenAction,
  sortAndRankLeaderboard,
  validateDisplayName,
  validatePassword,
  validateUsername,
} from '../game/accountLogic';
import { isValidAvatarId } from '../game/avatars';
import {
  loadCampaignProgress,
  normalizeProgressState,
  saveCampaignProgress,
} from '../game/progressStore';
import { resolveInitialLanguage } from '../i18n/i18nLogic';
import type {
  AuthSessionResult,
  AvatarId,
  ConnectionMode,
  LeaderboardEntry,
  LeaderboardResponse,
  PlayerProfile,
  ProfileMutationResult,
  SessionVerifyResult,
} from '../types/account';
import type { CampaignProgressState } from '../types/chess';

const LOCAL_USERS_KEY = 'kastil_chess_local_users_v1';
const REQUEST_TIMEOUT_MS = 3800;

interface LocalUserRecord {
  profile: PlayerProfile;
  passwordHash: string;
}

let detectedMode: ConnectionMode = 'local';
let cloudUnavailableUntil = 0;
const CLOUD_RETRY_COOLDOWN_MS = 60_000;

function isCloudTemporarilySkipped(): boolean {
  return detectedMode === 'local' && Date.now() < cloudUnavailableUntil;
}

const LOCAL_SEED_PLAYERS: Array<Omit<LeaderboardEntry, 'rank'>> = [
  {
    id: 'seed-1',
    username: 'arya_grandmaster',
    displayName: 'Arya Nusantara',
    isGuest: false,
    avatarId: 'shadow-king',
    elo: 1485,
    wins: 42,
    draws: 9,
    losses: 11,
  },
  {
    id: 'seed-2',
    username: 'kirana_queen',
    displayName: 'Kirana Dewi',
    isGuest: false,
    avatarId: 'royal-queen',
    elo: 1362,
    wins: 35,
    draws: 7,
    losses: 14,
  },
  {
    id: 'seed-3',
    username: 'bima_rook',
    displayName: 'Bima Sakti',
    isGuest: false,
    avatarId: 'crystal-rook',
    elo: 1218,
    wins: 28,
    draws: 6,
    losses: 16,
  },
  {
    id: 'seed-4',
    username: 'nadia_bishop',
    displayName: 'Nadia Lestari',
    isGuest: false,
    avatarId: 'mystic-bishop',
    elo: 1104,
    wins: 22,
    draws: 5,
    losses: 15,
  },
  {
    id: 'seed-5',
    username: 'fajar_knight',
    displayName: 'Fajar Pratama',
    isGuest: false,
    avatarId: 'golden-knight',
    elo: 985,
    wins: 17,
    draws: 4,
    losses: 13,
  },
  {
    id: 'seed-6',
    username: 'siti_vanguard',
    displayName: 'Siti Rahma',
    isGuest: false,
    avatarId: 'iron-pawn',
    elo: 874,
    wins: 11,
    draws: 3,
    losses: 10,
  },
  {
    id: 'seed-7',
    username: 'dimas_castle',
    displayName: 'Dimas Putra',
    isGuest: false,
    avatarId: 'crystal-rook',
    elo: 760,
    wins: 6,
    draws: 2,
    losses: 9,
  },
];

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function hashLocalPassword(password: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const salt = new Uint8Array(16);
    crypto.getRandomValues(salt);
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
      'deriveBits',
    ]);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 12_000 },
      key,
      256
    );
    return `pbkdf2$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
  }
  return `unavailable$${Math.random().toString(36).slice(2)}`;
}

async function verifyLocalPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  if (typeof crypto === 'undefined' || !crypto.subtle) return false;
  const salt = hexToBytes(parts[1]);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 12_000 },
    key,
    256
  );
  const actual = bytesToHex(new Uint8Array(bits));
  if (actual.length !== parts[2].length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i += 1) {
    diff |= actual.charCodeAt(i) ^ parts[2].charCodeAt(i);
  }
  return diff === 0;
}

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function loadLocalUsers(): LocalUserRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Partial<LocalUserRecord>;
        const profile = normalizePlayerProfile(rec.profile);
        if (!profile || typeof rec.passwordHash !== 'string') return null;
        return { profile, passwordHash: rec.passwordHash };
      })
      .filter((x): x is LocalUserRecord => x !== null);
  } catch {
    return [];
  }
}

function saveLocalUsers(users: LocalUserRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage quota issues inside WebViews
  }
}

export function getStoredAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) return null;
    const trimmed = token.trim();
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

function saveStoredAuthToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!token || !token.trim()) {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
      return;
    }
    window.localStorage.setItem(AUTH_TOKEN_KEY, token.trim());
  } catch {
    // Ignore storage quota issues inside WebViews
  }
}

export function loadActiveLocalProfile(): PlayerProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    if (raw) {
      return normalizePlayerProfile(JSON.parse(raw));
    }
    // One-time migration from legacy profile storage key
    const legacyRaw = window.localStorage.getItem(LEGACY_ACTIVE_PROFILE_KEY);
    if (!legacyRaw) return null;
    const migrated = normalizePlayerProfile(JSON.parse(legacyRaw));
    if (migrated) {
      window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(migrated));
      window.localStorage.removeItem(LEGACY_ACTIVE_PROFILE_KEY);
    }
    return migrated;
  } catch {
    return null;
  }
}

function saveActiveLocalProfile(profile: PlayerProfile | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!profile) {
      window.localStorage.removeItem(AUTH_USER_KEY);
      window.localStorage.removeItem(LEGACY_ACTIVE_PROFILE_KEY);
      return;
    }
    window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(profile));
    window.localStorage.removeItem(LEGACY_ACTIVE_PROFILE_KEY);
  } catch {
    // Ignore storage quota issues
  }
}

export function saveSession(token: string | null, profile: PlayerProfile): void {
  saveStoredAuthToken(token);
  saveActiveLocalProfile(profile);
}

export function clearSession(): void {
  saveStoredAuthToken(null);
  saveActiveLocalProfile(null);
}

function upsertLocalUser(profile: PlayerProfile, passwordHash?: string): void {
  const users = loadLocalUsers();
  const idx = users.findIndex((u) => u.profile.id === profile.id);
  if (idx >= 0) {
    users[idx] = {
      profile,
      passwordHash: passwordHash ?? users[idx].passwordHash,
    };
  } else if (passwordHash) {
    users.push({ profile, passwordHash });
  }
  saveLocalUsers(users);
}

export interface ApiFetchResult<T> {
  reachable: boolean;
  status: number;
  data: T | null;
}

export function resetCloudCooldown(): void {
  cloudUnavailableUntil = 0;
}

/**
 * Safe fetch wrapper that detects when `/api/...` is NOT backed by Cloudflare Pages JSON
 * (for example in AI Studio preview where SPA HTML fallback responds or offline mobile).
 */
export async function apiRequest<T extends Record<string, unknown>>(
  path: string,
  options: RequestInit = {},
  forceRetry = false
): Promise<ApiFetchResult<T>> {
  if (!forceRetry && isCloudTemporarilySkipped()) {
    return { reachable: false, status: 0, data: null };
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');
    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    // Always read the latest token directly from localStorage (never stale memory state)
    const activeToken = getStoredAuthToken();
    if (activeToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${activeToken}`);
    }

    const res = await fetch(buildApiUrl(path), {
      ...options,
      headers,
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      cloudUnavailableUntil = Date.now() + CLOUD_RETRY_COOLDOWN_MS;
      return { reachable: false, status: res.status, data: null };
    }

    const json = (await res.json()) as T;
    if (!json || typeof json !== 'object' || typeof json.ok !== 'boolean') {
      cloudUnavailableUntil = Date.now() + CLOUD_RETRY_COOLDOWN_MS;
      return { reachable: false, status: res.status, data: null };
    }

    // D1 not bound yet on server (503) falls back cleanly to local preview mode
    if (res.status === 503) {
      cloudUnavailableUntil = Date.now() + CLOUD_RETRY_COOLDOWN_MS;
      return { reachable: false, status: res.status, data: json };
    }

    detectedMode = 'cloud';
    cloudUnavailableUntil = 0;
    return { reachable: true, status: res.status, data: json };
  } catch {
    cloudUnavailableUntil = Date.now() + CLOUD_RETRY_COOLDOWN_MS;
    return { reachable: false, status: 0, data: null };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

const tryCloudJson = apiRequest;

export function getConnectionMode(): ConnectionMode {
  return detectedMode;
}

export async function probeCloudConnection(): Promise<ConnectionMode> {
  const res = await tryCloudJson<{ ok: boolean; entries?: unknown[] }>(
    '/api/leaderboard',
    { method: 'GET' },
    true
  );
  detectedMode = res.reachable && res.status < 500 ? 'cloud' : 'local';
  return detectedMode;
}

export async function verifyCloudSession(): Promise<SessionVerifyResult> {
  const currentProfile = loadActiveLocalProfile();
  const storedToken = getStoredAuthToken();

  if (!currentProfile && !storedToken) {
    return { status: 'none', connectionMode: detectedMode };
  }

  // Handle stale local-only profiles or missing tokens once Cloud D1 becomes reachable
  if (!storedToken && currentProfile) {
    const mode = await probeCloudConnection();
    const action = resolveMissingTokenAction({
      cloudReachable: mode === 'cloud',
      hasProfile: true,
      isGuest: currentProfile.isGuest,
    });
    if (action === 'none') {
      return { status: 'offline', connectionMode: mode, profile: currentProfile };
    }
    if (action === 'refresh_guest') {
      const refreshed = await loginAsGuest(currentProfile.avatarId);
      if (refreshed.ok && refreshed.profile && refreshed.connectionMode === 'cloud') {
        return {
          status: 'guest_refreshed',
          connectionMode: 'cloud',
          profile: refreshed.profile,
          campaignProgress: refreshed.campaignProgress,
        };
      }
      return { status: 'offline', connectionMode: detectedMode, profile: currentProfile };
    }
    clearSession();
    return { status: 'expired', connectionMode: 'cloud' };
  }

  const res = await tryCloudJson<{
    ok: boolean;
    error?: string;
    user?: unknown;
    campaignProgress?: unknown;
  }>('/api/profile', { method: 'GET' }, true);

  const classification = classifySessionVerifyOutcome({
    reachable: res.reachable,
    status: res.status,
    ok: Boolean(res.data?.ok),
    isGuest: Boolean(currentProfile?.isGuest),
  });

  if (classification === 'offline') {
    return {
      status: 'offline',
      connectionMode: res.reachable ? detectedMode : 'local',
      profile: currentProfile ?? undefined,
    };
  }

  if (classification === 'expired_guest') {
    const refreshed = await loginAsGuest(currentProfile?.avatarId ?? 'iron-pawn');
    if (refreshed.ok && refreshed.profile && refreshed.connectionMode === 'cloud') {
      return {
        status: 'guest_refreshed',
        connectionMode: 'cloud',
        profile: refreshed.profile,
        campaignProgress: refreshed.campaignProgress,
      };
    }
    return {
      status: 'offline',
      connectionMode: detectedMode,
      profile: currentProfile ?? undefined,
    };
  }

  if (classification === 'expired_registered') {
    clearSession();
    return { status: 'expired', connectionMode: 'cloud' };
  }

  const remoteProfile = normalizePlayerProfile(res.data?.user);
  if (!remoteProfile) {
    return {
      status: 'offline',
      connectionMode: detectedMode,
      profile: currentProfile ?? undefined,
    };
  }

  // Keep existing valid token and persist latest synced user profile
  saveSession(storedToken, remoteProfile);

  const localProgress = loadCampaignProgress();
  const remoteProgress = normalizeProgressState(res.data?.campaignProgress);
  const mergedCampaign = mergeCampaignProgress(localProgress, remoteProgress);
  saveCampaignProgress(mergedCampaign);

  return {
    status: 'valid',
    connectionMode: 'cloud',
    profile: remoteProfile,
    campaignProgress: mergedCampaign,
  };
}

async function syncAndMergeCampaignAfterAuth(
  remoteRaw: unknown
): Promise<CampaignProgressState> {
  const localProgress = loadCampaignProgress();
  const remoteProgress = normalizeProgressState(remoteRaw);
  const merged = mergeCampaignProgress(localProgress, remoteProgress);
  saveCampaignProgress(merged);

  if (getStoredAuthToken() && detectedMode === 'cloud') {
    await tryCloudJson<{ ok: boolean; campaignProgress?: unknown }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify({
        action: 'sync_campaign',
        campaignProgress: merged,
      }),
    });
  }
  return merged;
}

export async function registerAccount(input: {
  username: string;
  displayName: string;
  password: string;
  avatarId?: AvatarId;
}): Promise<AuthSessionResult> {
  const uErr = validateUsername(input.username);
  if (uErr) return { ok: false, error: uErr, connectionMode: detectedMode };
  const dErr = validateDisplayName(input.displayName);
  if (dErr) return { ok: false, error: dErr, connectionMode: detectedMode };
  const pErr = validatePassword(input.password);
  if (pErr) return { ok: false, error: pErr, connectionMode: detectedMode };

  const cleanUsername = input.username.trim().toLowerCase();
  const cleanDisplayName = input.displayName.trim();
  const avatarId: AvatarId =
    input.avatarId && isValidAvatarId(input.avatarId) ? input.avatarId : 'golden-knight';

  const cloud = await tryCloudJson<{
    ok: boolean;
    error?: string;
    authToken?: string;
    user?: unknown;
    campaignProgress?: unknown;
  }>('/api/auth', {
    method: 'POST',
    body: JSON.stringify({
      action: 'register',
      username: cleanUsername,
      displayName: cleanDisplayName,
      password: input.password,
      avatarId,
    }),
  });

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        error: cloud.data.error || 'Gagal mendaftar akun.',
        connectionMode: 'cloud',
      };
    }
    const profile = normalizePlayerProfile(cloud.data.user);
    if (!profile) {
      return { ok: false, error: 'Gagal memuat profil. Periksa koneksi internetmu.', connectionMode: 'cloud' };
    }
    const token = typeof cloud.data.authToken === 'string' ? cloud.data.authToken : null;
    saveSession(token, profile);
    const mergedCampaign = await syncAndMergeCampaignAfterAuth(cloud.data.campaignProgress);
    return {
      ok: true,
      connectionMode: 'cloud',
      profile,
      campaignProgress: mergedCampaign,
    };
  }

  // Graceful localStorage fallback
  detectedMode = 'local';
  const users = loadLocalUsers();
  if (users.some((u) => u.profile.username.toLowerCase() === cleanUsername)) {
    return {
      ok: false,
      error: 'Username sudah digunakan.',
      connectionMode: 'local',
    };
  }

  const now = new Date().toISOString();
  const profile: PlayerProfile = {
    id: generateLocalId('usr'),
    username: cleanUsername,
    displayName: cleanDisplayName,
    isGuest: false,
    avatarId,
    elo: DEFAULT_PLAYER_ELO,
    wins: 0,
    losses: 0,
    draws: 0,
    createdAt: now,
    updatedAt: now,
  };
  const passwordHash = await hashLocalPassword(input.password);
  upsertLocalUser(profile, passwordHash);
  saveSession(null, profile);
  const campaignProgress = loadCampaignProgress();

  return {
    ok: true,
    connectionMode: 'local',
    profile,
    campaignProgress,
  };
}

export async function loginAccount(input: {
  username: string;
  password: string;
}): Promise<AuthSessionResult> {
  const cleanUsername = input.username.trim().toLowerCase();
  if (!cleanUsername || !input.password) {
    return {
      ok: false,
      error: 'Username dan password wajib diisi.',
      connectionMode: detectedMode,
    };
  }

  const cloud = await tryCloudJson<{
    ok: boolean;
    error?: string;
    authToken?: string;
    user?: unknown;
    campaignProgress?: unknown;
  }>('/api/auth', {
    method: 'POST',
    body: JSON.stringify({
      action: 'login',
      username: cleanUsername,
      password: input.password,
    }),
  });

  if (cloud.reachable && cloud.data) {
    if (!cloud.data.ok) {
      return {
        ok: false,
        error: cloud.data.error || 'Username atau password salah.',
        connectionMode: 'cloud',
      };
    }
    const profile = normalizePlayerProfile(cloud.data.user);
    if (!profile) {
      return { ok: false, error: 'Gagal memuat profil. Periksa koneksi internetmu.', connectionMode: 'cloud' };
    }
    const token = typeof cloud.data.authToken === 'string' ? cloud.data.authToken : null;
    saveSession(token, profile);
    const mergedCampaign = await syncAndMergeCampaignAfterAuth(cloud.data.campaignProgress);
    return {
      ok: true,
      connectionMode: 'cloud',
      profile,
      campaignProgress: mergedCampaign,
    };
  }

  // Graceful localStorage fallback
  detectedMode = 'local';
  const users = loadLocalUsers();
  const match = users.find(
    (u) => !u.profile.isGuest && u.profile.username.toLowerCase() === cleanUsername
  );
  if (!match) {
    return {
      ok: false,
      error: 'Akun belum ditemukan di perangkat ini. Silakan daftar atau masuk sebagai Tamu.',
      connectionMode: 'local',
    };
  }

  const valid = await verifyLocalPassword(input.password, match.passwordHash);
  if (!valid) {
    return {
      ok: false,
      error: 'Username atau password salah.',
      connectionMode: 'local',
    };
  }

  saveSession(null, match.profile);
  const campaignProgress = loadCampaignProgress();

  return {
    ok: true,
    connectionMode: 'local',
    profile: match.profile,
    campaignProgress,
  };
}

export async function loginAsGuest(avatarId: AvatarId = 'iron-pawn'): Promise<AuthSessionResult> {
  const cloud = await tryCloudJson<{
    ok: boolean;
    error?: string;
    authToken?: string;
    user?: unknown;
    campaignProgress?: unknown;
  }>('/api/auth', {
    method: 'POST',
    body: JSON.stringify({
      action: 'guest',
      avatarId,
    }),
  });

  if (cloud.reachable && cloud.data && cloud.data.ok) {
    const profile = normalizePlayerProfile(cloud.data.user);
    if (profile) {
      const token = typeof cloud.data.authToken === 'string' ? cloud.data.authToken : null;
      saveSession(token, profile);
      const mergedCampaign = await syncAndMergeCampaignAfterAuth(cloud.data.campaignProgress);
      return {
        ok: true,
        connectionMode: 'cloud',
        profile,
        campaignProgress: mergedCampaign,
      };
    }
  }

  detectedMode = 'local';
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const activeLang = resolveInitialLanguage(
    typeof window !== 'undefined' ? window.localStorage : null,
    typeof navigator !== 'undefined' ? navigator.language : null
  );
  const now = new Date().toISOString();
  const profile: PlayerProfile = {
    id: generateLocalId('guest'),
    username: `guest_${suffix.toLowerCase()}`,
    displayName: `${activeLang === 'en' ? 'Guest' : 'Tamu'} ${suffix}`,
    isGuest: true,
    avatarId,
    elo: DEFAULT_PLAYER_ELO,
    wins: 0,
    losses: 0,
    draws: 0,
    createdAt: now,
    updatedAt: now,
  };

  saveSession(null, profile);
  return {
    ok: true,
    connectionMode: 'local',
    profile,
    campaignProgress: loadCampaignProgress(),
  };
}

export async function upgradeGuestAccount(
  currentProfile: PlayerProfile,
  input: {
    username: string;
    displayName: string;
    password: string;
  }
): Promise<AuthSessionResult> {
  const uErr = validateUsername(input.username);
  if (uErr) return { ok: false, error: uErr, connectionMode: detectedMode };
  const dErr = validateDisplayName(input.displayName);
  if (dErr) return { ok: false, error: dErr, connectionMode: detectedMode };
  const pErr = validatePassword(input.password);
  if (pErr) return { ok: false, error: pErr, connectionMode: detectedMode };

  const cleanUsername = input.username.trim().toLowerCase();
  const cleanDisplayName = input.displayName.trim();

  if (detectedMode === 'cloud' && getStoredAuthToken()) {
    const cloud = await tryCloudJson<{
      ok: boolean;
      error?: string;
      authToken?: string;
      user?: unknown;
      campaignProgress?: unknown;
    }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({
        action: 'upgrade',
        username: cleanUsername,
        displayName: cleanDisplayName,
        password: input.password,
      }),
    });

    if (cloud.reachable && cloud.data) {
      if (!cloud.data.ok) {
        if (cloud.status === 401) {
          return {
            ok: false,
            unauthorized: true,
            status: 401,
            error: cloud.data.error || 'Sesi tamu berakhir. Silakan ulangi.',
            connectionMode: 'cloud',
          };
        }
        return {
          ok: false,
          status: cloud.status,
          error: cloud.data.error || 'Gagal upgrade akun tamu.',
          connectionMode: 'cloud',
        };
      }
      const upgraded = normalizePlayerProfile(cloud.data.user);
      if (!upgraded) {
        return { ok: false, error: 'Gagal menyimpan akun. Periksa koneksi internetmu.', connectionMode: 'cloud' };
      }
      const token = typeof cloud.data.authToken === 'string' ? cloud.data.authToken : null;
      saveSession(token, upgraded);
      const mergedCampaign = await syncAndMergeCampaignAfterAuth(cloud.data.campaignProgress);
      return {
        ok: true,
        connectionMode: 'cloud',
        profile: upgraded,
        campaignProgress: mergedCampaign,
      };
    }
  }

  // Try registering directly on cloud if server happens to be live without guest token
  const localUsers = loadLocalUsers();
  if (
    localUsers.some(
      (u) => u.profile.id !== currentProfile.id && u.profile.username.toLowerCase() === cleanUsername
    )
  ) {
    return {
      ok: false,
      error: 'Username sudah digunakan.',
      connectionMode: 'local',
    };
  }

  const upgraded: PlayerProfile = {
    ...currentProfile,
    username: cleanUsername,
    displayName: cleanDisplayName,
    isGuest: false,
    updatedAt: new Date().toISOString(),
  };

  const passwordHash = await hashLocalPassword(input.password);
  upsertLocalUser(upgraded, passwordHash);
  saveActiveLocalProfile(upgraded);

  return {
    ok: true,
    connectionMode: detectedMode,
    profile: upgraded,
    campaignProgress: loadCampaignProgress(),
  };
}

export async function updatePlayerProfile(
  currentProfile: PlayerProfile,
  patch: { displayName?: string; avatarId?: AvatarId }
): Promise<ProfileMutationResult> {
  if (patch.displayName !== undefined) {
    const err = validateDisplayName(patch.displayName);
    if (err) return { ok: false, error: err, connectionMode: detectedMode };
  }
  if (patch.avatarId !== undefined && !isValidAvatarId(patch.avatarId)) {
    return { ok: false, error: 'Avatar tidak valid.', connectionMode: detectedMode };
  }

  const nextLocal: PlayerProfile = {
    ...currentProfile,
    displayName:
      patch.displayName !== undefined ? patch.displayName.trim() : currentProfile.displayName,
    avatarId: patch.avatarId !== undefined ? patch.avatarId : currentProfile.avatarId,
    updatedAt: new Date().toISOString(),
  };

  if (detectedMode === 'cloud' && getStoredAuthToken()) {
    const cloud = await tryCloudJson<{ ok: boolean; error?: string; user?: unknown }>(
      '/api/profile',
      {
        method: 'PUT',
        body: JSON.stringify({
          action: 'update_profile',
          displayName: nextLocal.displayName,
          avatarId: nextLocal.avatarId,
        }),
      }
    );
    if (cloud.reachable && cloud.data) {
      if (!cloud.data.ok) {
        if (cloud.status === 401 && !currentProfile.isGuest) {
          clearSession();
          return {
            ok: false,
            unauthorized: true,
            status: 401,
            error: cloud.data.error || 'Sesi login berakhir, silakan masuk kembali.',
            connectionMode: 'cloud',
          };
        }
        return {
          ok: false,
          status: cloud.status,
          error: cloud.data.error || 'Gagal menyimpan perubahan profil.',
          connectionMode: 'cloud',
        };
      }
      const normalized = normalizePlayerProfile(cloud.data.user) ?? nextLocal;
      saveActiveLocalProfile(normalized);
      return { ok: true, connectionMode: 'cloud', profile: normalized };
    }
  }

  saveActiveLocalProfile(nextLocal);
  upsertLocalUser(nextLocal);
  return { ok: true, connectionMode: detectedMode, profile: nextLocal };
}

export async function recordMatchOutcome(
  currentProfile: PlayerProfile,
  input: {
    result: 'win' | 'draw' | 'loss';
    opponentElo: number;
    campaignProgress?: CampaignProgressState;
  }
): Promise<ProfileMutationResult> {
  const { newElo, eloDelta } = applyEloUpdate(
    currentProfile.elo,
    input.opponentElo,
    input.result
  );

  const nextLocal: PlayerProfile = {
    ...currentProfile,
    elo: newElo,
    wins: currentProfile.wins + (input.result === 'win' ? 1 : 0),
    draws: currentProfile.draws + (input.result === 'draw' ? 1 : 0),
    losses: currentProfile.losses + (input.result === 'loss' ? 1 : 0),
    updatedAt: new Date().toISOString(),
  };

  if (detectedMode === 'cloud' && getStoredAuthToken()) {
    const cloud = await tryCloudJson<{
      ok: boolean;
      error?: string;
      eloDelta?: number;
      user?: unknown;
    }>('/api/profile', {
      method: 'POST',
      body: JSON.stringify({
        action: 'record_match',
        result: input.result,
        opponentElo: input.opponentElo,
      }),
    });

    if (input.campaignProgress) {
      await tryCloudJson<{ ok: boolean }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          action: 'sync_campaign',
          campaignProgress: input.campaignProgress,
        }),
      });
    }

    if (cloud.reachable && cloud.data && cloud.data.ok) {
      const serverProfile = normalizePlayerProfile(cloud.data.user) ?? nextLocal;
      saveActiveLocalProfile(serverProfile);
      return {
        ok: true,
        connectionMode: 'cloud',
        profile: serverProfile,
        eloDelta: typeof cloud.data.eloDelta === 'number' ? cloud.data.eloDelta : eloDelta,
      };
    }
  }

  saveActiveLocalProfile(nextLocal);
  upsertLocalUser(nextLocal);
  return {
    ok: true,
    connectionMode: detectedMode,
    profile: nextLocal,
    eloDelta,
  };
}

export async function fetchLeaderboard(
  currentProfile: PlayerProfile | null
): Promise<LeaderboardResponse> {
  const cloud = await tryCloudJson<{ ok: boolean; entries?: unknown[] }>('/api/leaderboard', {
    method: 'GET',
  });

  if (cloud.reachable && cloud.data && cloud.data.ok && Array.isArray(cloud.data.entries)) {
    const entries: LeaderboardEntry[] = [];
    cloud.data.entries.forEach((item, idx) => {
      const p = normalizePlayerProfile(item);
      if (p) {
        entries.push({
          rank: idx + 1,
          id: p.id,
          username: p.username,
          displayName: p.displayName,
          isGuest: p.isGuest,
          avatarId: p.avatarId,
          elo: p.elo,
          wins: p.wins,
          losses: p.losses,
          draws: p.draws,
        });
      }
    });
    return { entries, connectionMode: 'cloud' };
  }

  detectedMode = 'local';
  const combined = new Map<string, Omit<LeaderboardEntry, 'rank'>>();
  for (const seed of LOCAL_SEED_PLAYERS) {
    combined.set(seed.id, seed);
  }
  for (const rec of loadLocalUsers()) {
    const p = rec.profile;
    combined.set(p.id, {
      id: p.id,
      username: p.username,
      displayName: p.displayName,
      isGuest: p.isGuest,
      avatarId: p.avatarId,
      elo: p.elo,
      wins: p.wins,
      losses: p.losses,
      draws: p.draws,
    });
  }
  if (currentProfile) {
    combined.set(currentProfile.id, {
      id: currentProfile.id,
      username: currentProfile.username,
      displayName: currentProfile.displayName,
      isGuest: currentProfile.isGuest,
      avatarId: currentProfile.avatarId,
      elo: currentProfile.elo,
      wins: currentProfile.wins,
      losses: currentProfile.losses,
      draws: currentProfile.draws,
    });
  }

  return {
    entries: sortAndRankLeaderboard(Array.from(combined.values())),
    connectionMode: 'local',
  };
}

export function logoutAccount(): void {
  const token = getStoredAuthToken();
  const shouldRevokeRemote = Boolean(token && detectedMode === 'cloud');
  clearSession();

  if (shouldRevokeRemote && token) {
    void fetch(buildApiUrl('/api/auth'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'logout' }),
    }).catch(() => {
      // Non-fatal: local session is already cleared
    });
  }
}
