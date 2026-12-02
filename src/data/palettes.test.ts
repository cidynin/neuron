import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FONT_OPTIONS,
  PALETTES,
  resolveFontCssFamily,
} from './palettes';

test('FONT_OPTIONS includes all 10 newly requested Google Fonts and resolves CSS families', () => {
  const expectedLabels = [
    'Crimson Pro',
    'Fraunces',
    'Space Grotesk',
    'Barlow',
    'Sora',
    'Instrument Sans',
    'Fredoka',
    'Instrument Serif',
    'DM Serif Display',
    'Averia Serif Libre',
  ];
  for (const label of expectedLabels) {
    assert.ok(
      FONT_OPTIONS.some((f) => f.familyLabel === label),
      `Missing font option: ${label}`,
    );
  }
  assert.ok(resolveFontCssFamily('fraunces')?.includes('Fraunces'));
  assert.ok(resolveFontCssFamily('dm-serif-display')?.includes('DM Serif Display'));
  assert.ok(
    resolveFontCssFamily('custom-abc', [
      {
        id: 'custom-abc',
        label: 'abc',
        familyLabel: 'ABC',
        cssFamily: "'ABC', sans-serif",
        isCustom: true,
      },
    ])?.includes('ABC'),
  );
});

test('PALETTES includes all 8 newly requested palettes with exact swatches and dark/light contrast', () => {
  const expected: Array<[string, string[]]> = [
    ['ys-neutral-green', ['#004c3d', '#ffeaf9']],
    ['inabakumori-3', ['#000000', '#b2b2b2', '#ffffff']],
    ['tyndustre-220422-01', ['#ffffeb', '#323d4f', '#d9243c']],
    ['razz-candy', ['#073467', '#ea6d6d', '#ffbc36']],
    ['simple-mushroom', ['#ffffff', '#afbfd2', '#9e2835']],
    ['strawberry-sundae', ['#f6f2ff', '#ffa6d5', '#e43947']],
    ['plaid', ['#f2eae6', '#0091d9', '#14185c']],
    ['taliwan', ['#f2eef1', '#ffa7bf', '#ec7d9b', '#e64667']],
  ];

  for (const [id, swatches] of expected) {
    const found = PALETTES.find((p) => p.id === id);
    assert.ok(found, `Missing built-in palette: ${id}`);
    assert.deepEqual(found.swatches, swatches);
    assert.equal(found.isCustom, false);
  }
});
