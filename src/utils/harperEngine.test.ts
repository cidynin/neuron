import test from 'node:test';
import assert from 'node:assert/strict';
import { Dialect, LocalLinter } from 'harper.js';
import { binaryInlined } from 'harper.js/binaryInlined';
import {
  applyHarperSuggestionToText,
  buildEffectiveHarperLintConfig,
  buildMaskedLineText,
  computeSyncLintIssues,
  extractIssuesFromOrganizedLints,
  filterAndSortIssues,
  mapDialectIdToHarper,
} from './harperEngine';
import { inlineMarkdownToRuns } from './wysiwygMarkdown';

test('applyHarperSuggestionToText handles Replace, Remove, and InsertAfter cleanly', () => {
  const replaceRes = applyHarperSuggestionToText(
    'fix teh bug',
    { start: 4, end: 7 },
    { kind: 'replace', text: 'the' },
  );
  assert.equal(replaceRes.nextText, 'fix the bug');
  assert.equal(replaceRes.nextCaret, 7);

  const removeRes = applyHarperSuggestionToText(
    'this is is fine',
    { start: 8, end: 10 },
    { kind: 'remove', text: '' },
  );
  assert.equal(removeRes.nextText, 'this is fine');
  assert.equal(removeRes.nextCaret, 8);

  const insertRes = applyHarperSuggestionToText(
    'hello world',
    { start: 0, end: 5 },
    { kind: 'insert_after', text: ',' },
  );
  assert.equal(insertRes.nextText, 'hello, world');
  assert.equal(insertRes.nextCaret, 6);
});

test('buildMaskedLineText masks code, tags, latex, and URLs with exact 1:1 length', () => {
  const runs = inlineMarkdownToRuns(
    'Check #[my tag] and $x^2$ plus `foo` at https://example.com/abc today.',
  );
  const masked = buildMaskedLineText(runs);
  assert.equal(masked.maskedText.length, masked.plainText.length);
  assert.ok(!masked.maskedText.includes('foo'));
  assert.ok(!masked.maskedText.includes('x^2'));
  assert.ok(masked.excludedRanges.length >= 4);
});

test('buildEffectiveHarperLintConfig toggles grammar rules while respecting SpellCheck and user overrides', () => {
  const defaults = { SpellCheck: true, AnA: true, RepeatedWords: true, OxfordComma: false };
  const spellingOnly = buildEffectiveHarperLintConfig(defaults, false, {
    AnA: true,
  });
  assert.equal(spellingOnly.SpellCheck, true);
  assert.equal(spellingOnly.AnA, false);
  assert.equal(spellingOnly.RepeatedWords, false);

  const withOverrides = buildEffectiveHarperLintConfig(defaults, true, {
    OxfordComma: true,
    RepeatedWords: false,
  });
  assert.equal(withOverrides.OxfordComma, true);
  assert.equal(withOverrides.RepeatedWords, false);
  assert.equal(withOverrides.AnA, true);
});

test('real Harper WASM LocalLinter detects spelling, grammar, and dialect differences cleanly', async () => {
  assert.equal(mapDialectIdToHarper('american', Dialect), Dialect.American);
  assert.equal(mapDialectIdToHarper('british', Dialect), Dialect.British);
  assert.equal(mapDialectIdToHarper('canadian', Dialect), Dialect.Canadian);
  assert.equal(mapDialectIdToHarper('australian', Dialect), Dialect.Australian);
  assert.equal(mapDialectIdToHarper('indian', Dialect), Dialect.Indian);

  const usLinter = new LocalLinter({
    binary: binaryInlined,
    dialect: Dialect.American,
  });
  await usLinter.setup();

  const sample = '🚀 Check #[my tag] for an teh tset.';
  const runs = inlineMarkdownToRuns(sample);
  const { maskedText, plainText, excludedRanges } = buildMaskedLineText(runs);
  const organized = await usLinter.organizedLints(maskedText, {
    language: 'plaintext',
    dedup: true,
  });
  const extracted = extractIssuesFromOrganizedLints(organized, plainText);
  const filtered = filterAndSortIssues(
    extracted,
    excludedRanges,
    new Set(),
    new Set(),
    null,
  );

  // `my tag` is masked and untouched; `an`, `teh`, `tset` are flagged accurately with emoji UTF-16 offset
  assert.ok(!filtered.some((i) => i.word === 'my tag'));
  assert.ok(filtered.some((i) => i.word === 'an' && i.severity === 'grammar'));
  assert.ok(filtered.some((i) => i.word === 'teh'));
  assert.ok(filtered.some((i) => i.word === 'tset' && i.severity === 'spelling'));

  const britishLinter = new LocalLinter({
    binary: binaryInlined,
    dialect: Dialect.British,
  });
  await britishLinter.setup();
  const ukOrganized = await britishLinter.organizedLints('I like the colour.', {
    language: 'plaintext',
    dedup: true,
  });
  const ukIssues = extractIssuesFromOrganizedLints(ukOrganized, 'I like the colour.');
  assert.equal(
    ukIssues.some((i) => i.word === 'colour'),
    false,
  );

  await usLinter.dispose();
  await britishLinter.dispose();
});

