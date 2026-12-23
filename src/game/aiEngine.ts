import type { AiDifficultyConfig, PromotionPiece } from '../types/chess';

export interface AiMoveResult {
  from: string;
  to: string;
  promotion?: PromotionPiece;
  score: number;
  depthReached: number;
  nodes: number;
}

/**
 * Self-contained pure chess Minimax + Alpha-Beta + Quiescence Search + PST AI core.
 * Built with zero external imports so the exact same kernel runs:
 *   1) inside an inline Blob URL Web Worker (safe for Capacitor APK WebView, no CORS/CDN)
 *   2) natively in Node.js unit tests (node:test)
 *   3) as an async fallback if Web Workers are blocked
 */
export const AI_ENGINE_KERNEL_SOURCE = /* js */ `
var FILES_LUT = ['a','b','c','d','e','f','g','h'];
var MAT_VAL = [0, 100, 320, 330, 500, 900, 20000];

// Classic Piece-Square Tables (oriented from White's perspective, index 0 = a8 .. 63 = h1)
var PST_PAWN = [
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
   5,  5, 10, 27, 27, 10,  5,  5,
   0,  0,  0, 24, 24,  0,  0,  0,
   5, -5,-10,  0,  0,-10, -5,  5,
   5, 10, 10,-20,-20, 10, 10,  5,
   0,  0,  0,  0,  0,  0,  0,  0
];
var PST_KNIGHT = [
 -50,-40,-30,-30,-30,-30,-40,-50,
 -40,-20,  0,  0,  0,  0,-20,-40,
 -30,  0, 12, 16, 16, 12,  0,-30,
 -30,  5, 16, 22, 22, 16,  5,-30,
 -30,  0, 16, 22, 22, 16,  0,-30,
 -30,  5, 12, 16, 16, 12,  5,-30,
 -40,-20,  0,  5,  5,  0,-20,-40,
 -50,-40,-30,-30,-30,-30,-40,-50
];
var PST_BISHOP = [
 -20,-10,-10,-10,-10,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  8, 12, 12,  8,  0,-10,
 -10,  6,  8, 12, 12,  8,  6,-10,
 -10,  0, 12, 12, 12, 12,  0,-10,
 -10, 10, 10, 10, 10, 10, 10,-10,
 -10,  6,  0,  0,  0,  0,  6,-10,
 -20,-10,-10,-10,-10,-10,-10,-20
];
var PST_ROOK = [
   0,  0,  0,  0,  0,  0,  0,  0,
   6, 12, 12, 12, 12, 12, 12,  6,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  6,  6,  0,  0,  0
];
var PST_QUEEN = [
 -20,-10,-10, -5, -5,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5,  5,  5,  5,  0,-10,
  -5,  0,  5,  5,  5,  5,  0, -5,
   0,  0,  5,  5,  5,  5,  0, -5,
 -10,  5,  5,  5,  5,  5,  0,-10,
 -10,  0,  5,  0,  0,  0,  0,-10,
 -20,-10,-10, -5, -5,-10,-10,-20
];
var PST_KING_MID = [
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -20,-30,-30,-40,-40,-30,-30,-20,
 -10,-20,-20,-20,-20,-20,-20,-10,
  20, 20,  0,  0,  0,  0, 20, 20,
  20, 32, 10,  0,  0, 10, 32, 20
];
var PST_KING_END = [
 -50,-40,-30,-20,-20,-30,-40,-50,
 -30,-20,-10,  0,  0,-10,-20,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-30,  0,  0,  0,  0,-30,-30,
 -50,-30,-30,-30,-30,-30,-30,-50
];

var PST_TABLE = [null, PST_PAWN, PST_KNIGHT, PST_BISHOP, PST_ROOK, PST_QUEEN, PST_KING_MID];
var KNIGHT_OFFSETS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
var BISHOP_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
var ROOK_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];
var KING_DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
var PROMO_MAP = { 2: 'n', 3: 'b', 4: 'r', 5: 'q' };

function sqToName(sq) {
  return FILES_LUT[sq & 7] + (8 - (sq >> 3));
}

function parseFenState(fen) {
  var parts = fen.trim().split(/\\s+/);
  var board = new Int8Array(64);
  var rows = parts[0].split('/');
  var wKing = -1;
  var bKing = -1;
  for (var r = 0; r < 8; r++) {
    var col = 0;
    var rowStr = rows[r];
    for (var i = 0; i < rowStr.length; i++) {
      var ch = rowStr[i];
      if (ch >= '1' && ch <= '8') {
        col += ch.charCodeAt(0) - 48;
      } else {
        var sq = r * 8 + col;
        var val = 0;
        switch (ch.toLowerCase()) {
          case 'p': val = 1; break;
          case 'n': val = 2; break;
          case 'b': val = 3; break;
          case 'r': val = 4; break;
          case 'q': val = 5; break;
          case 'k': val = 6; break;
        }
        var isWhite = ch >= 'A' && ch <= 'Z';
        board[sq] = isWhite ? val : -val;
        if (val === 6) {
          if (isWhite) wKing = sq;
          else bKing = sq;
        }
        col++;
      }
    }
  }
  var turn = parts[1] === 'b' ? -1 : 1;
  var castleStr = parts[2] || '-';
  var castle = 0;
  if (castleStr.indexOf('K') !== -1) castle |= 1;
  if (castleStr.indexOf('Q') !== -1) castle |= 2;
  if (castleStr.indexOf('k') !== -1) castle |= 4;
  if (castleStr.indexOf('q') !== -1) castle |= 8;

  var ep = -1;
  if (parts[3] && parts[3] !== '-') {
    var ef = parts[3].charCodeAt(0) - 97;
    var er = 8 - (parts[3].charCodeAt(1) - 48);
    ep = er * 8 + ef;
  }

  return { board: board, turn: turn, castle: castle, ep: ep, wKing: wKing, bKing: bKing };
}

function isSquareAttacked(board, sq, bySign) {
  var r = sq >> 3;
  var c = sq & 7;

  // Pawn attacks
  var pawnRow = bySign === 1 ? r + 1 : r - 1;
  if (pawnRow >= 0 && pawnRow < 8) {
    var pCode = bySign;
    if (c > 0 && board[pawnRow * 8 + c - 1] === pCode) return true;
    if (c < 7 && board[pawnRow * 8 + c + 1] === pCode) return true;
  }

  // Knight attacks
  var nCode = bySign * 2;
  for (var i = 0; i < 8; i++) {
    var nr = r + KNIGHT_OFFSETS[i][0];
    var nc = c + KNIGHT_OFFSETS[i][1];
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === nCode) return true;
  }

  // King attacks
  var kCode = bySign * 6;
  for (var k = 0; k < 8; k++) {
    var kr = r + KING_DIRS[k][0];
    var kc = c + KING_DIRS[k][1];
    if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8 && board[kr * 8 + kc] === kCode) return true;
  }

  // Bishop / Queen diagonals
  var bCode = bySign * 3;
  var qCode = bySign * 5;
  for (var d = 0; d < 4; d++) {
    var dr = BISHOP_DIRS[d][0];
    var dc = BISHOP_DIRS[d][1];
    var sr = r + dr;
    var sc = c + dc;
    while (sr >= 0 && sr < 8 && sc >= 0 && sc < 8) {
      var pc = board[sr * 8 + sc];
      if (pc !== 0) {
        if (pc === bCode || pc === qCode) return true;
        break;
      }
      sr += dr;
      sc += dc;
    }
  }

  // Rook / Queen orthos
  var rCode = bySign * 4;
  for (var o = 0; o < 4; o++) {
    var or = ROOK_DIRS[o][0];
    var oc = ROOK_DIRS[o][1];
    var rr = r + or;
    var rc = c + oc;
    while (rr >= 0 && rr < 8 && rc >= 0 && rc < 8) {
      var rpc = board[rr * 8 + rc];
      if (rpc !== 0) {
        if (rpc === rCode || rpc === qCode) return true;
        break;
      }
      rr += or;
      rc += oc;
    }
  }

  return false;
}

// Move flags: 1 = capture, 2 = en passant, 4 = castle-k, 8 = castle-q
function genPseudoMoves(state, capturesOnly) {
  var board = state.board;
  var sign = state.turn;
  var moves = [];

  for (var sq = 0; sq < 64; sq++) {
    var pc = board[sq];
    if (pc === 0 || (pc > 0 ? 1 : -1) !== sign) continue;
    var absPc = pc > 0 ? pc : -pc;
    var r = sq >> 3;
    var c = sq & 7;

    if (absPc === 1) {
      var dir = sign === 1 ? -1 : 1;
      var startRow = sign === 1 ? 6 : 1;
      var promoRow = sign === 1 ? 0 : 7;
      var nr = r + dir;

      if (nr >= 0 && nr < 8) {
        // Forward quiet push (also include promotion pushes even in capturesOnly for tactics)
        var fwdSq = nr * 8 + c;
        if (board[fwdSq] === 0) {
          if (nr === promoRow) {
            moves.push({ from: sq, to: fwdSq, promo: 5, flags: 0, cap: 0, pc: pc });
            if (!capturesOnly) {
              moves.push({ from: sq, to: fwdSq, promo: 4, flags: 0, cap: 0, pc: pc });
              moves.push({ from: sq, to: fwdSq, promo: 3, flags: 0, cap: 0, pc: pc });
              moves.push({ from: sq, to: fwdSq, promo: 2, flags: 0, cap: 0, pc: pc });
            }
          } else if (!capturesOnly) {
            moves.push({ from: sq, to: fwdSq, promo: 0, flags: 0, cap: 0, pc: pc });
            if (r === startRow) {
              var fwd2 = (r + dir * 2) * 8 + c;
              if (board[fwd2] === 0) {
                moves.push({ from: sq, to: fwd2, promo: 0, flags: 0, cap: 0, pc: pc });
              }
            }
          }
        }

        // Captures & en passant
        for (var dc = -1; dc <= 1; dc += 2) {
          var nc = c + dc;
          if (nc < 0 || nc > 7) continue;
          var capSq = nr * 8 + nc;
          var target = board[capSq];
          if (target !== 0 && (target > 0 ? 1 : -1) !== sign) {
            if (nr === promoRow) {
              moves.push({ from: sq, to: capSq, promo: 5, flags: 1, cap: target, pc: pc });
              if (!capturesOnly) {
                moves.push({ from: sq, to: capSq, promo: 4, flags: 1, cap: target, pc: pc });
                moves.push({ from: sq, to: capSq, promo: 3, flags: 1, cap: target, pc: pc });
                moves.push({ from: sq, to: capSq, promo: 2, flags: 1, cap: target, pc: pc });
              }
            } else {
              moves.push({ from: sq, to: capSq, promo: 0, flags: 1, cap: target, pc: pc });
            }
          } else if (capSq === state.ep) {
            moves.push({ from: sq, to: capSq, promo: 0, flags: 3, cap: -sign, pc: pc });
          }
        }
      }
    } else if (absPc === 2) {
      for (var i = 0; i < 8; i++) {
        var kr = r + KNIGHT_OFFSETS[i][0];
        var kc = c + KNIGHT_OFFSETS[i][1];
        if (kr < 0 || kr > 7 || kc < 0 || kc > 7) continue;
        var toSq = kr * 8 + kc;
        var t = board[toSq];
        if (t === 0) {
          if (!capturesOnly) moves.push({ from: sq, to: toSq, promo: 0, flags: 0, cap: 0, pc: pc });
        } else if ((t > 0 ? 1 : -1) !== sign) {
          moves.push({ from: sq, to: toSq, promo: 0, flags: 1, cap: t, pc: pc });
        }
      }
    } else if (absPc === 3 || absPc === 4 || absPc === 5) {
      var dirs = absPc === 3 ? BISHOP_DIRS : absPc === 4 ? ROOK_DIRS : KING_DIRS;
      for (var d = 0; d < dirs.length; d++) {
        var dr = dirs[d][0];
        var dc2 = dirs[d][1];
        var sr = r + dr;
        var sc = c + dc2;
        while (sr >= 0 && sr < 8 && sc >= 0 && sc < 8) {
          var sSq = sr * 8 + sc;
          var st = board[sSq];
          if (st === 0) {
            if (!capturesOnly) moves.push({ from: sq, to: sSq, promo: 0, flags: 0, cap: 0, pc: pc });
          } else {
            if ((st > 0 ? 1 : -1) !== sign) {
              moves.push({ from: sq, to: sSq, promo: 0, flags: 1, cap: st, pc: pc });
            }
            break;
          }
          sr += dr;
          sc += dc2;
        }
      }
    } else if (absPc === 6) {
      for (var j = 0; j < 8; j++) {
        var mr = r + KING_DIRS[j][0];
        var mc = c + KING_DIRS[j][1];
        if (mr < 0 || mr > 7 || mc < 0 || mc > 7) continue;
        var mSq = mr * 8 + mc;
        var mt = board[mSq];
        if (mt === 0) {
          if (!capturesOnly) moves.push({ from: sq, to: mSq, promo: 0, flags: 0, cap: 0, pc: pc });
        } else if ((mt > 0 ? 1 : -1) !== sign) {
          moves.push({ from: sq, to: mSq, promo: 0, flags: 1, cap: mt, pc: pc });
        }
      }

      // Castling
      if (!capturesOnly) {
        var opp = -sign;
        if (sign === 1 && sq === 60) {
          if ((state.castle & 1) && board[61] === 0 && board[62] === 0 && board[63] === 4) {
            if (!isSquareAttacked(board, 60, opp) && !isSquareAttacked(board, 61, opp) && !isSquareAttacked(board, 62, opp)) {
              moves.push({ from: 60, to: 62, promo: 0, flags: 4, cap: 0, pc: pc });
            }
          }
          if ((state.castle & 2) && board[59] === 0 && board[58] === 0 && board[57] === 0 && board[56] === 4) {
            if (!isSquareAttacked(board, 60, opp) && !isSquareAttacked(board, 59, opp) && !isSquareAttacked(board, 58, opp)) {
              moves.push({ from: 60, to: 58, promo: 0, flags: 8, cap: 0, pc: pc });
            }
          }
        } else if (sign === -1 && sq === 4) {
          if ((state.castle & 4) && board[5] === 0 && board[6] === 0 && board[7] === -4) {
            if (!isSquareAttacked(board, 4, opp) && !isSquareAttacked(board, 5, opp) && !isSquareAttacked(board, 6, opp)) {
              moves.push({ from: 4, to: 6, promo: 0, flags: 4, cap: 0, pc: pc });
            }
          }
          if ((state.castle & 8) && board[3] === 0 && board[2] === 0 && board[1] === 0 && board[0] === -4) {
            if (!isSquareAttacked(board, 4, opp) && !isSquareAttacked(board, 3, opp) && !isSquareAttacked(board, 2, opp)) {
              moves.push({ from: 4, to: 2, promo: 0, flags: 8, cap: 0, pc: pc });
            }
          }
        }
      }
    }
  }

  return moves;
}

function makeMove(state, m) {
  var undo = {
    from: m.from,
    to: m.to,
    pc: m.pc,
    cap: m.cap,
    promo: m.promo,
    flags: m.flags,
    castle: state.castle,
    ep: state.ep,
    wKing: state.wKing,
    bKing: state.bKing
  };
  var board = state.board;
  var sign = state.turn;
  var absPc = m.pc > 0 ? m.pc : -m.pc;

  board[m.from] = 0;
  if (m.flags === 3) {
    // En passant capture
    var epCapSq = sign === 1 ? m.to + 8 : m.to - 8;
    board[epCapSq] = 0;
  }

  board[m.to] = m.promo ? m.promo * sign : m.pc;

  if (m.flags === 4) {
    if (sign === 1) { board[63] = 0; board[61] = 4; }
    else { board[7] = 0; board[5] = -4; }
  } else if (m.flags === 8) {
    if (sign === 1) { board[56] = 0; board[59] = 4; }
    else { board[0] = 0; board[3] = -4; }
  }

  if (absPc === 6) {
    if (sign === 1) { state.wKing = m.to; state.castle &= ~3; }
    else { state.bKing = m.to; state.castle &= ~12; }
  }

  // Update castling rights when rook moves or is captured
  if (m.from === 63 || m.to === 63) state.castle &= ~1;
  if (m.from === 56 || m.to === 56) state.castle &= ~2;
  if (m.from === 7 || m.to === 7) state.castle &= ~4;
  if (m.from === 0 || m.to === 0) state.castle &= ~8;

  // Set en passant target square on double pawn push
  if (absPc === 1 && Math.abs(m.to - m.from) === 16) {
    state.ep = (m.from + m.to) >> 1;
  } else {
    state.ep = -1;
  }

  state.turn = -sign;

  // Return false if mover left their own king in check
  var myKing = sign === 1 ? state.wKing : state.bKing;
  if (myKing === -1 || isSquareAttacked(board, myKing, -sign)) {
    unmakeMove(state, undo);
    return null;
  }
  return undo;
}

function unmakeMove(state, u) {
  var board = state.board;
  var sign = -state.turn;
  board[u.from] = u.pc;

  if (u.flags === 3) {
    board[u.to] = 0;
    var epCapSq = sign === 1 ? u.to + 8 : u.to - 8;
    board[epCapSq] = u.cap;
  } else {
    board[u.to] = u.cap;
  }

  if (u.flags === 4) {
    if (sign === 1) { board[61] = 0; board[63] = 4; }
    else { board[5] = 0; board[7] = -4; }
  } else if (u.flags === 8) {
    if (sign === 1) { board[59] = 0; board[56] = 4; }
    else { board[3] = 0; board[0] = -4; }
  }

  state.castle = u.castle;
  state.ep = u.ep;
  state.wKing = u.wKing;
  state.bKing = u.bKing;
  state.turn = sign;
}

function evaluateState(state, pstWeight) {
  var board = state.board;
  var score = 0;
  var nonPawnMaterial = 0;
  var wBishops = 0;
  var bBishops = 0;

  for (var sq = 0; sq < 64; sq++) {
    var pc = board[sq];
    if (pc === 0) continue;
    var absPc = pc > 0 ? pc : -pc;
    if (absPc >= 2 && absPc <= 5) {
      nonPawnMaterial += MAT_VAL[absPc];
    }
    if (pc === 3) wBishops++;
    else if (pc === -3) bBishops++;
  }

  var isEndgame = nonPawnMaterial <= 2600;

  for (var i = 0; i < 64; i++) {
    var p = board[i];
    if (p === 0) continue;
    var a = p > 0 ? p : -p;
    var mat = MAT_VAL[a];
    var table = a === 6 ? (isEndgame ? PST_KING_END : PST_KING_MID) : PST_TABLE[a];
    if (p > 0) {
      score += mat + table[i] * pstWeight;
    } else {
      var mirrored = ((7 - (i >> 3)) << 3) | (i & 7);
      score -= mat + table[mirrored] * pstWeight;
    }
  }

  if (wBishops >= 2) score += 28 * pstWeight;
  if (bBishops >= 2) score -= 28 * pstWeight;

  return state.turn === 1 ? score : -score;
}

function scoreMoveOrder(m) {
  var s = 0;
  if (m.cap !== 0) {
    var victim = m.cap > 0 ? m.cap : -m.cap;
    var attacker = m.pc > 0 ? m.pc : -m.pc;
    s += 10000 + MAT_VAL[victim] * 10 - MAT_VAL[attacker];
  }
  if (m.promo) {
    s += 9000 + MAT_VAL[m.promo];
  }
  if (m.flags === 4 || m.flags === 8) {
    s += 300;
  }
  // Slight center preference for quiet moves
  var toR = m.to >> 3;
  var toC = m.to & 7;
  var centerDist = Math.abs(3.5 - toR) + Math.abs(3.5 - toC);
  s += Math.round((7 - centerDist) * 4);
  return s;
}

function orderMoves(moves) {
  moves.sort(function (a, b) {
    return scoreMoveOrder(b) - scoreMoveOrder(a);
  });
}

function findBestMoveCore(fen, config) {
  var startTime = Date.now();
  var deadline = startTime + (config.timeLimitMs || 2000);
  var nodes = 0;
  var aborted = false;

  var state = parseFenState(fen);
  var pstWeight = typeof config.pstWeight === 'number' ? config.pstWeight : 1.0;
  var qMax = typeof config.quiescenceDepth === 'number' ? config.quiescenceDepth : 1;
  var targetDepth = Math.max(1, config.depth || 2);

  function quiescence(alpha, beta, qDepth) {
    nodes++;
    if ((nodes & 2047) === 0 && Date.now() >= deadline) {
      aborted = true;
      return 0;
    }

    var standPat = evaluateState(state, pstWeight);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0) return alpha;

    var caps = genPseudoMoves(state, true);
    orderMoves(caps);
    for (var i = 0; i < caps.length; i++) {
      var u = makeMove(state, caps[i]);
      if (!u) continue;
      var sc = -quiescence(-beta, -alpha, qDepth - 1);
      unmakeMove(state, u);
      if (aborted) return 0;
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  function negamax(depth, alpha, beta, ply) {
    nodes++;
    if ((nodes & 2047) === 0 && Date.now() >= deadline) {
      aborted = true;
      return 0;
    }
    if (depth <= 0) {
      return quiescence(alpha, beta, qMax);
    }

    var moves = genPseudoMoves(state, false);
    orderMoves(moves);
    var legalCount = 0;

    for (var i = 0; i < moves.length; i++) {
      var u = makeMove(state, moves[i]);
      if (!u) continue;
      legalCount++;
      var val = -negamax(depth - 1, -beta, -alpha, ply + 1);
      unmakeMove(state, u);
      if (aborted) return 0;
      if (val >= beta) return beta;
      if (val > alpha) alpha = val;
    }

    if (legalCount === 0) {
      var myKing = state.turn === 1 ? state.wKing : state.bKing;
      if (myKing !== -1 && isSquareAttacked(state.board, myKing, -state.turn)) {
        return -29000 + ply;
      }
      return 0; // Stalemate
    }

    return alpha;
  }

  var rootPseudo = genPseudoMoves(state, false);
  var rootLegal = [];
  for (var r = 0; r < rootPseudo.length; r++) {
    var ru = makeMove(state, rootPseudo[r]);
    if (ru) {
      unmakeMove(state, ru);
      rootLegal.push(rootPseudo[r]);
    }
  }

  if (rootLegal.length === 0) {
    return null;
  }

  orderMoves(rootLegal);
  var scoredBest = rootLegal.map(function (m) {
    return { move: m, score: 0 };
  });
  var depthReached = 0;

  // Iterative deepening so time limits return best completed search cleanly
  for (var d = 1; d <= targetDepth; d++) {
    var iterScores = [];
    var alpha = -99999;
    var beta = 99999;

    for (var j = 0; j < rootLegal.length; j++) {
      var mv = rootLegal[j];
      var u = makeMove(state, mv);
      if (!u) continue;
      var sc = -negamax(d - 1, -beta, -alpha, 1);
      unmakeMove(state, u);
      if (aborted) break;
      iterScores.push({ move: mv, score: sc });
      if (sc > alpha && config.topNRandom === 1) {
        alpha = sc;
      }
    }

    if (aborted && d > 1) break;
    if (iterScores.length > 0) {
      iterScores.sort(function (a, b) {
        return b.score - a.score;
      });
      scoredBest = iterScores;
      rootLegal = iterScores.map(function (x) {
        return x.move;
      });
      depthReached = d;
    }
    if (aborted || Date.now() >= deadline) break;
    // Short-circuit forced mate found
    if (scoredBest[0].score > 28000) break;
  }

  // Apply stage-calibrated personality (noise, topN randomness, blunder rate)
  var chosen = scoredBest[0];
  var blunderRate = config.blunderRate || 0;
  var topN = Math.max(1, Math.min(config.topNRandom || 1, scoredBest.length));
  var noiseCp = config.noiseCp || 0;

  // Never blunder away an immediate mate-in-1 if stronger than Rookie
  var hasForcedMate = chosen.score > 28500;
  if (!hasForcedMate && blunderRate > 0 && Math.random() < blunderRate && scoredBest.length > 2) {
    // Pick a plausible non-optimal move (between index 1 and min(len-1, 8))
    var poolMax = Math.min(scoredBest.length - 1, 8);
    var pickIdx = 1 + Math.floor(Math.random() * poolMax);
    chosen = scoredBest[pickIdx];
  } else if (!hasForcedMate && topN > 1) {
    var noisy = scoredBest.slice(0, topN).map(function (item) {
      return {
        move: item.move,
        score: item.score,
        eff: item.score + (Math.random() * 2 - 1) * noiseCp
      };
    });
    noisy.sort(function (a, b) {
      return b.eff - a.eff;
    });
    chosen = noisy[0];
  } else if (!hasForcedMate && noiseCp > 0) {
    var noisyAll = scoredBest.slice(0, Math.min(4, scoredBest.length)).map(function (item) {
      return {
        move: item.move,
        score: item.score,
        eff: item.score + (Math.random() * 2 - 1) * noiseCp
      };
    });
    noisyAll.sort(function (a, b) {
      return b.eff - a.eff;
    });
    chosen = noisyAll[0];
  }

  return {
    from: sqToName(chosen.move.from),
    to: sqToName(chosen.move.to),
    promotion: chosen.move.promo ? PROMO_MAP[chosen.move.promo] : undefined,
    score: chosen.score,
    depthReached: depthReached,
    nodes: nodes
  };
}
`;

// Compile direct synchronous function for unit tests & non-Worker fallback
const compiledFindBestMove = new Function(
  'fen',
  'config',
  `${AI_ENGINE_KERNEL_SOURCE}\nreturn findBestMoveCore(fen, config);`
) as (fen: string, config: AiDifficultyConfig) => AiMoveResult | null;

export function computeBestMoveSync(
  fen: string,
  config: AiDifficultyConfig
): AiMoveResult | null {
  return compiledFindBestMove(fen, config);
}

/**
 * Generates self-contained JavaScript source for an inline Blob URL Web Worker.
 * Runs 100% locally with zero CDN fetches or CORS/COOP constraints.
 */
export function buildAiWorkerScript(): string {
  return `${AI_ENGINE_KERNEL_SOURCE}
self.onmessage = function (e) {
  var data = e.data || {};
  try {
    var result = findBestMoveCore(data.fen, data.config);
    self.postMessage({ requestId: data.requestId, result: result });
  } catch (err) {
    self.postMessage({ requestId: data.requestId, result: null, error: String(err) });
  }
};
`;
}
