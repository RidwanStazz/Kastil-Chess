import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInviteRoomUrl,
  buildSearchWithoutRoomParam,
  buildWhatsAppShareUrl,
  extractInviteRoomCodeFromSearch,
  generateRoomCode,
  getOpponentInfoInRoom,
  getPlayerColorInRoom,
  isMobileOrCapacitorEnvironment,
  isShareCancellationError,
  isValidRoomCode,
  normalizeRoomCode,
  normalizeRoomRecord,
  parseLastMoveJson,
} from './multiplayerLogic';
import { normalizeServerUrl, validateServerUrl } from '../config/api';

test('room code generation and normalization work cleanly', () => {
  const code = generateRoomCode();
  assert.equal(code.length, 6);
  assert.equal(isValidRoomCode(code), true);
  assert.equal(normalizeRoomCode(' kst-842! '), 'KST842');
  assert.equal(isValidRoomCode('KST84'), false);
});

test('invite deep-link URL builder and ?room= parser work safely', () => {
  assert.equal(
    buildInviteRoomUrl('https://kastil.pages.dev/', 'kst842'),
    'https://kastil.pages.dev/?room=KST842'
  );
  assert.equal(extractInviteRoomCodeFromSearch('?room=ab12cd'), 'AB12CD');
  assert.equal(extractInviteRoomCodeFromSearch('?foo=1&room=kst-842'), 'KST842');
  assert.equal(extractInviteRoomCodeFromSearch('?room=123'), null);
  assert.equal(extractInviteRoomCodeFromSearch('?foo=bar'), null);
  assert.equal(buildSearchWithoutRoomParam('?room=KST842'), '');
  assert.equal(buildSearchWithoutRoomParam('?foo=1&room=KST842&bar=2'), '?foo=1&bar=2');
});

test('WhatsApp share URL, mobile/Capacitor detection, and cancel detection work cleanly', () => {
  const waUrl = buildWhatsAppShareUrl('Ayo mabar!', 'https://kastil.pages.dev/?room=KST842');
  assert.equal(
    waUrl,
    `https://wa.me/?text=${encodeURIComponent('Ayo mabar! https://kastil.pages.dev/?room=KST842')}`
  );
  assert.equal(
    isMobileOrCapacitorEnvironment('Mozilla/5.0 (Linux; Android 14)', false),
    true
  );
  assert.equal(
    isMobileOrCapacitorEnvironment('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', false),
    true
  );
  assert.equal(
    isMobileOrCapacitorEnvironment('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', false),
    false
  );
  assert.equal(
    isMobileOrCapacitorEnvironment('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', true),
    true
  );
  assert.equal(isShareCancellationError({ name: 'AbortError' }), true);
  assert.equal(isShareCancellationError(new Error('Share canceled')), true);
  assert.equal(isShareCancellationError(new Error('Network failed')), false);
});

test('parseLastMoveJson validates coordinates and promotion pieces safely', () => {
  const parsed = parseLastMoveJson(
    JSON.stringify({ from: 'e7', to: 'e8', promotion: 'q', captured: 'r', san: 'exd8=Q+' })
  );
  assert.deepEqual(parsed, {
    from: 'e7',
    to: 'e8',
    promotion: 'q',
    captured: 'r',
    san: 'exd8=Q+',
  });
  assert.equal(parseLastMoveJson('{bad json'), null);
  assert.equal(parseLastMoveJson({ from: 'z9', to: 'a1' }), null);
});

test('normalizeRoomRecord maps snake_case D1 columns and computes colors/opponents', () => {
  const room = normalizeRoomRecord({
    room_code: 'kst842',
    host_id: 'u1',
    host_name: 'Ridwan',
    host_avatar: 'golden-knight',
    host_elo: 920,
    guest_id: 'u2',
    guest_name: 'Kirana',
    guest_avatar: 'royal-queen',
    guest_elo: 880,
    host_color: 'b',
    fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    pgn: '1. e4',
    last_move_json: JSON.stringify({ from: 'e2', to: 'e4', san: 'e4' }),
    turn: 'b',
    status: 'playing',
    winner: null,
    end_reason: null,
    move_count: 1,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:01:00.000Z',
  });

  assert.ok(room);
  assert.equal(room.roomCode, 'KST842');
  assert.equal(getPlayerColorInRoom(room, 'u1'), 'b');
  assert.equal(getPlayerColorInRoom(room, 'u2'), 'w');
  assert.equal(getPlayerColorInRoom(room, 'u3'), null);
  assert.equal(getOpponentInfoInRoom(room, 'u1')?.name, 'Kirana');
  assert.equal(getOpponentInfoInRoom(room, 'u2')?.name, 'Ridwan');
  assert.equal(room.lastMove?.from, 'e2');
});

test('server URL validator rejects unsafe schemes and normalizes trailing slashes', () => {
  assert.equal(validateServerUrl(''), null);
  assert.equal(validateServerUrl('https://kastil.pages.dev/'), null);
  assert.ok(validateServerUrl('javascript:alert(1)') !== null);
  assert.equal(normalizeServerUrl('https://kastil.pages.dev///'), 'https://kastil.pages.dev');
  assert.equal(normalizeServerUrl('javascript:alert(1)'), '');
});
