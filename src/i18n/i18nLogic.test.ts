import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPreferredLanguage,
  getDifficultyTranslation,
  getOutcomeTranslation,
  getRankBadgeTranslation,
  LANGUAGE_STORAGE_KEY,
  resolveInitialLanguage,
  translateKey,
  translateServiceMessage,
} from './i18nLogic';
import { enMessages } from './locales/en';
import { idMessages } from './locales/id';
import type { TranslationKey } from './types';

test('detectPreferredLanguage detects Indonesian for id-* locales and English otherwise', () => {
  assert.equal(detectPreferredLanguage('id'), 'id');
  assert.equal(detectPreferredLanguage('id-ID'), 'id');
  assert.equal(detectPreferredLanguage('ID-id'), 'id');
  assert.equal(detectPreferredLanguage('en-US'), 'en');
  assert.equal(detectPreferredLanguage('en-GB'), 'en');
  assert.equal(detectPreferredLanguage('ja-JP'), 'en');
  assert.equal(detectPreferredLanguage(''), 'en');
  assert.equal(detectPreferredLanguage(null), 'en');
  assert.equal(detectPreferredLanguage(undefined), 'en');
});

test('resolveInitialLanguage prioritizes valid localStorage preference over navigator.language', () => {
  const storageEn = { getItem: (k: string) => (k === LANGUAGE_STORAGE_KEY ? 'en' : null) };
  assert.equal(resolveInitialLanguage(storageEn, 'id-ID'), 'en');

  const storageId = { getItem: (k: string) => (k === LANGUAGE_STORAGE_KEY ? 'id' : null) };
  assert.equal(resolveInitialLanguage(storageId, 'en-US'), 'id');

  const storageInvalid = { getItem: () => 'fr' };
  assert.equal(resolveInitialLanguage(storageInvalid, 'id-ID'), 'id');
  assert.equal(resolveInitialLanguage(storageInvalid, 'en-US'), 'en');
});

test('all Indonesian and English translation keys have 100% parity and matching placeholders', () => {
  const idKeys = Object.keys(idMessages) as TranslationKey[];
  const enKeys = Object.keys(enMessages) as TranslationKey[];
  assert.deepEqual(enKeys.sort(), [...idKeys].sort());

  for (const key of idKeys) {
    assert.ok(idMessages[key].trim().length > 0, `Empty id translation for ${key}`);
    assert.ok(enMessages[key].trim().length > 0, `Empty en translation for ${key}`);

    const idParams = [...idMessages[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const enParams = [...enMessages[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(enParams, idParams, `Placeholder mismatch for key ${key}`);
  }
});

test('translateKey interpolates parameters and helper translators switch cleanly', () => {
  assert.equal(translateKey('id', 'campaign.startStage', { id: 3 }), 'Mulai Stage 3');
  assert.equal(translateKey('en', 'campaign.startStage', { id: 3 }), 'Start Stage 3');

  assert.equal(getDifficultyTranslation('id', 1), 'Pemula');
  assert.equal(getDifficultyTranslation('en', 1), 'Beginner');
  assert.equal(getDifficultyTranslation('en', 5), 'Extreme');

  assert.equal(getOutcomeTranslation('id', 'checkmate', 'w'), 'Putih Menang — Skakmat');
  assert.equal(getOutcomeTranslation('en', 'checkmate', 'w'), 'White Wins — Checkmate');
  assert.equal(getOutcomeTranslation('en', 'stalemate', null), 'Draw — Stalemate');

  assert.equal(getRankBadgeTranslation('id', 1250), 'Ahli Taktik');
  assert.equal(getRankBadgeTranslation('en', 1250), 'Tactician');
});

test('translateServiceMessage localizes validation and service messages into English', () => {
  assert.equal(
    translateServiceMessage('id', 'Username minimal 3 karakter.'),
    'Username minimal 3 karakter.'
  );
  assert.equal(
    translateServiceMessage('en', 'Username minimal 3 karakter.'),
    'Username must be at least 3 characters.'
  );
  assert.equal(
    translateServiceMessage('en', 'Kode room tidak ditemukan.'),
    'Room code not found.'
  );
  assert.equal(translateServiceMessage('en', null), null);
});
