/**
 * Web Crypto API password hashing & token utilities for Cloudflare Workers runtime.
 * Zero external Node.js dependencies (no bcrypt/crypto node module).
 */

const HASH_ITERATIONS = 50_000;
const SALT_BYTES = 16;
const DERIVED_BITS = 256;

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

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Generates a salted SHA-256 derived password hash (PBKDF2-HMAC-SHA256)
 * stored as `<iterations>$<saltHex>$<hashHex>`.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);

  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations: HASH_ITERATIONS,
    },
    keyMaterial,
    DERIVED_BITS
  );

  return `${HASH_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derived))}`;
}

/**
 * Verifies a plaintext password against a stored `<iterations>$<saltHex>$<hashHex>` hash.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;

  const iterations = Number(parts[0]);
  const saltHex = parts[1];
  const expectedHex = parts[2];

  if (!Number.isFinite(iterations) || iterations < 1 || iterations > 200_000) return false;
  if (!/^[0-9a-f]+$/i.test(saltHex) || !/^[0-9a-f]+$/i.test(expectedHex)) return false;

  const salt = hexToBytes(saltHex);
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: salt as BufferSource,
      iterations,
    },
    keyMaterial,
    DERIVED_BITS
  );

  return timingSafeEqualHex(bytesToHex(new Uint8Array(derived)), expectedHex.toLowerCase());
}

/**
 * Generates an unguessable Bearer session token using crypto.randomUUID + CSPRNG bytes.
 */
export function generateAuthToken(): string {
  const extra = new Uint8Array(16);
  crypto.getRandomValues(extra);
  return `${crypto.randomUUID()}.${bytesToHex(extra)}`;
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization') || request.headers.get('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length >= 16 && token.length <= 256 ? token : null;
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function toPublicUser(row: {
  id: string;
  username: string;
  display_name: string;
  is_guest: number;
  avatar_id: string;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
  created_at: string;
  updated_at: string;
}) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    isGuest: row.is_guest === 1,
    avatarId: row.avatar_id,
    elo: row.elo,
    wins: row.wins,
    losses: row.losses,
    draws: row.draws,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