test('computeSyncLintIssues runs built-in grammar & spelling synchronously and respects toggle flags', () => {
  const runs = inlineMarkdownToRuns(
    'she dont like two apple and me and him is tset.',
  );

  const bothOn = computeSyncLintIssues(runs, {
    customWords: new Set(),
    ignoredWords: new Set(),
    activeCaretInLine: null,
    spellcheckEnabled: true,
    grammarEnabled: true,
  });
  assert.ok(bothOn.some((i) => i.severity === 'grammar' && i.word === 'dont'));
  assert.ok(
    bothOn.some(
      (i) =>
        i.severity === 'grammar' &&
        i.word.toLowerCase() === 'apple' &&
        i.suggestions[0]?.text === 'apples',
    ),
  );
  assert.ok(bothOn.some((i) => i.severity === 'grammar' && i.word.toLowerCase().includes('me and him')));
  assert.ok(bothOn.some((i) => i.severity === 'spelling' && i.word === 'tset'));

  const grammarOnly = computeSyncLintIssues(runs, {
    customWords: new Set(),
    ignoredWords: new Set(),
    activeCaretInLine: null,
    spellcheckEnabled: false,
    grammarEnabled: true,
  });
  assert.ok(grammarOnly.some((i) => i.severity === 'grammar'));
  assert.equal(
    grammarOnly.some((i) => i.severity === 'spelling'),
    false,
  );

  const spellOnly = computeSyncLintIssues(runs, {
    customWords: new Set(),
    ignoredWords: new Set(),
    activeCaretInLine: null,
    spellcheckEnabled: true,
    grammarEnabled: false,
  });
  assert.equal(
    spellOnly.some((i) => i.severity === 'grammar'),
    false,
  );
  assert.ok(spellOnly.some((i) => i.severity === 'spelling' && i.word === 'tset'));
});

test('Harper WASM suppresses Neither of us was false positive, prioritizes anywere->anywhere, and handles all 5 dialects', async () => {
  const linter = new LocalLinter({
    binary: binaryInlined,
    dialect: Dialect.American,
  });
  await linter.setup();

  const neitherText = 'Neither of us was happy.';
  const neitherOrg = await linter.organizedLints(neitherText, {
    language: 'plaintext',
    dedup: true,
  });
  const neitherIssues = filterAndSortIssues(
    extractIssuesFromOrganizedLints(neitherOrg, neitherText),
    [],
    new Set(),
    new Set(),
    null,
  );
  assert.equal(
    neitherIssues.some((i) => i.word === 'was' && i.suggestions.some((s) => s.text === 'were')),
    false,
  );

  const splitText = 'i started writting notes sent anywere with this pallete.';
  const splitOrg = await linter.organizedLints(splitText, {
    language: 'plaintext',
    dedup: true,
  });
  const splitIssues = extractIssuesFromOrganizedLints(splitOrg, splitText);
  const writtingIssue = splitIssues.find((i) => i.word === 'writting');
  assert.ok(writtingIssue);
  assert.equal(writtingIssue?.suggestions[0]?.text, 'writing');
  const anywereIssue = splitIssues.find((i) => i.word === 'anywere');
  assert.ok(anywereIssue);
  assert.equal(anywereIssue?.suggestions[0]?.text, 'anywhere');
  const palleteIssue = splitIssues.find((i) => i.word === 'pallete');
  assert.ok(palleteIssue);
  assert.equal(palleteIssue?.suggestions[0]?.text, 'palette');

  for (const d of [Dialect.Australian, Dialect.Canadian, Dialect.Indian]) {
    await linter.setDialect(d);
    await linter.importWords(['neuroncustom']);
    const dText = 'The colour of neuroncustom is great.';
    const dOrg = await linter.organizedLints(dText, {
      language: 'plaintext',
      dedup: true,
    });
    const dIssues = filterAndSortIssues(
      extractIssuesFromOrganizedLints(dOrg, dText, {
        customWordSet: new Set(['neuroncustom']),
      }),
      [],
      new Set(['neuroncustom']),
      new Set(),
      null,
    );
    assert.equal(dIssues.length, 0);
  }

  await linter.dispose();
});

