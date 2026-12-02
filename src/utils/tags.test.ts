import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectAllTagsWithCounts,
  extractTagsFromContent,
  findInlineHashTagMatch,
  formatTagMarkdown,
  normalizeTagText,
  parseTagSearchQuery,
} from './tags';
import { createNote } from './notes';

test('normalizeTagText and formatTagMarkdown preserve multi-word tags with spaces', () => {
  assert.equal(normalizeTagText('  machine   learning  '), 'machine learning');
  assert.equal(normalizeTagText('#calculus notes'), 'calculus notes');
  assert.equal(formatTagMarkdown('  physics   101 '), '#[physics 101]');
  assert.equal(formatTagMarkdown('   '), '');
});

test('findInlineHashTagMatch matches #tag with spaces while preserving line-start # headings', () => {
  // Line-start "# " heading must NOT trigger tag popup
  assert.equal(findInlineHashTagMatch('# '), null);
  assert.equal(findInlineHashTagMatch('# heading'), null);

  // Typing # + word (even with spaces) triggers inline tag match
  assert.deepEqual(findInlineHashTagMatch('#ideas'), {
    hashStart: 0,
    query: 'ideas',
    bracketed: false,
  });
  assert.deepEqual(findInlineHashTagMatch('Study #machine learning'), {
    hashStart: 6,
    query: 'machine learning',
    bracketed: false,
  });
  assert.deepEqual(findInlineHashTagMatch('Note #[deep work'), {
    hashStart: 5,
    query: 'deep work',
    bracketed: true,
  });
  // Mid-word # does not falsely trigger
  assert.equal(findInlineHashTagMatch('foo#bar'), null);
});

test('extractTagsFromContent extracts tags with spaces and bare #tags while ignoring headings/code/latex/pixel', () => {
  const content = [
    '# Heading Title',
    'Studying #[linear algebra] and #[Machine Learning] and #obsidian',
    'Duplicate #[machine learning] and `# [ignored code]` and `#skip`',
    'Math $f(#[ignored])$ and https://example.com/#frag',
    ':::pixel 16',
    'p:#ff0000',
    'd:256.',
    ':::',
    'Final #[to do list]',
  ].join('\n');

  const tags = extractTagsFromContent(content);
  assert.deepEqual(tags, [
    'linear algebra',
    'Machine Learning',
    'obsidian',
    'to do list',
  ]);
});

test('collectAllTagsWithCounts aggregates across unlocked active notes only', () => {
  const n1 = createNote('Notes #[calculus notes] #[physics]', 100, 'n1');
  const n2 = createNote('Homework #[calculus notes]', 200, 'n2');
  const trashed = { ...createNote('#[old tag]', 300, 'n3'), deletedAt: 400 };
  const locked = {
    ...createNote('#[secret tag]', 500, 'n4'),
    passwordHash: 'h',
    passwordSalt: 's',
  };

  const lockedResult = collectAllTagsWithCounts([n1, n2, trashed, locked], new Set());
  assert.deepEqual(
    lockedResult.map((t) => ({ tag: t.tag, count: t.count })),
    [
      { tag: 'calculus notes', count: 2 },
      { tag: 'physics', count: 1 },
    ],
  );

  const unlockedResult = collectAllTagsWithCounts(
    [n1, n2, trashed, locked],
    new Set(['n4']),
  );
  assert.ok(unlockedResult.some((t) => t.tag === 'secret tag' && t.count === 1));
});

test('parseTagSearchQuery handles #tag with spaces and #[tag] forms', () => {
  assert.equal(parseTagSearchQuery('#machine learning'), 'machine learning');
  assert.equal(parseTagSearchQuery('#[to do list]'), 'to do list');
  assert.equal(parseTagSearchQuery('#'), '');
  assert.equal(parseTagSearchQuery('regular search'), null);
});

import { getNoteTags, rankTagSuggestions } from './tags';

test('getNoteTags merges explicit note.tags and inline content #tags deduplicated', () => {
  const note = {
    ...createNote('Exploring #[Deep Work] and #focus', 100, 't1'),
    tags: ['Project Alpha', 'deep work'],
  };
  assert.deepEqual(getNoteTags(note), ['Project Alpha', 'deep work', 'focus']);

  const summary = collectAllTagsWithCounts([note], new Set());
  assert.ok(summary.some((s) => s.normalized === 'project alpha' && s.count === 1));
  assert.ok(summary.some((s) => s.normalized === 'focus' && s.count === 1));
});

test('rankTagSuggestions prioritizes nearest-spelling & prefix tags with ghost suffixes', () => {
  const existing = ['this is cool', 'this is nice', 'design', 'calculus'];

  // Prefix match: puts matching tags first with ghostSuffix for shadowy completion preview
  const prefix = rankTagSuggestions('th', existing);
  assert.equal(prefix[0].tag, 'this is cool');
  assert.equal(prefix[0].isNew, false);
  assert.equal(prefix[0].matchKind, 'prefix');
  assert.equal(prefix[0].ghostSuffix, 'is is cool');
  assert.equal(prefix[1].tag, 'this is nice');
  assert.equal(prefix[prefix.length - 1].isNew, true);
  assert.equal(prefix[prefix.length - 1].tag, 'th');

  // Nearest-spelling / fuzzy typo match: `#desing` -> `design` first, `#thsi is col` -> `this is cool`
  const typo1 = rankTagSuggestions('desing', existing);
  assert.equal(typo1[0].tag, 'design');
  assert.equal(typo1[0].matchKind, 'fuzzy');
  assert.equal(typo1[0].isNew, false);

  const typo2 = rankTagSuggestions('thsi is col', existing);
  assert.equal(typo2[0].tag, 'this is cool');
  assert.equal(typo2[0].matchKind, 'fuzzy');

  // Single-char mid-word substring (`#s`) keeps `s` as first option while offering similar tags below
  const singleChar = rankTagSuggestions('s', ['this is cool', 'this is nice']);
  assert.equal(singleChar[0].tag, 's');
  assert.equal(singleChar[0].isNew, true);
  assert.ok(singleChar.some((item) => item.tag === 'this is cool'));
  assert.ok(singleChar.some((item) => item.tag === 'this is nice'));

  // Exact match suppresses duplicate `create` row
  const exact = rankTagSuggestions('Design', existing);
  assert.equal(exact[0].tag, 'design');
  assert.equal(exact[0].matchKind, 'exact');
  assert.ok(!exact.some((item) => item.isNew));

  // Unrelated tag returns only `create` row
  const unrelated = rankTagSuggestions('quantum', existing);
  assert.deepEqual(unrelated, [
    { tag: 'quantum', isNew: true, matchKind: 'new', ghostSuffix: '' },
  ]);
});

