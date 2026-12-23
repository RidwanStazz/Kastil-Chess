import { Chess } from 'chess.js';
import {
  buildBoardCells,
  computeCapturedSummary,
  findKingSquare,
} from './chessRules';
import type {
  BoardCell,
  CapturedSummary,
  LastMoveInfo,
  PieceColor,
  PromotionPiece,
} from '../types/chess';

export const MATCH_HISTORY_STORAGE_KEY = 'kastil_chess_match_history';
export const MAX_MATCH_HISTORY = 30;

export type MatchHistoryMode = 'campaign' | 'pass_play' | 'multiplayer';
export type MatchHistoryResult = 'win' | 'loss' | 'draw';

export interface MatchHistoryRecord {
  id: string;
  dateIso: string;
  mode: MatchHistoryMode;
  whiteName: string;
  blackName: string;
  playerColor: PieceColor;
  result: MatchHistoryResult;
  endReason: string;
  pgn: string;
  movesSan: string[];
  moveCount: number;
  eloDelta?: number;
}

export interface ReplayFrame {
  stepIndex: number;
  totalSteps: number;
  fen: string;
  turn: PieceColor;
  cells: BoardCell[];
  lastMove: LastMoveInfo | null;
  capturedSummary: CapturedSummary;
  checkKingSquare: string | null;
  inCheck: boolean;
  moveSan: string | null;
}

function isValidMode(val: unknown): val is MatchHistoryMode {
  return val === 'campaign' || val === 'pass_play' || val === 'multiplayer';
}

function isValidResult(val: unknown): val is MatchHistoryResult {
  return val === 'win' || val === 'loss' || val === 'draw';
}

export function normalizeMatchHistoryRecord(raw: unknown): MatchHistoryRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.trim().length > 0 ? r.id.trim() : null;
  if (!id) return null;

  const mode: MatchHistoryMode = isValidMode(r.mode) ? r.mode : 'pass_play';
  const result: MatchHistoryResult = isValidResult(r.result) ? r.result : 'draw';
  const playerColor: PieceColor = r.playerColor === 'b' ? 'b' : 'w';
  const movesSan = Array.isArray(r.movesSan)
    ? r.movesSan.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
    : [];
  const moveCount =
    typeof r.moveCount === 'number' && Number.isFinite(r.moveCount)
      ? Math.max(0, Math.floor(r.moveCount))
      : Math.ceil(movesSan.length / 2);

  return {
    id,
    dateIso:
      typeof r.dateIso === 'string' && r.dateIso.length > 0
        ? r.dateIso
        : new Date().toISOString(),
    mode,
    whiteName:
      typeof r.whiteName === 'string' && r.whiteName.trim().length > 0
        ? r.whiteName.trim().slice(0, 48)
        : 'Putih',
    blackName:
      typeof r.blackName === 'string' && r.blackName.trim().length > 0
        ? r.blackName.trim().slice(0, 48)
        : 'Hitam',
    playerColor,
    result,
    endReason: typeof r.endReason === 'string' ? r.endReason : 'checkmate',
    pgn: typeof r.pgn === 'string' ? r.pgn : '',
    movesSan,
    moveCount,
    eloDelta:
      typeof r.eloDelta === 'number' && Number.isFinite(r.eloDelta)
        ? Math.round(r.eloDelta)
        : undefined,
  };
}

/**
 * Pure helper to prepend a match record with deduplication and max-30 cap.
 */
export function mergeMatchHistoryRecord(
  existing: MatchHistoryRecord[],
  incoming: MatchHistoryRecord,
  maxItems = MAX_MATCH_HISTORY
): MatchHistoryRecord[] {
  if (existing.some((item) => item.id === incoming.id)) {
    return existing.slice(0, maxItems);
  }
  return [incoming, ...existing].slice(0, Math.max(1, maxItems));
}

export function loadMatchHistory(): MatchHistoryRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MATCH_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean: MatchHistoryRecord[] = [];
    for (const item of parsed) {
      const rec = normalizeMatchHistoryRecord(item);
      if (rec) clean.push(rec);
    }
    return clean.slice(0, MAX_MATCH_HISTORY);
  } catch {
    return [];
  }
}

export function saveMatchHistory(records: MatchHistoryRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      MATCH_HISTORY_STORAGE_KEY,
      JSON.stringify(records.slice(0, MAX_MATCH_HISTORY))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function appendMatchHistory(record: MatchHistoryRecord): MatchHistoryRecord[] {
  const current = loadMatchHistory();
  const next = mergeMatchHistoryRecord(current, record, MAX_MATCH_HISTORY);
  saveMatchHistory(next);
  return next;
}

/**
 * Builds a complete read-only board snapshot at `stepIndex` (0 = initial position)
 * by replaying SAN moves cleanly through chess.js.
 */
export function buildReplayFrame(
  movesSan: string[],
  rawStepIndex: number,
  flipped: boolean
): ReplayFrame {
  const totalSteps = movesSan.length;
  const stepIndex = Math.min(totalSteps, Math.max(0, Math.floor(rawStepIndex)));
  const chess = new Chess();
  let lastMove: LastMoveInfo | null = null;

  for (let i = 0; i < stepIndex; i++) {
    const san = movesSan[i];
    try {
      const applied = chess.move(san);
      if (applied) {
        lastMove = {
          from: applied.from,
          to: applied.to,
          san: applied.san,
          piece: applied.piece,
          color: applied.color,
          captured: applied.captured,
          isEnPassant: applied.flags.includes('e'),
          isCastle: applied.flags.includes('k') || applied.flags.includes('q'),
          promotion: applied.promotion as PromotionPiece | undefined,
        };
      }
    } catch {
      break;
    }
  }

  const inCheck = chess.isCheck();
  const turn = chess.turn();

  return {
    stepIndex,
    totalSteps,
    fen: chess.fen(),
    turn,
    cells: buildBoardCells(chess, flipped),
    lastMove,
    capturedSummary: computeCapturedSummary(chess),
    checkKingSquare: inCheck ? findKingSquare(chess, turn) : null,
    inCheck,
    moveSan: lastMove?.san ?? null,
  };
}

/**
 * Generates clean PGN text from a record if stored PGN is blank.
 */
export function getEffectivePgn(record: MatchHistoryRecord): string {
  if (record.pgn && record.pgn.trim().length > 0) {
    return record.pgn.trim();
  }
  const chess = new Chess();
  for (const san of record.movesSan) {
    try {
      chess.move(san);
    } catch {
      break;
    }
  }
  return chess.pgn();
}

export function formatShortHistoryDate(dateIso: string, lang: 'id' | 'en'): string {
  const d = new Date(dateIso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    const locale = lang === 'id' ? 'id-ID' : 'en-US';
    const dayMonth = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
    }).format(d);
    const time = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    return `${dayMonth} • ${time}`;
  } catch {
    return dateIso.slice(0, 10);
  }
}

export function getOpponentNameFromRecord(record: MatchHistoryRecord): string {
  return record.playerColor === 'w' ? record.blackName : record.whiteName;
}
