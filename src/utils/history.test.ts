import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractHistoryImageIds,
  getEmptyHistoryStack,
  pushNoteHistory,
  redoNoteHistory,
  undoNoteHistory,
} from './history';

test('push, undo, and redo handle text, color tags, and images cleanly', () => {
  let stack = getEmptyHistoryStack();
  let content = 'hello world';

  // Discrete color change
  const colored = '{color:#f44b7a}hello{/color} world';
  stack = pushNoteHistory(stack, content, colored, { now: 1000, discrete: true });
  content = colored;

  // Add image
  const withImg = `${colored}\n![shot](neuron-img://img-abc)`;
  stack = pushNoteHistory(stack, content, withImg, { now: 2000, discrete: true });
  content = withImg;

  // Remove image
  const withoutImg = colored;
  stack = pushNoteHistory(stack, content, withoutImg, { now: 3000, discrete: true });
  content = withoutImg;

  // Image ID must remain protected in history even after removal from current note!
  const protectedIds = extractHistoryImageIds({ 'note-1': stack });
  assert.equal(protectedIds.has('img-abc'), true);

  // Undo restores the removed image
  const u1 = undoNoteHistory(stack, content, 3100);
  assert.equal(u1.didUndo, true);
  assert.equal(u1.nextContent, withImg);
  stack = u1.nextStack;
  content = u1.nextContent;

  // Undo again reverts image insertion
  const u2 = undoNoteHistory(stack, content, 3200);
  assert.equal(u2.didUndo, true);
  assert.equal(u2.nextContent, colored);
  stack = u2.nextStack;
  content = u2.nextContent;

  // Undo again reverts color change
  const u3 = undoNoteHistory(stack, content, 3300);
  assert.equal(u3.didUndo, true);
  assert.equal(u3.nextContent, 'hello world');
  stack = u3.nextStack;
  content = u3.nextContent;

  // Redo restores color -> image -> removal step by step
  const r1 = redoNoteHistory(stack, content, 3400);
  assert.equal(r1.nextContent, colored);
  const r2 = redoNoteHistory(r1.nextStack, r1.nextContent, 3500);
  assert.equal(r2.nextContent, withImg);
  const r3 = redoNoteHistory(r2.nextStack, r2.nextContent, 3600);
  assert.equal(r3.nextContent, withoutImg);
});

test('coalesces rapid typing within window while isolating discrete changes', () => {
  let stack = getEmptyHistoryStack();
  stack = pushNoteHistory(stack, '', 'a', { now: 1000, coalesceKey: 'type' });
  stack = pushNoteHistory(stack, 'a', 'ab', { now: 1120, coalesceKey: 'type' });
  stack = pushNoteHistory(stack, 'ab', 'abc', { now: 1250, coalesceKey: 'type' });
  assert.equal(stack.past.length, 1);

  // New burst after window creates separate undo step
  stack = pushNoteHistory(stack, 'abc', 'abcd', { now: 2200, coalesceKey: 'type' });
  assert.equal(stack.past.length, 2);

  // Discrete change always creates own step
  stack = pushNoteHistory(stack, 'abcd', '**abcd**', { now: 2210, discrete: true });
  assert.equal(stack.past.length, 3);
});

import {
  formatRevisionTimestamp,
  recordNoteRevision,
  restoreNoteRevision,
} from './history';

test('recordNoteRevision and restoreNoteRevision switch edits without losing any state', () => {
  let revs = recordNoteRevision(
    undefined,
    { content: 'first edit', title: 'Draft' },
    {
      now: 10_000,
      coalesceKey: 'type',
      initialSnapshot: { content: 'initial note', title: 'Draft', timestamp: 9_000 },
    },
  );
  // Preserves initial snapshot + first edit
  assert.equal(revs.length, 2);
  assert.equal(revs[0].content, 'initial note');
  assert.equal(revs[1].content, 'first edit');

  // Edit after coalesce window adds a third revision
  revs = recordNoteRevision(
    revs,
    { content: 'second edit ![pic](neuron-img://img-xyz)', title: 'Draft' },
    { now: 15_000, discrete: true },
  );
  assert.equal(revs.length, 3);

  // Switch back to first edit while unsaved current edit exists -> current edit is preserved!
  const targetId = revs[0].id;
  const switched = restoreNoteRevision(
    revs,
    { content: 'unsaved brand new work', title: 'Draft' },
    targetId,
    20_000,
  );
  assert.equal(switched.restored?.content, 'initial note');
  assert.equal(switched.nextRevisions.length, 4);
  assert.ok(switched.nextRevisions.some((r) => r.content === 'unsaved brand new work'));
});

test('formatRevisionTimestamp honors 12h and 24h formats', () => {
  const ts = new Date(2026, 4, 15, 16, 7, 9).getTime();
  const f12 = formatRevisionTimestamp(ts, { timeFormat: '12h', now: ts + 1000 });
  const f24 = formatRevisionTimestamp(ts, { timeFormat: '24h', now: ts + 1000 });
  assert.ok(f12.includes('4:07') && f12.includes('pm'));
  assert.ok(f24.includes('16:07'));
});

test('recordNoteRevision and restoreNoteRevision preserve note description changes', () => {
  let revs = recordNoteRevision(
    undefined,
    { content: 'body', title: 'T', description: 'new summary' },
    {
      now: 20_000,
      discrete: true,
      initialSnapshot: { content: 'body', title: 'T', description: 'old summary', timestamp: 19_000 },
    },
  );
  assert.equal(revs.length, 2);
  assert.equal(revs[0].description, 'old summary');
  assert.equal(revs[1].description, 'new summary');

  const restored = restoreNoteRevision(
    revs,
    { content: 'body', title: 'T', description: 'latest edit' },
    revs[0].id,
    25_000,
  );
  assert.equal(restored.restored?.description, 'old summary');
  assert.ok(restored.nextRevisions.some((r) => r.description === 'latest edit'));
});

