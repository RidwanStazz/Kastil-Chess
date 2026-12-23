import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEloUpdate,
  calculateEloDelta,
  calculateWinRate,
  getHighestUnlockedStage,
  mergeCampaignProgress,
  normalizePlayerProfile,
  sortAndRankLeaderboard,
  validateDisplayName,
  validatePassword,
  validateUsername,
} from './accountLogic';
import { createDefaultProgressState, applyCampaignMatchResult } from './progressStore';

test('Elo calculation rewards wins and penalizes losses symmetrically', () => {
  const winEqual = calculateEloDelta(800, 800, 'win');
  const lossEqual = calculateEloDelta(800, 800, 'loss');
  const drawEqual = calculateEloDelta(800, 800, 'draw');

  assert.equal(winEqual, 14);
  assert.equal(lossEqual, -14);
  assert.equal(drawEqual, 0);

  const upsetWin = calculateEloDelta(800, 1300, 'win');
  assert.ok(upsetWin > winEqual);

  const minLoss = applyEloUpdate(105, 800, 'loss');
  assert.equal(minLoss.newElo, 101);
  assert.equal(minLoss.eloDelta, -4);

  const clampedFloor = applyEloUpdate(102, 800, 'loss');
  assert.equal(clampedFloor.newElo, 100);
});

test('calculateWinRate handles zero games safely and rounds correctly', () => {
  assert.equal(calculateWinRate(0, 0, 0), 0);
  assert.equal(calculateWinRate(3, 1, 0), 75);
  assert.equal(calculateWinRate(1, 0, 2), 33);
});

test('mergeCampaignProgress keeps the highest unlock, stars, wins, and best plies', () => {
  const local = applyCampaignMatchResult(createDefaultProgressState(), {
    stageId: 1,
    result: 'win',
    totalPlies: 24,
    materialDiffForPlayer: 8,
  }).state;

  const remoteBase = applyCampaignMatchResult(createDefaultProgressState(), {
    stageId: 1,
    result: 'win',
    totalPlies: 90,
    materialDiffForPlayer: 1,
  }).state;

  const remote = applyCampaignMatchResult(remoteBase, {
    stageId: 2,
    result: 'win',
    totalPlies: 40,
    materialDiffForPlayer: 5,
  }).state;

  const merged = mergeCampaignProgress(local, remote);
  assert.equal(merged.stages[1].stars, 3);
  assert.equal(merged.stages[1].bestPlies, 24);
  assert.equal(merged.stages[2].unlocked, true);
  assert.equal(merged.stages[2].cleared, true);
  assert.equal(merged.stages[2].stars, 3);
  assert.equal(merged.stages[3].unlocked, true);
  assert.equal(getHighestUnlockedStage(merged), 3);
});

test('validators enforce clean rules for username, displayName, and password', () => {
  assert.ok(validateUsername('ab') !== null);
  assert.ok(validateUsername('bad name!') !== null);
  assert.equal(validateUsername('ridwan_chess'), null);

  assert.ok(validateDisplayName('A') !== null);
  assert.equal(validateDisplayName('Raja Kastil'), null);

  assert.ok(validatePassword('12345') !== null);
  assert.equal(validatePassword('secret123'), null);
});

test('normalizePlayerProfile accepts snake_case D1 columns safely', () => {
  const profile = normalizePlayerProfile({
    id: 'u1',
    username: 'arya_gm',
    display_name: 'Arya GM',
    is_guest: 0,
    avatar_id: 'shadow-king',
    elo: 1120,
    wins: 8,
    draws: 2,
    losses: 3,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-02T00:00:00.000Z',
  });

  assert.ok(profile);
  assert.equal(profile.displayName, 'Arya GM');
  assert.equal(profile.isGuest, false);
  assert.equal(profile.avatarId, 'shadow-king');
  assert.equal(profile.elo, 1120);
  assert.equal(normalizePlayerProfile({}), null);
});

test('sortAndRankLeaderboard orders by ELO DESC then wins DESC and limits to 20', () => {
  const ranked = sortAndRankLeaderboard([
    { id: '1', username: 'a', displayName: 'Alpha', isGuest: false, avatarId: 'iron-pawn', elo: 900, wins: 2, losses: 1, draws: 0 },
    { id: '2', username: 'b', displayName: 'Beta', isGuest: false, avatarId: 'royal-queen', elo: 1200, wins: 5, losses: 0, draws: 0 },
    { id: '3', username: 'c', displayName: 'Gamma', isGuest: false, avatarId: 'golden-knight', elo: 900, wins: 7, losses: 2, draws: 1 },
  ]);

  assert.deepEqual(
    ranked.map((r) => [r.rank, r.id]),
    [
      [1, '2'],
      [2, '3'],
      [3, '1'],
    ]
  );
});
