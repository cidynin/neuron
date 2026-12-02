export interface KeyEventLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
}

export type GlobalShortcutAction =
  | 'toggle-menu'
  | 'toggle-search'
  | 'toggle-library'
  | 'new-note'
  | 'toggle-shortcuts-help';

export type EditorShortcutAction =
  | 'select-all'
  | 'inline-bold'
  | 'inline-italic'
  | 'inline-underline'
  | 'inline-strike'
  | 'inline-highlight'
  | 'inline-code'
  | 'inline-wikilink'
  | 'clear-inline'
  | 'heading-1'
  | 'heading-2'
  | 'heading-3'
  | 'paragraph'
  | 'ordered-list'
  | 'bullet-list'
  | 'task-list'
  | 'blockquote'
  | 'toggle-task'
  | 'indent-list'
  | 'outdent-list';

function isModOnly(e: KeyEventLike): boolean {
  return (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
}

function isModShiftOnly(e: KeyEventLike): boolean {
  return (e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey;
}

function isModAltOnly(e: KeyEventLike): boolean {
  return (e.metaKey || e.ctrlKey) && e.altKey && !e.shiftKey;
}

function isAltOnly(e: KeyEventLike): boolean {
  return e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey;
}

function isKey(e: KeyEventLike, char: string, code: string): boolean {
  return e.key.toLowerCase() === char || e.code === code;
}

export function matchGlobalShortcut(e: KeyEventLike): GlobalShortcutAction | null {
  if (e.isComposing) return null;

  // Toggle Menu: Cmd/Ctrl + , OR Cmd/Ctrl + M OR Alt + M
  if (isModOnly(e) && (e.key === ',' || e.code === 'Comma')) {
    return 'toggle-menu';
  }
  if (isModOnly(e) && isKey(e, 'm', 'KeyM')) {
    return 'toggle-menu';
  }
  if (isAltOnly(e) && isKey(e, 'm', 'KeyM')) {
    return 'toggle-menu';
  }

  // Spotlight Universal Search: Cmd/Ctrl + K OR Cmd/Ctrl + Shift + F
  if (isModOnly(e) && isKey(e, 'k', 'KeyK')) {
    return 'toggle-search';
  }
  if (isModShiftOnly(e) && isKey(e, 'f', 'KeyF')) {
    return 'toggle-search';
  }

  // Open / Toggle Library: Cmd/Ctrl + Shift + L OR Alt + L
  if (isModShiftOnly(e) && isKey(e, 'l', 'KeyL')) {
    return 'toggle-library';
  }
  if (isAltOnly(e) && isKey(e, 'l', 'KeyL')) {
    return 'toggle-library';
  }

  // New Note (avoids browser-reserved Ctrl+N): Alt + N OR Cmd/Ctrl + Alt + N
  if ((isAltOnly(e) || isModAltOnly(e)) && isKey(e, 'n', 'KeyN')) {
    return 'new-note';
  }

  // Open Menu Shortcuts Reference: Cmd/Ctrl + /
  if (isModOnly(e) && (e.key === '/' || e.code === 'Slash')) {
    return 'toggle-shortcuts-help';
  }

  return null;
}

export function matchEditorShortcut(e: KeyEventLike): EditorShortcutAction | null {
  if (e.isComposing) return null;
  if (!(e.metaKey || e.ctrlKey)) return null;

  const lower = e.key.toLowerCase();

  // Single-modifier Cmd/Ctrl shortcuts (no Alt, no Shift)
  if (isModOnly(e)) {
    if (isKey(e, 'a', 'KeyA')) return 'select-all';
    if (isKey(e, 'b', 'KeyB')) return 'inline-bold';
    if (isKey(e, 'i', 'KeyI')) return 'inline-italic';
    if (isKey(e, 'u', 'KeyU')) return 'inline-underline';
    if (isKey(e, 'e', 'KeyE')) return 'inline-code';
    if (e.key === '`' || e.code === 'Backquote') return 'inline-code';
    if (e.key === '\\' || e.code === 'Backslash') return 'clear-inline';
    if (e.key === 'Enter' || e.code === 'Enter') return 'toggle-task';
    if (e.key === ']' || e.code === 'BracketRight') return 'indent-list';
    if (e.key === '[' || e.code === 'BracketLeft') return 'outdent-list';
    return null;
  }

  // Cmd/Ctrl + Shift shortcuts (no Alt)
  if (isModShiftOnly(e)) {
    if (isKey(e, 'x', 'KeyX') || isKey(e, 's', 'KeyS')) return 'inline-strike';
    if (isKey(e, 'h', 'KeyH')) return 'inline-highlight';
    if (isKey(e, 'k', 'KeyK')) return 'inline-wikilink';

    if (e.code === 'Digit1' || lower === '1' || e.key === '!') return 'heading-1';
    if (e.code === 'Digit2' || lower === '2' || e.key === '@') return 'heading-2';
    if (e.code === 'Digit3' || lower === '3' || e.key === '#') return 'heading-3';
    if (e.code === 'Digit0' || lower === '0' || e.key === ')') return 'paragraph';

    if (e.code === 'Digit7' || lower === '7' || e.key === '&') return 'ordered-list';
    if (e.code === 'Digit8' || lower === '8' || e.key === '*') return 'bullet-list';
    if (e.code === 'Digit9' || lower === '9' || e.key === '(') return 'task-list';

    if (e.key === '>' || e.key === '.' || e.code === 'Period') return 'blockquote';
    return null;
  }

  // Cmd/Ctrl + Alt shortcuts (no Shift): standard Google Docs / Notion heading bindings
  if (isModAltOnly(e)) {
    if (e.code === 'Digit1' || lower === '1') return 'heading-1';
    if (e.code === 'Digit2' || lower === '2') return 'heading-2';
    if (e.code === 'Digit3' || lower === '3') return 'heading-3';
    if (e.code === 'Digit0' || lower === '0') return 'paragraph';
    return null;
  }

  return null;
}

const LINE_PREFIX_RE =
  /^(?:#{1,6}\s+|(?:\s*(?:(?:[-*+]\s+)?\[[ xX]?\]\s+|[*-+]\s+|\d+\.\s+|>\s?)))/;

export function clearRawLinePrefix(rawLine: string): string {
  return rawLine.replace(LINE_PREFIX_RE, '');
}

export function toggleOrConvertTaskLine(rawLine: string): string {
  const existingTask = rawLine.match(/^(\s*(?:[-*+]\s+)?\[)([ xX]?)(\]\s+.*)$/);
  if (existingTask) {
    const nextMark = existingTask[2].toLowerCase() === 'x' ? ' ' : 'x';
    return existingTask[1] + nextMark + existingTask[3];
  }
  const body = clearRawLinePrefix(rawLine);
  return `[] ${body}`;
}

export function indentRawListLine(rawLine: string): string | null {
  if (!/^\s*(?:(?:[-*+]\s+)?\[[ xX]?\]\s+|[*-+]\s+|\d+\.\s+)/.test(rawLine)) {
    return null;
  }
  return `  ${rawLine}`;
}

export function outdentRawListLine(rawLine: string): string | null {
  if (!/^\s*(?:(?:[-*+]\s+)?\[[ xX]?\]\s+|[*-+]\s+|\d+\.\s+)/.test(rawLine)) {
    return null;
  }
  if (!rawLine.startsWith('  ')) {
    return null;
  }
  return rawLine.slice(2);
}

export interface ShortcutGroup {
  title: string;
  items: { keys: string; label: string }[];
}

export const KEYBOARD_SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'menu & navigation',
    items: [
      { keys: 'ctrl/⌘ + m or ,', label: 'open / close menu' },
      { keys: 'esc', label: 'toggle menu / close popup' },
      { keys: 'ctrl/⌘ + k', label: 'universal search' },
      { keys: 'ctrl/⌘ + shift + l', label: 'open brain' },
      { keys: 'alt + n', label: 'new note' },
      { keys: 'ctrl/⌘ + /', label: 'view shortcuts' },
    ],
  },
  {
    title: 'text formatting',
    items: [
      { keys: 'ctrl/⌘ + b', label: 'bold' },
      { keys: 'ctrl/⌘ + i', label: 'italic' },
      { keys: 'ctrl/⌘ + u', label: 'underline' },
      { keys: 'ctrl/⌘ + shift + x / s', label: 'strikethrough' },
      { keys: 'ctrl/⌘ + shift + h', label: 'highlight' },
      { keys: 'ctrl/⌘ + e or `', label: 'inline code' },
      { keys: 'ctrl/⌘ + shift + k', label: 'wikilink' },
      { keys: 'ctrl/⌘ + \\', label: 'clear formatting' },
    ],
  },
  {
    title: 'headings, lists & blocks',
    items: [
      { keys: 'ctrl/⌘ + alt/shift + 1–3', label: 'heading 1–3' },
      { keys: 'ctrl/⌘ + alt/shift + 0', label: 'normal paragraph' },
      { keys: 'ctrl/⌘ + shift + 8 / 7 / 9', label: 'bullet / numbered / task list' },
      { keys: 'ctrl/⌘ + shift + .', label: 'blockquote' },
      { keys: 'ctrl/⌘ + enter', label: 'toggle task checkbox' },
      { keys: 'tab / shift + tab', label: 'indent / outdent list' },
      { keys: 'ctrl/⌘ + z / y', label: 'undo / redo' },
      { keys: '#tag (tab / enter)', label: 'insert inline tag (spaces allowed)' },
      { keys: '/cmd or \\cmd or 2/4', label: 'latex math & fractions' },
      { keys: '(B) / (P)', label: 'insert table box / pixel canvas' },
    ],
  },
];
