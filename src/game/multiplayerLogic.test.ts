import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInviteRoomUrl,
  buildSearchWithoutRoomParam,
  buildUnifiedChatTimeline,
  buildWhatsAppShareUrl,
  canSendChatMessage,
  canSendEmote,
  CHAT_COOLDOWN_MS,
  CHAT_MAX_LENGTH,
  CHAT_MAX_MESSAGES,
  CHAT_QUICK_REPLIES,
  computeRemainingClocks,
  createDefaultRoomMeta,
  decodeBase64DataUrlToArrayBuffer,
  extractInviteRoomCodeFromSearch,
  formatChatTime,
  formatClockMs,
  formatTimeControlLabel,
  formatUnreadBadgeCount,
  formatVoiceDuration,
  formatVoiceSecondsDecimal,
  generateRoomCode,
  getOpponentInfoInRoom,
  getPlayerColorInRoom,
  isMobileOrCapacitorEnvironment,
  isShareCancellationError,
  isValidEmoteContent,
  isValidRoomCode,
  mergeRoomChatMessages,
  mergeRoomVoiceNotes,
  normalizeAudioBlobMimeType,
  normalizeAudioDataUrlPrefix,
  normalizeRoomChatMessage,
  normalizeRoomCode,
  normalizeRoomMeta,
  normalizeRoomRecord,
  normalizeRoomVoiceNote,
  normalizeTimeControlSec,
  parseLastMoveJson,
  sanitizeAudioDataUrl,
  sanitizeChatText,
  selectSupportedAudioMimeType,
  VOICE_AUDIO_BITRATE,
  VOICE_MAX_DATA_URL_LENGTH,
  VOICE_MAX_NOTES,
  VOICE_PREVIEW_BLOCKED_MS,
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
  assert.equal(room.meta?.timeControlSec, 0);
});

test('timer normalization, clock formatting, and countdown deduction work accurately', () => {
  assert.equal(normalizeTimeControlSec(300), 300);
  assert.equal(normalizeTimeControlSec(0), 0);
  assert.equal(normalizeTimeControlSec(999), 300);
  assert.equal(formatTimeControlLabel(0), '∞');
  assert.equal(formatTimeControlLabel(60), '1m');
  assert.equal(formatTimeControlLabel(300), '5m');
  assert.equal(formatClockMs(0), '00:00');
  assert.equal(formatClockMs(100), '00:01');
  assert.equal(formatClockMs(14_200), '00:15');
  assert.equal(formatClockMs(300_000), '05:00');

  const meta = createDefaultRoomMeta(60, 10_000);
  assert.equal(meta.whiteTimeMs, 60_000);
  assert.equal(meta.blackTimeMs, 60_000);

  const mid = computeRemainingClocks(meta, 'w', true, 25_000);
  assert.deepEqual(mid, { whiteMs: 45_000, blackMs: 60_000, timedOutColor: null });

  const timedOut = computeRemainingClocks(meta, 'w', true, 75_000);
  assert.deepEqual(timedOut, { whiteMs: 0, blackMs: 60_000, timedOutColor: 'w' });

  const untimed = computeRemainingClocks(createDefaultRoomMeta(0, null), 'w', true, 999_999);
  assert.equal(untimed, null);
});

test('room meta normalizes draw/rematch fields and validates emotes and cooldown', () => {
  const meta = normalizeRoomMeta({
    timeControlSec: 180,
    whiteTimeMs: 120_000,
    blackTimeMs: 110_000,
    turnStartedAt: 50_000,
    drawOfferBy: 'u1',
    rematchRequestedBy: 'u2',
    rematchRoomCode: 'abc123',
    lastEmote: { id: 'e1', senderId: 'u1', content: '🔥', ts: 50_100 },
  });
  assert.equal(meta.timeControlSec, 180);
  assert.equal(meta.drawOfferBy, 'u1');
  assert.equal(meta.rematchRequestedBy, 'u2');
  assert.equal(meta.rematchRoomCode, 'ABC123');
  assert.deepEqual(meta.lastEmote, { id: 'e1', senderId: 'u1', content: '🔥', ts: 50_100 });

  const badEmoteMeta = normalizeRoomMeta({
    timeControlSec: 300,
    lastEmote: { id: 'e2', senderId: 'u1', content: '<script>', ts: 50_100 },
  });
  assert.equal(badEmoteMeta.lastEmote, null);

  assert.equal(isValidEmoteContent('😂'), true);
  assert.equal(isValidEmoteContent('Waduh!'), true);
  assert.equal(isValidEmoteContent('Oops!'), true);
  assert.equal(isValidEmoteContent('hack'), false);

  assert.equal(canSendEmote(null, 1000), true);
  assert.equal(canSendEmote(1000, 2999), false);
  assert.equal(canSendEmote(1000, 3500), true);
});

