import { enMessages } from './locales/en';
import { idMessages } from './locales/id';
import type { LanguageCode, TranslationKey, TranslationParams } from './types';
import type { MatchOutcome, PieceColor } from '../types/chess';

export const LANGUAGE_STORAGE_KEY = 'kastil_chess_lang';

const DICTIONARIES: Record<LanguageCode, Record<TranslationKey, string>> = {
  id: idMessages,
  en: enMessages,
};

export function isLanguageCode(value: unknown): value is LanguageCode {
  return value === 'id' || value === 'en';
}

/**
 * Detects initial language from browser navigator.language:
 * - Starts with "id" (e.g. "id", "id-ID") -> 'id'
 * - Everything else (or undefined/empty) -> 'en'
 */
export function detectPreferredLanguage(navigatorLang?: string | null): LanguageCode {
  if (typeof navigatorLang !== 'string') return 'en';
  const normalized = navigatorLang.trim().toLowerCase();
  return normalized.startsWith('id') ? 'id' : 'en';
}

/**
 * Resolves saved preference from localStorage first, then falls back to navigator.language.
 */
export function resolveInitialLanguage(
  storage?: Pick<Storage, 'getItem'> | null,
  navigatorLang?: string | null
): LanguageCode {
  try {
    const saved = storage?.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguageCode(saved)) {
      return saved;
    }
  } catch {
    // Ignore restricted storage errors in private WebViews
  }
  return detectPreferredLanguage(navigatorLang);
}

export function translateKey(
  lang: LanguageCode,
  key: TranslationKey,
  params?: TranslationParams
): string {
  const dict = DICTIONARIES[lang] ?? DICTIONARIES.id;
  const raw = dict[key] ?? idMessages[key] ?? key;
  if (!params) return raw;
  return raw.replace(/\{(\w+)\}/g, (match, token) => {
    const val = params[token];
    return val !== undefined && val !== null ? String(val) : match;
  });
}

export function getOutcomeTranslation(
  lang: LanguageCode,
  outcome: MatchOutcome,
  winner: PieceColor | null
): string {
  switch (outcome) {
    case 'checkmate':
      return translateKey(
        lang,
        winner === 'w' ? 'outcome.checkmateWhite' : 'outcome.checkmateBlack'
      );
    case 'stalemate':
      return translateKey(lang, 'outcome.stalemate');
    case 'draw-insufficient':
      return translateKey(lang, 'outcome.drawInsufficient');
    case 'draw-repetition':
      return translateKey(lang, 'outcome.drawRepetition');
    case 'draw-50move':
      return translateKey(lang, 'outcome.draw50Move');
    case 'draw-agreement':
      return translateKey(lang, 'outcome.drawAgreement');
    case 'resign':
      return translateKey(
        lang,
        winner === 'w' ? 'outcome.resignWhite' : 'outcome.resignBlack'
      );
    case 'timeout':
      return translateKey(
        lang,
        winner === 'w' ? 'outcome.timeoutWhite' : 'outcome.timeoutBlack'
      );
    case 'ongoing':
    default:
      return translateKey(lang, 'outcome.ongoing');
  }
}

export function getRankBadgeTranslation(lang: LanguageCode, elo: number): string {
  if (elo >= 1600) return translateKey(lang, 'rank.grandmaster');
  if (elo >= 1400) return translateKey(lang, 'rank.master');
  if (elo >= 1200) return translateKey(lang, 'rank.tactician');
  if (elo >= 1000) return translateKey(lang, 'rank.club');
  if (elo >= 850) return translateKey(lang, 'rank.challenger');
  return translateKey(lang, 'rank.beginner');
}

export function getDifficultyTranslation(lang: LanguageCode, stageId: number): string {
  const safeId = stageId >= 1 && stageId <= 5 ? stageId : 1;
  return translateKey(lang, `campaign.diff.${safeId}` as TranslationKey);
}

