import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  buildBoardCells,
  buildMovePairs,
  classifyCaptureTier,
  computeCapturedSummary,
  evaluateMatchOutcome,
  findKingSquare,
  getCapturedSquare,
  getCastlingRookMove,
  getLegalTargets,
  gridToSquare,
  requiresPromotion,
  squareToGrid,
} from './chessRules';

test('squareToGrid and gridToSquare invert cleanly with and without flip', () => {
  for (const flipped of [false, true]) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = gridToSquare(r, c, flipped);
        const back = squareToGrid(sq, flipped);
        assert.deepEqual(back, { row: r, col: c });
      }
    }
  }
  assert.deepEqual(squareToGrid('a8', false), { row: 0, col: 0 });
  assert.deepEqual(squareToGrid('h1', false), { row: 7, col: 7 });
  assert.deepEqual(squareToGrid('a8', true), { row: 7, col: 7 });
  assert.deepEqual(squareToGrid('h1', true), { row: 0, col: 0 });
});

test('buildBoardCells returns 64 squares with correct orientation', () => {
  const chess = new Chess();
  const normal = buildBoardCells(chess, false);
  assert.equal(normal.length, 64);
  assert.equal(normal[0].square, 'a8');
  assert.equal(normal[0].piece?.type, 'r');
  assert.equal(normal[0].piece?.color, 'b');
  assert.equal(normal[63].square, 'h1');
  assert.equal(normal[63].piece?.color, 'w');

  const flipped = buildBoardCells(chess, true);
  assert.equal(flipped[0].square, 'h1');
  assert.equal(flipped[63].square, 'a8');
});

test('legal moves, castling, en passant, and promotion detection work properly', () => {
  const chess = new Chess();
  const targets = getLegalTargets(chess, 'e2');
  assert.deepEqual(
    targets.map((t) => t.to).sort(),
    ['e3', 'e4']
  );

  // En passant setup
  const ep = new Chess('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2');
  const epTargets = getLegalTargets(ep, 'e5');
  const d6 = epTargets.find((t) => t.to === 'd6');
  assert.ok(d6);
  assert.equal(d6.isCapture, true);
  assert.equal(d6.isEnPassant, true);
  const moved = ep.move({ from: 'e5', to: 'd6' });
  assert.equal(getCapturedSquare(moved), 'd5');

  // Castling setup
  const castle = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const kingTargets = getLegalTargets(castle, 'e1');
  const g1 = kingTargets.find((t) => t.to === 'g1');
  assert.ok(g1?.isCastle);
  const cm = castle.move({ from: 'e1', to: 'g1' });
  assert.deepEqual(getCastlingRookMove(cm), { from: 'h1', to: 'f1', color: 'w' });

  // Promotion detection
  const promo = new Chess('8/4P3/8/8/8/8/6k1/4K3 w - - 0 1');
  assert.equal(requiresPromotion(promo, 'e7', 'e8'), true);
  assert.equal(requiresPromotion(promo, 'e7', 'd8'), false);
  const pTargets = getLegalTargets(promo, 'e7');
  assert.equal(pTargets.length, 1);
  assert.equal(pTargets[0].isPromotion, true);
});

test('capture impact tiers scale by piece value', () => {
  assert.equal(classifyCaptureTier('p'), 'light');
  assert.equal(classifyCaptureTier('n'), 'medium');
  assert.equal(classifyCaptureTier('b'), 'medium');
  assert.equal(classifyCaptureTier('r'), 'heavy');
  assert.equal(classifyCaptureTier('q'), 'critical');
});

test('captured summary and material difference track captures and promotions', () => {
  const chess = new Chess();
  chess.move('e4');
  chess.move('d5');
  chess.move('exd5');
  const summary = computeCapturedSummary(chess);
  assert.deepEqual(summary.byWhite, ['p']);
  assert.deepEqual(summary.byBlack, []);
  assert.equal(summary.materialDiff, 1);

  chess.undo();
  const afterUndo = computeCapturedSummary(chess);
  assert.deepEqual(afterUndo.byWhite, []);
  assert.equal(afterUndo.materialDiff, 0);

  // FEN-only fallback (no history) sorts Queen -> Rook -> Bishop -> Knight -> Pawn
  const fenOnly = new Chess('4k3/8/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1');
  const fenSummary = computeCapturedSummary(fenOnly);
  assert.deepEqual(fenSummary.byWhite, [
    'q',
    'r',
    'r',
    'b',
    'b',
    'n',
    'n',
    'p',
    'p',
    'p',
    'p',
    'p',
    'p',
    'p',
    'p',
  ]);
  assert.equal(fenSummary.materialDiff, 39);

  // Promotion without capture still awards live material diff (+8)
  const promoFen = new Chess('3Qk3/8/8/8/8/8/8/4K3 w - - 0 1');
  const promoSummary = computeCapturedSummary(promoFen);
  assert.equal(promoSummary.materialDiff, 9);
});

test('Fools Mate evaluates to checkmate for Black and finds White king square', () => {
  const chess = new Chess();
  chess.move('f3');
  chess.move('e5');
  chess.move('g4');
  chess.move('Qh4#');

  assert.equal(chess.inCheck(), true);
  assert.equal(findKingSquare(chess, 'w'), 'e1');
  assert.deepEqual(evaluateMatchOutcome(chess), {
    outcome: 'checkmate',
    winner: 'b',
  });
});

test('stalemate evaluates properly', () => {
  const chess = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.deepEqual(evaluateMatchOutcome(chess), {
    outcome: 'stalemate',
    winner: null,
  });
});

test('buildMovePairs groups algebraic history into numbered turns', () => {
  const pairs = buildMovePairs(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
  assert.deepEqual(pairs, [
    { moveNumber: 1, white: 'e4', black: 'e5' },
    { moveNumber: 2, white: 'Nf3', black: 'Nc6' },
    { moveNumber: 3, white: 'Bb5', black: undefined },
  ]);
});
