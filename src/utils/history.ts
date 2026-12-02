import { extractImageReferences } from './images';

export interface HistorySnapshot {
  content: string;
  timestamp: number;
  coalesceKey?: string;
}

export interface NoteHistoryStack {
  past: HistorySnapshot[];
  future: HistorySnapshot[];
}

export type NoteHistoryMap = Record<string, NoteHistoryStack>;

export const MAX_HISTORY_ENTRIES = 120;
export const HISTORY_COALESCE_WINDOW_MS = 450;

export function getEmptyHistoryStack(): NoteHistoryStack {
  return { past: [], future: [] };
}

export function pushNoteHistory(
  stack: NoteHistoryStack | undefined,
  prevContent: string,
  nextContent: string,
  options: { now?: number; discrete?: boolean; coalesceKey?: string } = {},
): NoteHistoryStack {
  const current = stack ?? getEmptyHistoryStack();
  if (prevContent === nextContent) return current;

  const now = options.now ?? Date.now();
  const discrete = Boolean(options.discrete);
  const last = current.past[current.past.length - 1];

  // Coalesce continuous single-key typing bursts into crisp word/burst undo steps,
  // unless it's a discrete edit (color change, format toggle, paste, image, enter, etc.)
  if (
    !discrete &&
    last &&
    last.coalesceKey &&
    options.coalesceKey &&
    last.coalesceKey === options.coalesceKey &&
    now - last.timestamp <= HISTORY_COALESCE_WINDOW_MS
  ) {
    const updatedPast = [
      ...current.past.slice(0, -1),
      { ...last, timestamp: now },
    ];
    return {
      past: updatedPast,
      future: [],
    };
  }

  const nextPast = [
    ...current.past,
    {
      content: prevContent,
      timestamp: now,
      coalesceKey: discrete ? undefined : options.coalesceKey,
    },
  ];
  const trimmedPast =
    nextPast.length > MAX_HISTORY_ENTRIES
      ? nextPast.slice(nextPast.length - MAX_HISTORY_ENTRIES)
      : nextPast;

  return {
    past: trimmedPast,
    future: [],
  };
}

export function undoNoteHistory(
  stack: NoteHistoryStack | undefined,
  currentContent: string,
  now = Date.now(),
): {
  nextContent: string;
  nextStack: NoteHistoryStack;
  didUndo: boolean;
} {
  const current = stack ?? getEmptyHistoryStack();
  if (current.past.length === 0) {
    return { nextContent: currentContent, nextStack: current, didUndo: false };
  }

  const target = current.past[current.past.length - 1];
  const nextPast = current.past.slice(0, -1);
  const nextFuture = [
    ...current.future,
    { content: currentContent, timestamp: now },
  ];

  return {
    nextContent: target.content,
    nextStack: {
      past: nextPast,
      future: nextFuture.slice(-MAX_HISTORY_ENTRIES),
    },
    didUndo: true,
  };
}

export function redoNoteHistory(
  stack: NoteHistoryStack | undefined,
  currentContent: string,
  now = Date.now(),
): {
  nextContent: string;
  nextStack: NoteHistoryStack;
  didRedo: boolean;
} {
  const current = stack ?? getEmptyHistoryStack();
  if (current.future.length === 0) {
    return { nextContent: currentContent, nextStack: current, didRedo: false };
  }

  const target = current.future[current.future.length - 1];
  const nextFuture = current.future.slice(0, -1);
  const nextPast = [
    ...current.past,
    { content: currentContent, timestamp: now },
  ].slice(-MAX_HISTORY_ENTRIES);

  return {
    nextContent: target.content,
    nextStack: {
      past: nextPast,
      future: nextFuture,
    },
    didRedo: true,
  };
}

export function extractHistoryImageIds(historyMap: NoteHistoryMap): Set<string> {
  const ids = new Set<string>();
  for (const stack of Object.values(historyMap)) {
    for (const entry of stack.past) {
      for (const ref of extractImageReferences(entry.content)) {
        ids.add(ref.id);
      }
    }
    for (const entry of stack.future) {
      for (const ref of extractImageReferences(entry.content)) {
        ids.add(ref.id);
      }
    }
  }
  return ids;
}

export interface NoteRevision {
  id: string;
  content: string;
  title?: string;
  description?: string;
  icon?: string;
  tags?: string[];
  timestamp: number;
  coalesceKey?: string;
}

export type NoteRevisionMap = Record<string, NoteRevision[]>;

export const MAX_REVISION_ENTRIES = 80;
export const REVISION_COALESCE_WINDOW_MS = 1400;

function makeRevisionId(now: number): string {
  return `rev-${now}-${Math.random().toString(36).slice(2, 7)}`;
}

function revisionsMatchState(
  rev: NoteRevision,
  state: {
    content: string;
    title?: string;
    description?: string;
    icon?: string;
    tags?: string[];
  },
): boolean {
  if (rev.content !== state.content) return false;
  if ((rev.title ?? '') !== (state.title ?? '')) return false;
  if ((rev.description ?? '') !== (state.description ?? '')) return false;
  if ((rev.icon ?? '') !== (state.icon ?? '')) return false;
  const aTags = rev.tags ?? [];
  const bTags = state.tags ?? [];
  if (aTags.length !== bTags.length) return false;
  return aTags.every((t, i) => t === bTags[i]);
}

