import assert from 'node:assert/strict';
import test from 'node:test';
import { Chess } from 'chess.js';
import { CURATED_PUZZLES } from '../data/puzzles';
import {
  createDefaultPuzzleProgress,
  evaluatePuzzleMove,
  markPuzzleSolved,
  normalizePuzzleProgress,
  parseUciMove,
  resetPuzzleStreak,
} from './puzzleLogic';

test('all 10 curated puzzles have valid FENs and 100% legal checkmate solutions', () => {
  assert.equal(CURATED_PUZZLES.length, 10);

  for (const puzzle of CURATED_PUZZLES) {
    const chess = new Chess(puzzle.fen);
    assert.equal(chess.turn(), puzzle.sideToMove, `${puzzle.id} turn mismatch`);

    for (let i = 0; i < puzzle.solution.length; i++) {
      const parsed = parseUciMove(puzzle.solution[i]);
      assert.ok(parsed, `${puzzle.id} invalid UCI ${puzzle.solution[i]}`);

      if (i % 2 === 0) {
        const res = evaluatePuzzleMove(
          chess.fen(),
          puzzle,
          i,
          parsed.from,
          parsed.to,
          parsed.promotion
        );
        assert.equal(res.legal, true, `${puzzle.id} step ${i} should be legal`);
        assert.equal(res.correct, true, `${puzzle.id} step ${i} should be correct`);
        chess.move({ from: parsed.from, to: parsed.to, promotion: parsed.promotion });

        if (i === puzzle.solution.length - 1) {
          assert.equal(res.solved, true, `${puzzle.id} should be solved on last step`);
          assert.equal(res.isCheckmate, true, `${puzzle.id} should end in checkmate`);
        } else {
          assert.equal(res.solved, false, `${puzzle.id} should wait for reply`);
          assert.equal(res.replyUci, puzzle.solution[i + 1]);
        }
      } else {
        const reply = chess.move({
          from: parsed.from,
          to: parsed.to,
          promotion: parsed.promotion,
        });
        assert.ok(reply, `${puzzle.id} opponent reply ${puzzle.solution[i]} should be legal`);
      }
    }

    assert.equal(chess.isCheckmate(), true, `${puzzle.id} final board must be checkmate`);
  }
});

test('evaluatePuzzleMove rejects wrong moves without corrupting state', () => {
  const p1 = CURATED_PUZZLES[0]; // d1d8
  const wrong = evaluatePuzzleMove(p1.fen, p1, 0, 'd1', 'd2');
  assert.equal(wrong.legal, true);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.solved, false);
  assert.equal(wrong.replyUci, null);
});

test('puzzle progress tracks solvedIds, increments streak, and resets streak on error', () => {
  let state = createDefaultPuzzleProgress();
  state = markPuzzleSolved(state, 'p1');
  assert.deepEqual(state.solvedIds, ['p1']);
  assert.equal(state.streak, 1);
  assert.equal(state.bestStreak, 1);

  state = markPuzzleSolved(state, 'p2');
  assert.equal(state.streak, 2);
  assert.equal(state.bestStreak, 2);

  state = resetPuzzleStreak(state);
  assert.equal(state.streak, 0);
  assert.equal(state.bestStreak, 2);
  assert.deepEqual(state.solvedIds, ['p1', 'p2']);

  const safe = normalizePuzzleProgress({ solvedIds: ['p1', 'p1', 42], streak: -5 });
  assert.deepEqual(safe.solvedIds, ['p1']);
  assert.equal(safe.streak, 0);
});
