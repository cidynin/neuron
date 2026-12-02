import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addBoxColumn,
  addBoxColumnMeta,
  addBoxRow,
  createDefaultBoxRows,
  DEFAULT_BOX_COL_WIDTH,
  MAX_BOX_COL_WIDTH,
  MIN_BOX_COL_WIDTH,
  moveBoxColumn,
  moveBoxColumnMeta,
  moveBoxRow,
  parseDocumentBlocks,
  removeBoxColumn,
  removeBoxColumnMeta,
  removeBoxRow,
  resizeBoxColumnWidths,
  serializeBoxRows,
  toggleBoxColumnBlur,
} from './tableBox';

test('serializeBoxRows and parseDocumentBlocks round-trip 2x2 and custom boxes cleanly', () => {
  const initial = createDefaultBoxRows(2, 2);
  initial[0][0] = 'sd';
  initial[1][1] = 'hello | world';

  const md = `intro line\n${serializeBoxRows(initial)}\noutro line`;
  const blocks = parseDocumentBlocks(md);

  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, 'line');
  assert.equal(blocks[1].type, 'box');
  if (blocks[1].type === 'box') {
    assert.equal(blocks[1].rows.length, 2);
    assert.equal(blocks[1].rows[0].length, 2);
    assert.equal(blocks[1].rows[0][0], 'sd');
    assert.equal(blocks[1].rows[1][1], 'hello | world');
  }
  assert.equal(blocks[2].type, 'line');
});

test('table box cells preserve leading, trailing, multiple, and single-space strings', () => {
  const rows = [
    ['hello world ', '  leading'],
    [' ', '  two   spaces  '],
  ];
  const md = serializeBoxRows(rows);
  const blocks = parseDocumentBlocks(md);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'box');
  if (blocks[0].type === 'box') {
    assert.deepEqual(blocks[0].rows, rows);
  }

  const empty = createDefaultBoxRows(2, 2);
  const emptyBlocks = parseDocumentBlocks(serializeBoxRows(empty));
  assert.equal(emptyBlocks[0].type, 'box');
  if (emptyBlocks[0].type === 'box') {
    assert.deepEqual(emptyBlocks[0].rows, empty);
  }
});

test('addBoxRow and addBoxColumn both expand unboundedly and round-trip cleanly', () => {
  let rows = createDefaultBoxRows(2, 2);
  for (let i = 0; i < 15; i++) {
    rows = addBoxRow(rows);
  }
  assert.equal(rows.length, 17);

  for (let i = 0; i < 12; i++) {
    rows = addBoxColumn(rows);
  }
  assert.equal(rows[0].length, 14);

  const md = serializeBoxRows(rows);
  const blocks = parseDocumentBlocks(md);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'box');
  if (blocks[0].type === 'box') {
    assert.equal(blocks[0].rows.length, 17);
    assert.equal(blocks[0].rows[0].length, 14);
  }
});

test('moveBoxColumn, moveBoxRow, removeBoxRow, and removeBoxColumn preserve structure', () => {
  const rows = [
    ['sd', 'b1', 'c1'],
    ['a2', 'b2', 'c2'],
  ];
  const movedCol = moveBoxColumn(rows, 0, 1);
  assert.deepEqual(movedCol, [
    ['b1', 'sd', 'c1'],
    ['b2', 'a2', 'c2'],
  ]);

  const movedRow = moveBoxRow(movedCol, 0, 1);
  assert.deepEqual(movedRow, [
    ['b2', 'a2', 'c2'],
    ['b1', 'sd', 'c1'],
  ]);

  const removedCol = removeBoxColumn(movedRow, 1);
  assert.deepEqual(removedCol, [
    ['b2', 'c2'],
    ['b1', 'c1'],
  ]);

  const removedRow = removeBoxRow(removedCol, 0);
  assert.deepEqual(removedRow, [['b1', 'c1']]);
  // Never removes below 1x1
  assert.deepEqual(removeBoxRow(removedRow, 0), [['b1', 'c1']]);
  assert.deepEqual(removeBoxColumn(removedRow, 0), [['c1']]);
});