test('server URL validator rejects unsafe schemes and normalizes trailing slashes', () => {
  assert.equal(validateServerUrl(''), null);
  assert.equal(validateServerUrl('https://kastil.pages.dev/'), null);
  assert.ok(validateServerUrl('javascript:alert(1)') !== null);
  assert.equal(normalizeServerUrl('https://kastil.pages.dev///'), 'https://kastil.pages.dev');
  assert.equal(normalizeServerUrl('javascript:alert(1)'), '');
});

test('chat sanitization, cooldown, normalization, deduplication, and formatting work cleanly', () => {
  assert.equal(sanitizeChatText('   '), null);
  assert.equal(sanitizeChatText('\u0000\u0007  \n\t'), null);
  assert.equal(sanitizeChatText('  Mantap\u0000 bang! 😂  '), 'Mantap bang! 😂');

  const overlong = 'a'.repeat(CHAT_MAX_LENGTH + 45);
  assert.equal(sanitizeChatText(overlong)?.length, CHAT_MAX_LENGTH);

  assert.equal(canSendChatMessage(null, 5000), true);
  assert.equal(canSendChatMessage(5000, 5000 + CHAT_COOLDOWN_MS - 1), false);
  assert.equal(canSendChatMessage(5000, 5000 + CHAT_COOLDOWN_MS), true);

  assert.equal(formatUnreadBadgeCount(0), null);
  assert.equal(formatUnreadBadgeCount(-3), null);
  assert.equal(formatUnreadBadgeCount(1), '1');
  assert.equal(formatUnreadBadgeCount(9), '9');
  assert.equal(formatUnreadBadgeCount(10), '9+');
  assert.equal(formatUnreadBadgeCount(42), '9+');

  assert.match(formatChatTime(1700000000000), /^\d{2}:\d{2}$/);

  assert.equal(CHAT_QUICK_REPLIES.id.length, 5);
  assert.equal(CHAT_QUICK_REPLIES.en.length, 5);

  const normalized = normalizeRoomChatMessage({
    id: 'msg_1',
    room_code: 'kst842',
    sender_id: 'u1',
    sender_name: 'Ridwan',
    text: 'GGWP!',
    created_at: 2000,
  });
  assert.deepEqual(normalized, {
    id: 'msg_1',
    roomCode: 'KST842',
    senderId: 'u1',
    senderName: 'Ridwan',
    text: 'GGWP!',
    createdAt: 2000,
  });
  assert.equal(normalizeRoomChatMessage({ id: 'msg_2', room_code: 'bad', sender_id: 'u1', text: 'hi' }), null);
  assert.equal(normalizeRoomChatMessage({ id: 'msg_3', room_code: 'KST842', sender_id: 'u1', text: '   ' }), null);

  // Deduplicates matching IDs while keeping chronological order and 50-message cap
  const merged = mergeRoomChatMessages(
    [
      { id: 'm1', roomCode: 'KST842', senderId: 'u1', senderName: 'A', text: 'first', createdAt: 1000 },
      { id: 'm2', roomCode: 'KST842', senderId: 'u2', senderName: 'B', text: 'second', createdAt: 2000 },
    ],
    [
      { id: 'm2', roomCode: 'KST842', senderId: 'u2', senderName: 'B', text: 'second-sync', createdAt: 2005 },
      { id: 'm0', roomCode: 'KST842', senderId: 'u1', senderName: 'A', text: 'earlier', createdAt: 500 },
    ]
  );
  assert.equal(merged.length, 3);
  assert.deepEqual(
    merged.map((m) => m.id),
    ['m0', 'm1', 'm2']
  );
  assert.equal(merged[2].text, 'second-sync');

  const bulk = Array.from({ length: CHAT_MAX_MESSAGES + 10 }, (_, idx) => ({
    id: `bulk_${idx}`,
    roomCode: 'KST842',
    senderId: 'u1',
    senderName: 'A',
    text: `msg ${idx}`,
    createdAt: 1000 + idx,
  }));
  const capped = mergeRoomChatMessages([], bulk);
  assert.equal(capped.length, CHAT_MAX_MESSAGES);
  assert.equal(capped[0].id, 'bulk_10');
  assert.equal(capped[capped.length - 1].id, `bulk_${CHAT_MAX_MESSAGES + 9}`);
});

