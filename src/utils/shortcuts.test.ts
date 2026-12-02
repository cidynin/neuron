import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearRawLinePrefix,
  indentRawListLine,
  matchEditorShortcut,
  matchGlobalShortcut,
  outdentRawListLine,
  toggleOrConvertTaskLine,
  type KeyEventLike,
} from './shortcuts';

function keyEv(
  key: string,
  mods: Partial<Omit<KeyEventLike, 'key'>> = {},
): KeyEventLike {
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...mods,
  };
}

test('matchGlobalShortcut resolves menu, search, library, new note, and shortcuts help cleanly', () => {
  assert.equal(matchGlobalShortcut(keyEv(',', { ctrlKey: true })), 'toggle-menu');
  assert.equal(matchGlobalShortcut(keyEv('m', { metaKey: true })), 'toggle-menu');
  assert.equal(matchGlobalShortcut(keyEv('m', { altKey: true })), 'toggle-menu');

  assert.equal(matchGlobalShortcut(keyEv('k', { ctrlKey: true })), 'toggle-search');
  assert.equal(
    matchGlobalShortcut(keyEv('F', { metaKey: true, shiftKey: true })),
    'toggle-search',
  );

  assert.equal(
    matchGlobalShortcut(keyEv('L', { ctrlKey: true, shiftKey: true })),
    'toggle-library',
  );
  assert.equal(matchGlobalShortcut(keyEv('l', { altKey: true })), 'toggle-library');

  assert.equal(matchGlobalShortcut(keyEv('n', { altKey: true })), 'new-note');
  assert.equal(
    matchGlobalShortcut(keyEv('n', { ctrlKey: true, altKey: true })),
    'new-note',
  );
  // Plain Ctrl+N must NOT trigger new-note (browser window shortcut)
  assert.equal(matchGlobalShortcut(keyEv('n', { ctrlKey: true })), null);

  assert.equal(
    matchGlobalShortcut(keyEv('/', { metaKey: true })),
    'toggle-shortcuts-help',
  );

  // Composition must ignore shortcuts
  assert.equal(
    matchGlobalShortcut(keyEv('m', { ctrlKey: true, isComposing: true })),
    null,
  );
});

test('matchEditorShortcut distinguishes Ctrl+K (search) from Ctrl+Shift+K (wikilink) and matches inline formats', () => {
  assert.equal(matchEditorShortcut(keyEv('k', { ctrlKey: true })), null);
  assert.equal(
    matchEditorShortcut(keyEv('K', { ctrlKey: true, shiftKey: true })),
    'inline-wikilink',
  );

  assert.equal(matchEditorShortcut(keyEv('b', { ctrlKey: true })), 'inline-bold');
  assert.equal(matchEditorShortcut(keyEv('I', { metaKey: true })), 'inline-italic');
  assert.equal(matchEditorShortcut(keyEv('u', { ctrlKey: true })), 'inline-underline');
  assert.equal(
    matchEditorShortcut(keyEv('X', { ctrlKey: true, shiftKey: true })),
    'inline-strike',
  );
  assert.equal(
    matchEditorShortcut(keyEv('S', { metaKey: true, shiftKey: true })),
    'inline-strike',
  );
  assert.equal(
    matchEditorShortcut(keyEv('H', { ctrlKey: true, shiftKey: true })),
    'inline-highlight',
  );
  assert.equal(matchEditorShortcut(keyEv('e', { ctrlKey: true })), 'inline-code');
  assert.equal(matchEditorShortcut(keyEv('`', { metaKey: true })), 'inline-code');
  assert.equal(matchEditorShortcut(keyEv('\\', { ctrlKey: true })), 'clear-inline');
});

test('matchEditorShortcut supports headings, lists, quote, task toggle, and list indentation', () => {
  assert.equal(
    matchEditorShortcut(keyEv('1', { ctrlKey: true, altKey: true, code: 'Digit1' })),
    'heading-1',
  );
  assert.equal(
    matchEditorShortcut(keyEv('@', { metaKey: true, shiftKey: true, code: 'Digit2' })),
    'heading-2',
  );
  assert.equal(
    matchEditorShortcut(keyEv('#', { ctrlKey: true, shiftKey: true, code: 'Digit3' })),
    'heading-3',
  );
  assert.equal(
    matchEditorShortcut(keyEv('0', { ctrlKey: true, altKey: true, code: 'Digit0' })),
    'paragraph',
  );
  assert.equal(
    matchEditorShortcut(keyEv('&', { ctrlKey: true, shiftKey: true, code: 'Digit7' })),
    'ordered-list',
  );
  assert.equal(
    matchEditorShortcut(keyEv('*', { ctrlKey: true, shiftKey: true, code: 'Digit8' })),
    'bullet-list',
  );
  assert.equal(
    matchEditorShortcut(keyEv('(', { ctrlKey: true, shiftKey: true, code: 'Digit9' })),
    'task-list',
  );
  assert.equal(
    matchEditorShortcut(keyEv('>', { ctrlKey: true, shiftKey: true, code: 'Period' })),
    'blockquote',
  );
  assert.equal(matchEditorShortcut(keyEv('Enter', { ctrlKey: true })), 'toggle-task');
  assert.equal(matchEditorShortcut(keyEv(']', { ctrlKey: true })), 'indent-list');
  assert.equal(matchEditorShortcut(keyEv('[', { metaKey: true })), 'outdent-list');
});

test('raw-line block helpers clear prefixes, toggle tasks, and indent/outdent list lines', () => {
  assert.equal(clearRawLinePrefix('## section title'), 'section title');
  assert.equal(clearRawLinePrefix('  * nested bullet'), 'nested bullet');
  assert.equal(clearRawLinePrefix('2. ordered item'), 'ordered item');
  assert.equal(clearRawLinePrefix('[x] completed'), 'completed');
  assert.equal(clearRawLinePrefix('> quoted line'), 'quoted line');

  assert.equal(toggleOrConvertTaskLine('buy milk'), '[] buy milk');
  assert.equal(toggleOrConvertTaskLine('[] buy milk'), '[x] buy milk');
  assert.equal(toggleOrConvertTaskLine('[x] buy milk'), '[ ] buy milk');
  assert.equal(toggleOrConvertTaskLine('* buy milk'), '[] buy milk');

  assert.equal(indentRawListLine('* item'), '  * item');
  assert.equal(indentRawListLine('plain line'), null);
  assert.equal(outdentRawListLine('  * item'), '* item');
  assert.equal(outdentRawListLine('* item'), null);
});
