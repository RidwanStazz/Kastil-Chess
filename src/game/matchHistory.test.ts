import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReplayFrame,
  getEffectivePgn,
  MAX_MATCH_HISTORY,
  mergeMatchHistoryRecord,
  normalizeMatchHistoryRecord,
  type MatchHistoryRecord,
} from './matchHistory';

function makeRecord(id: string, movesSan = ['e4', 'e5']): MatchHistoryRecord {
  return {
    id,
    dateIso: '2026-12-23T10:00:00.000Z',
    mode: 'multiplayer',
    whiteName: 'Andi',
    blackName: 'Budi',
    playerColor: 'w',
    result: 'win',
    endReason: 'checkmate',
    pgn: '',
    movesSan,
    moveCount: Math.ceil(movesSan.length / 2),
    eloDelta: 14,
  };
}

test('mergeMatchHistoryRecord deduplicates by id and caps list at 30 newest entries', () => {
  const first = makeRecord('m-1');
  const dup = makeRecord('m-1');
  let list = mergeMatchHistoryRecord([], first);
  list = mergeMatchHistoryRecord(list, dup);
  assert.equal(list.length, 1);

  for (let i = 2; i <= 35; i++) {
    list = mergeMatchHistoryRecord(list, makeRecord(`m-${i}`));
  }
  assert.equal(list.length, MAX_MATCH_HISTORY);
  assert.equal(list[0].id, 'm-35');
  assert.equal(list[MAX_MATCH_HISTORY - 1].id, 'm-6');
});

test('buildReplayFrame reconstructs initial, intermediate, capture, and checkmate positions', () => {
  const foolsMate = ['f3', 'e5', 'g4', 'Qh4#'];

  const start = buildReplayFrame(foolsMate, 0, false);
  assert.equal(start.stepIndex, 0);
  assert.equal(start.totalSteps, 4);
  assert.equal(start.lastMove, null);
  assert.equal(start.inCheck, false);
  assert.equal(start.capturedSummary.byBlack.length, 0);

  const mid = buildReplayFrame(foolsMate, 2, false);
  assert.equal(mid.stepIndex, 2);
  assert.equal(mid.lastMove?.from, 'e7');
  assert.equal(mid.lastMove?.to, 'e5');
  assert.equal(mid.turn, 'w');

  const end = buildReplayFrame(foolsMate, 99, false);
  assert.equal(end.stepIndex, 4);
  assert.equal(end.inCheck, true);
  assert.equal(end.checkKingSquare, 'e1');
  assert.equal(end.lastMove?.san, 'Qh4#');
  assert.equal(end.lastMove?.from, 'd8');
  assert.equal(end.lastMove?.to, 'h4');
});

test('buildReplayFrame tracks captured pieces and material diff accurately', () => {
  const scandinavian = ['e4', 'd5', 'exd5', 'Qxd5'];
  const afterWhiteCap = buildReplayFrame(scandinavian, 3, false);
  assert.deepEqual(afterWhiteCap.capturedSummary.byWhite, ['p']);
  assert.equal(afterWhiteCap.capturedSummary.materialDiff, 1);

  const afterBlackCap = buildReplayFrame(scandinavian, 4, false);
  assert.deepEqual(afterBlackCap.capturedSummary.byBlack, ['p']);
  assert.equal(afterBlackCap.capturedSummary.materialDiff, 0);
});

test('normalizeMatchHistoryRecord handles malformed input safely and getEffectivePgn builds PGN', () => {
  assert.equal(normalizeMatchHistoryRecord(null), null);
  assert.equal(normalizeMatchHistoryRecord({}), null);

  const rec = normalizeMatchHistoryRecord({
    id: 'abc',
    mode: 'campaign',
    result: 'win',
    movesSan: ['e4', 'e5', 'Nf3'],
  });
  assert.ok(rec);
  assert.equal(rec.moveCount, 2);
  const pgn = getEffectivePgn(rec);
  assert.ok(pgn.includes('1. e4 e5 2. Nf3'));
});