const SERVICE_ERROR_EN_MAP: Record<string, string> = {
  'Username minimal 3 karakter.': 'Username must be at least 3 characters.',
  'Username maksimal 24 karakter.': 'Username cannot exceed 24 characters.',
  'Username hanya boleh berisi huruf, angka, dan garis bawah (_).':
    'Username may only contain letters, numbers, and underscores (_).',
  'Nama tampilan minimal 2 karakter.': 'Display name must be at least 2 characters.',
  'Nama tampilan maksimal 32 karakter.': 'Display name cannot exceed 32 characters.',
  'Password minimal 6 karakter.': 'Password must be at least 6 characters.',
  'Password terlalu panjang.': 'Password is too long.',
  'Gagal mendaftar akun.': 'Failed to register account.',
  'Gagal memuat profil. Periksa koneksi internetmu.':
    'Failed to load profile. Please check your internet connection.',
  'Respons profil dari server tidak valid.':
    'Failed to load profile. Please check your internet connection.',
  'Username sudah digunakan.': 'Username is already taken.',
  'Username sudah dipakai di penyimpanan lokal.': 'Username is already taken.',
  'Username dan password wajib diisi.': 'Username and password are required.',
  'Username atau password salah.': 'Invalid username or password.',
  'Akun belum ditemukan di perangkat ini. Silakan daftar atau masuk sebagai Tamu.':
    'Account not found on this device. Please sign up or play as Guest.',
  'Akun lokal tidak ditemukan. Silakan daftar atau masuk sebagai Tamu.':
    'Account not found on this device. Please sign up or play as Guest.',
  'Gagal upgrade akun tamu.': 'Failed to upgrade guest account.',
  'Gagal menyimpan akun. Periksa koneksi internetmu.':
    'Failed to save account. Please check your internet connection.',
  'Respons upgrade tidak valid.': 'Failed to save account. Please check your internet connection.',
  'Avatar tidak valid.': 'Invalid avatar.',
  'Gagal menyimpan perubahan profil.': 'Failed to save profile changes.',
  'Kode room harus 6 karakter huruf/angka.': 'Room code must be 6 letters/numbers.',
  'Room tidak ditemukan.': 'Room not found.',
  'Gagal memuat room. Periksa koneksi internetmu.':
    'Failed to load room. Please check your internet connection.',
  'Data room tidak valid.': 'Failed to load room. Please check your internet connection.',
  'Room tidak ditemukan di lokal.': 'Room not found.',
  'Gagal membuat room.': 'Failed to create room.',
  'Respons room dari server tidak valid.':
    'Failed to load room. Please check your internet connection.',
  'Masukkan kode room 6 karakter yang valid.': 'Enter a valid 6-character room code.',
  'Gagal bergabung ke room.': 'Failed to join room.',
  'Respons room tidak valid.': 'Failed to load room. Please check your internet connection.',
  'Kode room tidak ditemukan.': 'Room code not found.',
  'Room sudah penuh atau pertandingan sudah selesai.':
    'Room is already full or the match has finished.',
  'Gagal mengirim langkah.': 'Failed to submit move.',
  'Room lokal tidak ditemukan.': 'Room not found.',
  'Gagal memproses permintaan.': 'Failed to process request.',
  'URL server harus diawali https:// atau http://':
    'Server URL must start with https:// or http://',
  'Hostname URL server tidak valid.': 'Invalid server URL hostname.',
  'Format URL tidak valid. Contoh: https://kastil-chess.pages.dev':
    'Invalid URL format. Example: https://kastil-chess.pages.dev',
  'Gagal menyinkronkan langkah.': 'Failed to sync move.',
  'Silakan masuk akun terlebih dahulu untuk membuat room.':
    'Please sign in first to create a room.',
  'Silakan masuk akun terlebih dahulu untuk bergabung.':
    'Please sign in first to join a room.',
  'Gagal memulai latihan lawan bot.': 'Failed to start bot practice match.',
  'Gagal mensimulasikan teman bergabung.': 'Failed to start bot practice match.',
  'Gagal masuk akun.': 'Failed to sign in.',
  'Gagal membuat profil tamu.': 'Failed to create guest profile.',
  'Profil tamu tidak ditemukan.': 'Guest profile not found.',
  'Gagal upgrade akun.': 'Failed to upgrade account.',
  'Silakan masuk terlebih dahulu.': 'Please sign in first.',
  'Gagal memperbarui profil.': 'Failed to update profile.',
  'Username sudah terdaftar.': 'Username is already registered.',
  'Gagal menawarkan remis.': 'Failed to offer a draw.',
  'Gagal merespons remis.': 'Failed to respond to draw offer.',
  'Waktu belum habis.': 'Time has not run out yet.',
  'Waktu giliran belum habis.': 'Turn clock has not expired yet.',
  'Gagal meminta rematch.': 'Failed to request rematch.',
  'Gagal mengirim emote.': 'Failed to send emote.',
  'Emote tidak valid.': 'Invalid emote.',
  'Tunggu sebentar sebelum mengirim emote lagi.': 'Please wait a moment before sending another emote.',
  'Pesan tidak valid.': 'Invalid message.',
  'Data voice note tidak valid.': 'Invalid voice note.',
};

/**
 * Translates known validation/service messages into English when lang === 'en'.
 */
export function translateServiceMessage(
  lang: LanguageCode,
  message: string | null | undefined
): string | null {
  if (!message) return null;
  if (lang === 'id') return message;
  return SERVICE_ERROR_EN_MAP[message] ?? message;
}
