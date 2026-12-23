import assert from 'node:assert/strict';
import test from 'node:test';
import { getRankTier, RANK_TIERS } from './rankTier';

test('RANK_TIERS defines all 6 chess tiers in ascending order', () => {
  assert.deepEqual(
    RANK_TIERS.map((t) => t.id),
    ['pawn', 'knight', 'bishop', 'rook', 'queen', 'grandmaster']
  );
});

test('getRankTier maps every exact ELO boundary accurately', () => {
  assert.equal(getRankTier(0).id, 'pawn');
  assert.equal(getRankTier(800).id, 'pawn');
  assert.equal(getRankTier(838).eloToNext, 62);
  assert.equal(getRankTier(838).nextTier?.label, 'Knight');

  assert.equal(getRankTier(899).id, 'pawn');
  assert.equal(getRankTier(899).eloToNext, 1);

  assert.equal(getRankTier(900).id, 'knight');
  assert.equal(getRankTier(1099).id, 'knight');
  assert.equal(getRankTier(1099).eloToNext, 1);

  assert.equal(getRankTier(1100).id, 'bishop');
  assert.equal(getRankTier(1299).id, 'bishop');

  assert.equal(getRankTier(1300).id, 'rook');
  assert.equal(getRankTier(1499).id, 'rook');

  assert.equal(getRankTier(1500).id, 'queen');
  assert.equal(getRankTier(1699).id, 'queen');

  const gm = getRankTier(1700);
  assert.equal(gm.id, 'grandmaster');
  assert.equal(gm.isMaxTier, true);
  assert.equal(gm.nextTier, null);
  assert.equal(gm.eloToNext, 0);
  assert.equal(gm.progressPct, 100);

  assert.equal(getRankTier(2450).id, 'grandmaster');
});

test('getRankTier clamps progress percentage between 0 and 100 and handles invalid inputs', () => {
  const pawn = getRankTier(750);
  assert.ok(pawn.progressPct >= 0 && pawn.progressPct <= 100);

  const knightMid = getRankTier(1000);
  assert.equal(knightMid.progressPct, 50);
  assert.equal(knightMid.eloToNext, 100);

  const fallback = getRankTier(Number.NaN);
  assert.equal(fallback.id, 'pawn');
  assert.equal(fallback.elo, 800);
});
