import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIVIDER_STYLE_OPTIONS,
  findNextNonDividerVisiblePos,
  formatDividerLine,
  getDividerPaletteColors,
  isDividerLine,
  parseDividerLine,
} from './divider';
import { PALETTES } from '../data/palettes';

test('parseDividerLine parses plain and styled/colored dividers cleanly', () => {
  assert.deepEqual(parseDividerLine('--'), {
    baseMarker: '--',
    style: 'solid',
  });
  assert.deepEqual(parseDividerLine('---'), {
    baseMarker: '---',
    style: 'solid',
  });
  assert.deepEqual(parseDividerLine('-- <!-- neuron-divider:swirly -->'), {
    baseMarker: '--',
    style: 'swirly',
  });
  assert.deepEqual(parseDividerLine('--- <!-- neuron-divider:zigzag:#F44B7A -->'), {
    baseMarker: '---',
    style: 'zigzag',
    color: '#f44b7a',
  });
  assert.equal(parseDividerLine('-- hello'), null);
  assert.equal(isDividerLine('-- <!-- neuron-divider:dashed:#abc -->'), true);
});

test('formatDividerLine stays plain for default solid uncolored dividers and round-trips styled ones', () => {
  assert.equal(formatDividerLine({ baseMarker: '--', style: 'solid' }), '--');
  const styled = formatDividerLine({
    baseMarker: '--',
    style: 'swirly',
    color: '#38bdf8',
  });
  assert.equal(styled, '-- <!-- neuron-divider:swirly:#38bdf8 -->');
  assert.deepEqual(parseDividerLine(styled), {
    baseMarker: '--',
    style: 'swirly',
    color: '#38bdf8',
  });

  const dashedOnly = formatDividerLine({ baseMarker: '***', style: 'dashed' });
  assert.equal(dashedOnly, '*** <!-- neuron-divider:dashed -->');
  assert.deepEqual(parseDividerLine(dashedOnly), {
    baseMarker: '***',
    style: 'dashed',
  });
});

test('DIVIDER_STYLE_OPTIONS includes solid, dashed, swirly, and zigzag', () => {
  assert.deepEqual(
    DIVIDER_STYLE_OPTIONS.map((o) => o.id),
    ['solid', 'dashed', 'swirly', 'zigzag'],
  );
});

test('getDividerPaletteColors excludes background-invisible colors across built-in palettes', () => {
  for (const palette of PALETTES) {
    const visible = getDividerPaletteColors(palette);
    assert.ok(visible.length >= 2, `${palette.id} should retain visible divider colors`);
    assert.equal(
      visible.some((c) => c.hex.toLowerCase() === palette.bg.toLowerCase()),
      false,
      `${palette.id} must not expose invisible background color`,
    );
  }
});

test('findNextNonDividerVisiblePos skips single, consecutive, leading, and trailing dividers', () => {
  assert.equal(findNextNonDividerVisiblePos(['paragraph', 'divider', 'paragraph'], 0, 1), 2);
  assert.equal(findNextNonDividerVisiblePos(['paragraph', 'divider', 'paragraph'], 2, -1), 0);
  assert.equal(
    findNextNonDividerVisiblePos(['paragraph', 'divider', 'divider', 'heading'], 0, 1),
    3,
  );
  assert.equal(
    findNextNonDividerVisiblePos(['paragraph', 'divider', 'divider', 'heading'], 3, -1),
    0,
  );
  assert.equal(findNextNonDividerVisiblePos(['paragraph', 'divider'], 0, 1), null);
  assert.equal(findNextNonDividerVisiblePos(['divider', 'paragraph'], 1, -1), null);
});

test('removeDividerLineFromLines removes divider cleanly and resolves focus target', async () => {
  const { removeDividerLineFromLines } = await import('./divider');

  assert.deepEqual(
    removeDividerLineFromLines(['above', '-- <!-- neuron-divider:swirly -->', 'below'], 1),
    { nextLines: ['above', 'below'], focusLineIndex: 1 },
  );

  assert.deepEqual(
    removeDividerLineFromLines(['above', '--'], 1),
    { nextLines: ['above'], focusLineIndex: 0 },
  );

  assert.deepEqual(
    removeDividerLineFromLines(['--'], 0),
    { nextLines: [''], focusLineIndex: 0 },
  );

  assert.deepEqual(
    removeDividerLineFromLines(['above', '--', '-- <!-- neuron-divider:zigzag -->', 'below'], 1),
    { nextLines: ['above', '-- <!-- neuron-divider:zigzag -->', 'below'], focusLineIndex: 2 },
  );

  assert.equal(removeDividerLineFromLines(['plain text'], 0), null);
});