export function recordNoteRevision(
  revisions: NoteRevision[] | undefined,
  state: {
    content: string;
    title?: string;
    description?: string;
    icon?: string;
    tags?: string[];
  },
  options: {
    now?: number;
    discrete?: boolean;
    coalesceKey?: string;
    initialSnapshot?: {
      content: string;
      title?: string;
      description?: string;
      icon?: string;
      tags?: string[];
      timestamp?: number;
    };
  } = {},
): NoteRevision[] {
  const now = options.now ?? Date.now();
  let current = revisions ? [...revisions] : [];

  // Ensure the starting state before an edit is preserved as the earliest revision
  if (current.length === 0 && options.initialSnapshot) {
    const init = options.initialSnapshot;
    const initHasContent =
      init.content.trim().length > 0 ||
      Boolean(init.title?.trim()) ||
      Boolean(init.description?.trim()) ||
      Boolean(init.icon) ||
      (init.tags?.length ?? 0) > 0;
    if (
      initHasContent &&
      (init.content !== state.content ||
        init.title !== state.title ||
        init.description !== state.description)
    ) {
      current.push({
        id: makeRevisionId(init.timestamp ?? now - 1),
        content: init.content,
        ...(init.title ? { title: init.title } : {}),
        ...(init.description ? { description: init.description } : {}),
        ...(init.icon ? { icon: init.icon } : {}),
        ...(init.tags && init.tags.length > 0 ? { tags: [...init.tags] } : {}),
        timestamp: init.timestamp ?? Math.max(0, now - 1),
      });
    }
  }

  const last = current[current.length - 1];
  if (last && revisionsMatchState(last, state)) {
    return current;
  }

  if (
    !options.discrete &&
    last &&
    last.coalesceKey &&
    options.coalesceKey &&
    last.coalesceKey === options.coalesceKey &&
    now - last.timestamp <= REVISION_COALESCE_WINDOW_MS
  ) {
    const updated: NoteRevision = {
      ...last,
      content: state.content,
      title: state.title || undefined,
      description: state.description || undefined,
      icon: state.icon || undefined,
      tags: state.tags && state.tags.length > 0 ? [...state.tags] : undefined,
      timestamp: now,
    };
    current = [...current.slice(0, -1), updated];
    return current;
  }

  const entry: NoteRevision = {
    id: makeRevisionId(now),
    content: state.content,
    ...(state.title ? { title: state.title } : {}),
    ...(state.description ? { description: state.description } : {}),
    ...(state.icon ? { icon: state.icon } : {}),
    ...(state.tags && state.tags.length > 0 ? { tags: [...state.tags] } : {}),
    timestamp: now,
    ...(options.discrete || !options.coalesceKey ? {} : { coalesceKey: options.coalesceKey }),
  };

  current.push(entry);
  if (current.length > MAX_REVISION_ENTRIES) {
    current = current.slice(current.length - MAX_REVISION_ENTRIES);
  }
  return current;
}

export function restoreNoteRevision(
  revisions: NoteRevision[] | undefined,
  currentState: {
    content: string;
    title?: string;
    description?: string;
    icon?: string;
    tags?: string[];
  },
  targetRevisionId: string,
  now = Date.now(),
): {
  restored: NoteRevision | null;
  nextRevisions: NoteRevision[];
} {
  const list = revisions ? [...revisions] : [];
  const target = list.find((r) => r.id === targetRevisionId) ?? null;
  if (!target) {
    return { restored: null, nextRevisions: list };
  }

  // Always preserve current active edit in history before switching so nothing is ever lost
  const hasSavedCurrent = list.some((r) => revisionsMatchState(r, currentState));
  const withCurrentSaved = hasSavedCurrent
    ? list
    : recordNoteRevision(list, currentState, { now, discrete: true });

  return {
    restored: target,
    nextRevisions: withCurrentSaved,
  };
}

export function extractRevisionImageIds(revisionMap: NoteRevisionMap): Set<string> {
  const ids = new Set<string>();
  for (const entries of Object.values(revisionMap)) {
    for (const entry of entries) {
      for (const ref of extractImageReferences(entry.content)) {
        ids.add(ref.id);
      }
    }
  }
  return ids;
}

export function formatRevisionTimestamp(
  timestamp: number,
  options: { timeFormat?: '12h' | '24h'; now?: number } = {},
): string {
  const now = options.now ?? Date.now();
  const timeFormat = options.timeFormat === '24h' ? '24h' : '12h';
  const target = new Date(timestamp);
  const current = new Date(now);
  const sameDay =
    target.getFullYear() === current.getFullYear() &&
    target.getMonth() === current.getMonth() &&
    target.getDate() === current.getDate();

  const timeStr = target
    .toLocaleTimeString('en-US', {
      hour: timeFormat === '24h' ? '2-digit' : 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: timeFormat === '12h',
    })
    .toLowerCase();

  if (sameDay) return timeStr;
  const dateStr = target
    .toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      ...(target.getFullYear() === current.getFullYear() ? {} : { year: 'numeric' }),
    })
    .toLowerCase();
  return `${dateStr}, ${timeStr}`;
}
