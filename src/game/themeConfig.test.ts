import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOARD_THEMES,
  BOARD_THEME_STORAGE_KEY,
  CAPTURE_FX_OPTIONS,
  CAPTURE_FX_STORAGE_KEY,
  DEFAULT_BOARD_THEME,
  DEFAULT_CAPTURE_FX,
  getBoardThemeConfig,
  getCaptureFxConfig,
  isBoardThemeId,
  isCaptureFxId,
  parseBoardTheme,
  parseCaptureFx,
} from './themeConfig.ts';

test('storage keys and defaults match exact specification', () => {
  assert.equal(BOARD_THEME_STORAGE_KEY, 'kastil_chess_board_theme');
  assert.equal(CAPTURE_FX_STORAGE_KEY, 'kastil_chess_capture_fx');
  assert.equal(DEFAULT_BOARD_THEME, 'midnight-glass');
  assert.equal(DEFAULT_CAPTURE_FX, 'gold-slash');
});

test('all 4 board themes are defined with valid unique IDs and hex colors', () => {
  assert.equal(BOARD_THEMES.length, 4);
  const ids = new Set(BOARD_THEMES.map((t) => t.id));
  assert.deepEqual(ids, new Set(['midnight-glass', 'royal-walnut', 'emerald-marble', 'obsidian-gold']));
  for (const theme of BOARD_THEMES) {
    assert.equal(isBoardThemeId(theme.id), true);
    assert.match(theme.lightSquareBg, /^#[0-9a-fA-F]{6}$/);
    assert.match(theme.darkSquareBg, /^#[0-9a-fA-F]{6}$/);
    assert.equal(getBoardThemeConfig(theme.id).id, theme.id);
  }
});

test('all 3 capture FX options are defined with valid unique IDs', () => {
  assert.equal(CAPTURE_FX_OPTIONS.length, 3);
  const ids = new Set(CAPTURE_FX_OPTIONS.map((fx) => fx.id));
  assert.deepEqual(ids, new Set(['gold-slash', 'cyber-lightning', 'crimson-impact']));
  for (const fx of CAPTURE_FX_OPTIONS) {
    assert.equal(isCaptureFxId(fx.id), true);
    assert.match(fx.accentHex, /^#[0-9a-fA-F]{6}$/);
    assert.equal(getCaptureFxConfig(fx.id).id, fx.id);
  }
});

test('parsers fall back cleanly to defaults for invalid or missing values', () => {
  assert.equal(parseBoardTheme('obsidian-gold'), 'obsidian-gold');
  assert.equal(parseBoardTheme('royal-walnut'), 'royal-walnut');
  assert.equal(parseBoardTheme('unknown-theme'), 'midnight-glass');
  assert.equal(parseBoardTheme(null), 'midnight-glass');
  assert.equal(parseBoardTheme(''), 'midnight-glass');

  assert.equal(parseCaptureFx('cyber-lightning'), 'cyber-lightning');
  assert.equal(parseCaptureFx('crimson-impact'), 'crimson-impact');
  assert.equal(parseCaptureFx('laser-beam'), 'gold-slash');
  assert.equal(parseCaptureFx(undefined), 'gold-slash');
});