test('voice note MIME selection, audio data URL sanitization, 15-note cap, and unified timeline work cleanly', () => {
  // MIME selection respects iOS Safari priority: mp4a.40.2 -> audio/mp4 -> audio/webm;codecs=opus -> audio/webm -> ''
  assert.equal(VOICE_AUDIO_BITRATE, 24_000);
  assert.equal(VOICE_MAX_DATA_URL_LENGTH, 800_000);
  assert.equal(VOICE_PREVIEW_BLOCKED_MS, 8000);
  assert.equal(
    selectSupportedAudioMimeType((m) => m === 'audio/mp4;codecs=mp4a.40.2' || m === 'audio/mp4'),
    'audio/mp4;codecs=mp4a.40.2'
  );
  assert.equal(selectSupportedAudioMimeType((m) => m === 'audio/mp4' || m === 'audio/webm'), 'audio/mp4');
  assert.equal(
    selectSupportedAudioMimeType((m) => m === 'audio/webm;codecs=opus' || m === 'audio/webm'),
    'audio/webm;codecs=opus'
  );
  assert.equal(selectSupportedAudioMimeType((m) => m === 'audio/webm'), 'audio/webm');
  assert.equal(selectSupportedAudioMimeType(() => false), '');
  assert.equal(selectSupportedAudioMimeType(undefined), '');

  // iOS Safari blob MIME normalization
  assert.equal(normalizeAudioBlobMimeType(''), 'audio/mp4');
  assert.equal(normalizeAudioBlobMimeType('video/mp4'), 'audio/mp4');
  assert.equal(normalizeAudioBlobMimeType('video/mp4;codecs=mp4a.40.2'), 'audio/mp4');
  assert.equal(normalizeAudioBlobMimeType('audio/mp4;codecs=mp4a.40.2'), 'audio/mp4');
  assert.equal(normalizeAudioBlobMimeType('audio/webm;codecs=opus'), 'audio/webm;codecs=opus');

  // Data URL prefix normalization (video/mp4 & application/octet-stream -> audio/mp4)
  assert.equal(
    normalizeAudioDataUrlPrefix('data:video/mp4;base64,AAAAIGZ0eXBpc29t'),
    'data:audio/mp4;base64,AAAAIGZ0eXBpc29t'
  );
  assert.equal(
    normalizeAudioDataUrlPrefix('data:application/octet-stream;base64,AAAAIGZ0eXBpc29t'),
    'data:audio/mp4;base64,AAAAIGZ0eXBpc29t'
  );

  const validWebm = 'data:audio/webm;codecs=opus;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AQACABAAZGF0YQAAAAA=';
  const validMp4 = 'data:audio/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDE=';
  const safariVideoMp4 = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDE=';
  const safariOctet = 'data:application/octet-stream;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDE=';
  assert.equal(sanitizeAudioDataUrl(validWebm), validWebm);
  assert.equal(sanitizeAudioDataUrl(validMp4), validMp4);
  assert.equal(sanitizeAudioDataUrl(safariVideoMp4), validMp4);
  assert.equal(sanitizeAudioDataUrl(safariOctet), validMp4);
  assert.equal(sanitizeAudioDataUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), null);
  assert.equal(sanitizeAudioDataUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeAudioDataUrl('data:audio/webm;base64,not valid base64!'), null);
  assert.equal(sanitizeAudioDataUrl('data:audio/webm;base64,' + 'A'.repeat(805_000), VOICE_MAX_DATA_URL_LENGTH), null);

  // Base64 Data URL -> ArrayBuffer helper for Web Audio API fallback
  const decoded = decodeBase64DataUrlToArrayBuffer('data:audio/wav;base64,UklGRg==');
  assert.ok(decoded instanceof ArrayBuffer);
  assert.equal(decoded.byteLength, 4);
  assert.equal(decodeBase64DataUrlToArrayBuffer('invalid-url'), null);

  assert.equal(formatVoiceDuration(0), '0:00');
  assert.equal(formatVoiceDuration(450), '0:01');
  assert.equal(formatVoiceDuration(4200), '0:04');
  assert.equal(formatVoiceDuration(10000), '0:10');
  assert.equal(formatVoiceSecondsDecimal(0), '0.0');
  assert.equal(formatVoiceSecondsDecimal(3450), '3.5');
  assert.equal(formatVoiceSecondsDecimal(12500), '10.0');

  const normVoice = normalizeRoomVoiceNote({
    id: 'voice_1',
    room_code: 'kst842',
    sender_id: 'u2',
    sender_name: 'Sinta',
    audio_data: validMp4,
    duration_ms: 3600,
    created_at: 3000,
  });
  assert.deepEqual(normVoice, {
    id: 'voice_1',
    roomCode: 'KST842',
    senderId: 'u2',
    senderName: 'Sinta',
    audioData: validMp4,
    durationMs: 3600,
    createdAt: 3000,
  });
  // Reject too-short (< 400ms) or malicious URI
  assert.equal(
    normalizeRoomVoiceNote({
      id: 'v_short',
      room_code: 'KST842',
      sender_id: 'u2',
      audio_data: validMp4,
      duration_ms: 250,
      created_at: 3000,
    }),
    null
  );
  assert.equal(
    normalizeRoomVoiceNote({
      id: 'v_bad',
      room_code: 'KST842',
      sender_id: 'u2',
      audio_data: 'data:text/plain;base64,SGVsbG8=',
      duration_ms: 1000,
      created_at: 3000,
    }),
    null
  );

  // Merge deduplicates and caps at 15 voice notes
  const bulkVoice = Array.from({ length: VOICE_MAX_NOTES + 5 }, (_, idx) => ({
    id: `v_${idx}`,
    roomCode: 'KST842',
    senderId: 'u1',
    senderName: 'A',
    audioData: validMp4,
    durationMs: 1500,
    createdAt: 5000 + idx * 100,
  }));
  const mergedVoice = mergeRoomVoiceNotes([], bulkVoice);
  assert.equal(mergedVoice.length, VOICE_MAX_NOTES);
  assert.equal(mergedVoice[0].id, 'v_5');
  assert.equal(mergedVoice[mergedVoice.length - 1].id, `v_${VOICE_MAX_NOTES + 4}`);

  // Chronological timeline interleaves text + voice accurately
  const timeline = buildUnifiedChatTimeline(
    [
      { id: 't1', roomCode: 'KST842', senderId: 'u1', senderName: 'A', text: 'Halo', createdAt: 1000 },
      { id: 't2', roomCode: 'KST842', senderId: 'u2', senderName: 'B', text: 'Siap', createdAt: 3000 },
    ],
    [
      { id: 'v1', roomCode: 'KST842', senderId: 'u2', senderName: 'B', audioData: validMp4, durationMs: 2000, createdAt: 2000 },
    ]
  );
  assert.deepEqual(
    timeline.map((item) => `${item.kind}:${item.id}`),
    ['text:t1', 'voice:v1', 'text:t2']
  );
});
