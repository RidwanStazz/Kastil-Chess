import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { computeBestMoveSync } from './aiEngine';
import { CAMPAIGN_STAGES } from './campaignConfig';
import {
  applyCampaignMatchResult,
  calculateStarsForVictory,
  createDefaultProgressState,
  getCampaignSummaryStats,
  normalizeProgressState,
} from './progressStore';

test('AI engine returns strictly legal moves verified by chess.js across varied positions', () => {
  const fens = [
    // Opening position
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    // En passant available for white
    'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2',
    // Castling position
    'r3k2r/pppqbppp/2np1n2/4p3/2B1P3/2NP1N2/PPPQ1PPP/R3K2R w KQkq - 4 8',
    // Promotion available
    '8/4P3/8/8/8/8/6k1/4K3 w - - 0 1',
    // Escape check
    'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
  ];

  for (const fen of fens) {
    const chess = new Chess(fen);
    if (chess.isGameOver()) continue;
    const res = computeBestMoveSync(fen, CAMPAIGN_STAGES[2].ai);
    assert.ok(res, `Expected a move for ${fen}`);
    const applied = chess.move({
      from: res.from,
      to: res.to,
      promotion: res.promotion,
    });
    assert.ok(applied, `AI returned illegal move ${res.from}${res.to} for ${fen}`);
  }
});

test('Stage 2+ AI captures an undefended Queen immediately', () => {
  // White knight on c3 can capture undefended Black queen on d5? Better: White queen on d1 can take undefended Black queen on d5
  const fen = '4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1';
  const res = computeBestMoveSync(fen, {
    ...CAMPAIGN_STAGES[1].ai,
    blunderRate: 0,
    topNRandom: 1,
    noiseCp: 0,
  });
  assert.ok(res);
  assert.equal(res.from, 'd1');
  assert.equal(res.to, 'd5');
});

test('Stage 3+ AI finds forced mate-in-1', () => {
  // White Queen on h5 + Bishop on c4 => Qxf7#
  const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
  const res = computeBestMoveSync(fen, CAMPAIGN_STAGES[2].ai);
  assert.ok(res);
  const chess = new Chess(fen);
  const moved = chess.move({ from: res.from, to: res.to, promotion: res.promotion });
  assert.ok(moved);
  assert.equal(chess.isCheckmate(), true);
});

test('Stage 1 Rookie Bot executes cleanly and respects valid moves', () => {
  const chess = new Chess();
  for (let i = 0; i < 6; i++) {
    const res = computeBestMoveSync(chess.fen(), CAMPAIGN_STAGES[0].ai);
    assert.ok(res);
    const mv = chess.move({ from: res.from, to: res.to, promotion: res.promotion });
    assert.ok(mv);
  }
});

test('Campaign progress store unlocks next stage on win and calculates stars', () => {
  const initial = createDefaultProgressState();
  assert.equal(initial.stages[1].unlocked, true);
  assert.equal(initial.stages[2].unlocked, false);

  assert.equal(calculateStarsForVictory(40, 8), 3);
  assert.equal(calculateStarsForVictory(80, 4), 2);
  assert.equal(calculateStarsForVictory(140, 1), 1);

  const afterWin = applyCampaignMatchResult(initial, {
    stageId: 1,
    result: 'win',
    totalPlies: 32,
    materialDiffForPlayer: 9,
  });

  assert.equal(afterWin.starsEarned, 3);
  assert.equal(afterWin.newlyUnlockedStageId, 2);
  assert.equal(afterWin.state.stages[1].cleared, true);
  assert.equal(afterWin.state.stages[1].stars, 3);
  assert.equal(afterWin.state.stages[1].wins, 1);
  assert.equal(afterWin.state.stages[2].unlocked, true);

  const summary = getCampaignSummaryStats(afterWin.state);
  assert.equal(summary.clearedCount, 1);
  assert.equal(summary.totalStars, 3);
  assert.equal(summary.totalWins, 1);
});

test('normalizeProgressState safely handles corrupted or partial storage', () => {
  const bad = normalizeProgressState(null);
  assert.equal(bad.stages[1].unlocked, true);
  assert.equal(bad.stages[5].unlocked, false);

  const partial = normalizeProgressState({
    stages: { 1: { unlocked: false, cleared: true, stars: 99, wins: 2 } },
  });
  assert.equal(partial.stages[1].unlocked, true); // stage 1 always unlocked
  assert.equal(partial.stages[1].stars, 3); // clamped
  assert.equal(partial.stages[2].unlocked, false);
});