test('box colWidths and blurredCols serialize, parse, clamp, and omit metadata for plain boxes', () => {
  const plainMd = serializeBoxRows(createDefaultBoxRows(2, 2), {
    colWidths: [DEFAULT_BOX_COL_WIDTH, DEFAULT_BOX_COL_WIDTH],
    blurredCols: [],
  });
  assert.equal(plainMd.includes('neuron-box:'), false);

  const widths = resizeBoxColumnWidths(
    resizeBoxColumnWidths(undefined, 3, 0, 260),
    3,
    2,
    9999,
  );
  assert.deepEqual(widths, [260, DEFAULT_BOX_COL_WIDTH, MAX_BOX_COL_WIDTH]);

  const clampedSmall = resizeBoxColumnWidths(widths, 3, 1, 10);
  assert.equal(clampedSmall[1], MIN_BOX_COL_WIDTH);

  let blurred = toggleBoxColumnBlur(undefined, 3, 0);
  blurred = toggleBoxColumnBlur(blurred, 3, 2);
  assert.deepEqual(blurred, [0, 2]);
  blurred = toggleBoxColumnBlur(blurred, 3, 2);
  assert.deepEqual(blurred, [0]);

  const rows = [
    ['Secret', 'Public', 'Notes'],
    ['1234', 'ok', 'hi'],
  ];
  const serialized = `above\n${serializeBoxRows(rows, { colWidths: widths, blurredCols: blurred })}\nbelow`;
  const blocks = parseDocumentBlocks(serialized);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[1].type, 'box');
  if (blocks[1].type === 'box') {
    assert.deepEqual(blocks[1].colWidths, [260, DEFAULT_BOX_COL_WIDTH, MAX_BOX_COL_WIDTH]);
    assert.deepEqual(blocks[1].blurredCols, [0]);
  }

  // Malformed JSON comment is consumed cleanly without crashing
  const broken = ['| A | B |', '| --- | --- |', '| 1 | 2 |', '<!-- neuron-box: {bad json} -->', 'after'].join('\n');
  const parsedBroken = parseDocumentBlocks(broken);
  assert.equal(parsedBroken.length, 2);
  assert.equal(parsedBroken[0].type, 'box');
  assert.equal(parsedBroken[1].type, 'line');
});

test('moveBoxColumnMeta, addBoxColumnMeta, and removeBoxColumnMeta shift widths and blurred columns accurately', () => {
  const meta = {
    colWidths: [240, 120, 320],
    blurredCols: [0, 2],
  };

  const moved = moveBoxColumnMeta(meta, 3, 0, 2);
  assert.deepEqual(moved.colWidths, [120, 320, 240]);
  assert.deepEqual(moved.blurredCols, [1, 2]);

  const added = addBoxColumnMeta(moved, 3);
  assert.deepEqual(added.colWidths, [120, 320, 240, DEFAULT_BOX_COL_WIDTH]);
  assert.deepEqual(added.blurredCols, [1, 2]);

  const removed = removeBoxColumnMeta(added, 4, 1);
  assert.deepEqual(removed.colWidths, [120, 240, DEFAULT_BOX_COL_WIDTH]);
  assert.deepEqual(removed.blurredCols, [1]);
});

test('parseDocumentBlocks detects standalone inline image blocks between paragraphs', () => {
  const content = 'above paragraph\n![my pic](neuron-img://abc123)\nbelow paragraph';
  const blocks = parseDocumentBlocks(content);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, 'line');
  assert.equal(blocks[1].type, 'image');
  if (blocks[1].type === 'image') {
    assert.equal(blocks[1].alt, 'my pic');
    assert.equal(blocks[1].imageId, 'abc123');
  }
  assert.equal(blocks[2].type, 'line');
});

test('parseDocumentBlocks detects pixel canvas blocks between paragraphs', () => {
  const content = [
    'sketch above',
    ':::pixel 32',
    'p:#ff0000',
    'd:10.;0;1013.',
    ':::',
    'notes below',
  ].join('\n');
  const blocks = parseDocumentBlocks(content);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, 'line');
  assert.equal(blocks[1].type, 'pixel');
  if (blocks[1].type === 'pixel') {
    assert.equal(blocks[1].pixelData.size, 32);
    assert.equal(blocks[1].pixelData.pixels[10], '#ff0000');
  }
  assert.equal(blocks[2].type, 'line');
});

test('parseDocumentBlocks detects album blocks between paragraphs', () => {
  const content = [
    'above album',
    ':::album',
    '![first.png](neuron-img://img1)',
    '![second.png](neuron-img://img2)',
    ':::',
    'below album',
  ].join('\n');
  const blocks = parseDocumentBlocks(content);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, 'line');
  assert.equal(blocks[1].type, 'album');
  if (blocks[1].type === 'album') {
    assert.deepEqual(blocks[1].items, [
      { alt: 'first.png', imageId: 'img1' },
      { alt: 'second.png', imageId: 'img2' },
    ]);
  }
  assert.equal(blocks[2].type, 'line');
});
