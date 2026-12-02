import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LATEX_COMMANDS,
  LATEX_SLOT_TEMPLATES,
  LATEX_SYMBOL_GROUPS,
  detectAutoFractionAtCaret,
  findLatexCommandMatch,
  formatLatexMarkdown,
  getLatexSlotTemplate,
  parseLatexToSlotEditorState,
  renderLatexToHtml,
  searchLatexCommands,
  stripLatexForPlainDisplay,
} from './latex';

test('renderLatexToHtml produces KaTeX HTML for inline and display math without throwing', () => {
  const inline = renderLatexToHtml('\\frac{a}{b} + \\sqrt{x}', false);
  assert.equal(inline.ok, true);
  assert.ok(inline.html.includes('katex'));

  const display = renderLatexToHtml('\\sum_{i=1}^{n} i^2', true);
  assert.equal(display.ok, true);
  assert.ok(display.html.includes('katex-display'));

  const empty = renderLatexToHtml('   ');
  assert.equal(empty.ok, false);
  assert.equal(empty.html, '');

  const malformed = renderLatexToHtml('\\frac{a');
  assert.equal(malformed.ok, true);
  assert.ok(malformed.html.length > 0);
});

test('formatLatexMarkdown and stripLatexForPlainDisplay produce clean markdown and search text', () => {
  assert.equal(formatLatexMarkdown('x^2 + y^2', false), '$x^2 + y^2$');
  assert.equal(formatLatexMarkdown('\\int_0^1 x dx', true), '$$\\int_0^1 x dx$$');
  assert.equal(formatLatexMarkdown('  '), '');

  assert.equal(
    stripLatexForPlainDisplay('\\frac{a}{b} \\times \\pi \\le \\infty'),
    '(a)/(b) × π ≤ ∞',
  );
  assert.ok(LATEX_SYMBOL_GROUPS.length >= 8);
  assert.ok(LATEX_COMMANDS.length >= 90);
});

test('findLatexCommandMatch and searchLatexCommands detect /times, \\frac, and skip URLs and /image', () => {
  assert.deepEqual(findLatexCommandMatch('/times'), {
    start: 0,
    prefix: '/',
    query: 'times',
  });
  assert.deepEqual(findLatexCommandMatch('calculate 3 \\times'), {
    start: 12,
    prefix: '\\',
    query: 'times',
  });
  assert.equal(findLatexCommandMatch('/image'), null);
  assert.equal(findLatexCommandMatch('https://example.com/times'), null);
  assert.equal(findLatexCommandMatch('2/4'), null);

  const timesResults = searchLatexCommands('times');
  assert.equal(timesResults[0]?.command, 'times');
  assert.equal(timesResults[0]?.tex, '\\times');

  const fracResults = searchLatexCommands('frac');
  assert.equal(fracResults[0]?.templateId, 'frac');
});

test('detectAutoFractionAtCaret converts 2/4 and x/2 while ignoring yes/no, dates, and URLs', () => {
  const f1 = detectAutoFractionAtCaret('2/4 ');
  assert.ok(f1);
  assert.equal(f1.numerator, '2');
  assert.equal(f1.denominator, '4');
  assert.equal(f1.tex, '\\frac{2}{4}');
  assert.equal(f1.delimiter, ' ');

  const f2 = detectAutoFractionAtCaret('area = a/b ');
  assert.ok(f2);
  assert.equal(f2.tex, '\\frac{a}{b}');

  const f3 = detectAutoFractionAtCaret('(x+1)/2 ');
  assert.ok(f3);
  assert.equal(f3.tex, '\\frac{(x+1)}{2}');

  // Prose & dates & URLs must NOT auto-convert
  assert.equal(detectAutoFractionAtCaret('yes/no '), null);
  assert.equal(detectAutoFractionAtCaret('and/or '), null);
  assert.equal(detectAutoFractionAtCaret('11/26/2026 '), null);
  assert.equal(detectAutoFractionAtCaret('https://a.com/2/4 '), null);
});

test('interactive visual slot templates build and round-trip parse cleanly', () => {
  const fracTpl = getLatexSlotTemplate('frac');
  assert.ok(fracTpl);
  assert.equal(fracTpl.buildTex({ num: '2', den: '4' }), '\\frac{2}{4}');

  const parsedFrac = parseLatexToSlotEditorState('\\frac{2}{4}');
  assert.deepEqual(parsedFrac, {
    templateId: 'frac',
    values: { num: '2', den: '4' },
  });

  const parsedRoot = parseLatexToSlotEditorState('\\sqrt[3]{27}');
  assert.deepEqual(parsedRoot, {
    templateId: 'nthroot',
    values: { idx: '3', rad: '27' },
  });

  const parsedInt = parseLatexToSlotEditorState('\\int_{0}^{1} x^2');
  assert.deepEqual(parsedInt, {
    templateId: 'int',
    values: { lower: '0', upper: '1', body: 'x^2' },
  });

  assert.ok(LATEX_SLOT_TEMPLATES.length >= 12);
});
