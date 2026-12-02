import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Lock, Search, X } from 'lucide-react';
import type { EmojiVendorOption, Note } from '../types/neuron';
import { isNoteLocked } from '../utils/noteLock';
import {
  formatRelativeTime,
  getActiveNotes,
  getNoteTitle,
  searchNotesUniversal,
  sortNotes,
} from '../utils/notes';
import { collectAllTagsWithCounts, getNoteTags, parseTagSearchQuery } from '../utils/tags';
import { EmojiGlyph, EmojiText } from './EmojiGlyph';

interface SpotlightSearchModalProps {
  isOpen: boolean;
  initialQuery?: string;
  notes: Note[];
  activeNoteId: string;
  unlockedNoteIds: Set<string>;
  emojiVendor: EmojiVendorOption;
  onSelectNote: (noteId: string, lineNumber?: number) => void;
  onClose: () => void;
}

function highlightMatch(
  text: string,
  query: string,
  vendor: EmojiVendorOption,
) {
  const q = query.trim();
  if (!q) return <EmojiText text={text} vendor={vendor} />;
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let idx = lower.indexOf(qLower);
  let k = 0;

  while (idx !== -1) {
    if (idx > cursor) {
      parts.push(
        <Fragment key={`s-${k++}`}>
          <EmojiText text={text.slice(cursor, idx)} vendor={vendor} />
        </Fragment>,
      );
    }
    parts.push(
      <mark
        key={`m-${k++}`}
        className="rounded-[2px] px-0.5 font-medium"
        style={{
          backgroundColor: 'var(--neuron-selection)',
          color: 'var(--neuron-text)',
        }}
      >
        {text.slice(idx, idx + q.length)}
      </mark>,
    );
    cursor = idx + q.length;
    idx = lower.indexOf(qLower, cursor);
  }
  if (cursor < text.length) {
    parts.push(
      <Fragment key={`t-${k}`}>
        <EmojiText text={text.slice(cursor)} vendor={vendor} />
      </Fragment>,
    );
  }
  return <>{parts}</>;
}

export function SpotlightSearchModal({
  isOpen,
  initialQuery,
  notes,
  activeNoteId,
  unlockedNoteIds,
  emojiVendor,
  onSelectNote,
  onClose,
}: SpotlightSearchModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setSelectedIdx(0);
      return;
    }
    setQuery(initialQuery ?? '');
    setSelectedIdx(0);
    const id = window.requestAnimationFrame(() => {
      const inp = inputRef.current;
      if (!inp) return;
      inp.focus();
      const len = inp.value.length;
      inp.setSelectionRange(len, len);
    });
    return () => window.cancelAnimationFrame(id);
  }, [initialQuery, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  const allTags = useMemo(
    () => collectAllTagsWithCounts(notes, unlockedNoteIds),
    [notes, unlockedNoteIds],
  );

  const tagFilterQuery = useMemo(() => parseTagSearchQuery(query), [query]);

  const suggestedTags = useMemo(() => {
    if (allTags.length === 0) return [];
    if (tagFilterQuery !== null) {
      if (!tagFilterQuery) return allTags.slice(0, 12);
      return allTags
        .filter((t) => t.normalized.includes(tagFilterQuery))
        .slice(0, 12);
    }
    const q = query.trim().toLowerCase();
    if (!q) {
      return allTags.slice(0, 10);
    }
    return allTags.filter((t) => t.normalized.includes(q)).slice(0, 8);
  }, [allTags, query, tagFilterQuery]);

  const items = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return sortNotes(getActiveNotes(notes))
        .slice(0, 10)
        .map((note) => ({
          note,
          matchCount: 0,
          matchLines: [] as { lineNumber: number; text: string }[],
        }));
    }
    if (trimmed === '#') {
      const taggedIds = new Set(allTags.flatMap((t) => t.noteIds));
      return sortNotes(getActiveNotes(notes))
        .filter((n) => taggedIds.has(n.id))
        .map((note) => ({
          note,
          matchCount: 1,
          matchLines: [] as { lineNumber: number; text: string }[],
        }));
    }
    return searchNotesUniversal(notes, trimmed, false, unlockedNoteIds);
  }, [allTags, notes, query, unlockedNoteIds]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, items.length]);

  const handleSelectItem = (idx: number) => {
    const hit = items[idx];
    if (!hit) return;
    onSelectNote(hit.note.id, hit.matchLines[0]?.lineNumber);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Search across notes"
          data-testid="spotlight-search-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[14vh] backdrop-blur-md"
          style={{
            backgroundColor:
              'color-mix(in srgb, var(--neuron-bg) 68%, rgba(0, 0, 0, 0.32))',
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-xl flex-col overflow-hidden rounded-xl border shadow-2xl"
            style={{
              backgroundColor: 'var(--neuron-surface)',
              borderColor: 'var(--neuron-border)',
              color: 'var(--neuron-text)',
            }}
          >
            {/* Search input row */}
            <div
              className="flex items-center gap-3 border-b px-4 py-3"
              style={{ borderColor: 'var(--neuron-border)' }}
            >
              <Search
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--neuron-accent)' }}
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                data-testid="spotlight-search-input"
                aria-label="Search words across all notes"
                spellCheck={false}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSelectedIdx((i) =>
                      items.length > 0 ? (i + 1) % items.length : 0,
                    );
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSelectedIdx((i) =>
                      items.length > 0 ? (i - 1 + items.length) % items.length : 0,
                    );
                  } else if (e.key === 'Enter' && items.length > 0) {
                    e.preventDefault();
                    handleSelectItem(selectedIdx);
                  }
                }}
                placeholder="search notes, #tags, & jump..."
                className="min-w-0 flex-1 bg-transparent text-base text-[var(--neuron-text)] placeholder:opacity-50 focus:outline-none"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  aria-label="Clear spotlight search"
                  onClick={() => setQuery('')}
                  className="cursor-pointer rounded p-1 hover:text-[var(--neuron-text)]"
                  style={{ color: 'var(--neuron-muted)' }}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                aria-label="Close spotlight search"
                onClick={onClose}
                className="cursor-pointer rounded border px-1.5 py-0.5 text-[11px]"
                style={{
                  borderColor: 'var(--neuron-border)',
                  color: 'var(--neuron-muted)',
                }}
              >
                esc
              </button>
            </div>

            {/* Clickable Tags Discovery Strip */}
            {suggestedTags.length > 0 && (
              <div
                data-testid="spotlight-tags-bar"
                className="flex flex-wrap items-center gap-1.5 border-b px-4 py-2"
                style={{ borderColor: 'var(--neuron-border)' }}
              >
                <span
                  className="mr-0.5 text-[10px] font-medium tracking-wide uppercase"
                  style={{ color: 'var(--neuron-muted)' }}
                >
                  tags
                </span>
                {suggestedTags.map((t) => {
                  const isActiveTag =
                    tagFilterQuery !== null && tagFilterQuery === t.normalized;
                  return (
                    <button
                      key={t.normalized}
                      type="button"
                      data-active={isActiveTag ? 'true' : undefined}
                      data-testid={`spotlight-tag-chip-${t.normalized}`}
                      onClick={() => {
                        setQuery(`#${t.tag}`);
                        inputRef.current?.focus();
                      }}
                      className="neuron-tag-chip cursor-pointer px-2 py-0.5 text-xs font-medium"
                    >
                      <span className="inline-flex items-center gap-0.5">
                        <span
                          aria-hidden="true"
                          className="font-semibold"
                          style={{ color: 'var(--neuron-accent)', opacity: 0.72 }}
                        >
                          #
                        </span>
                        <span>{t.tag}</span>
                      </span>
                      <span className="text-[10px] tabular-nums opacity-55">
                        {t.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Results */}
            <div className="max-h-[54vh] overflow-y-auto py-1.5">
              {items.length === 0 ? (
                <div
                  className="px-4 py-8 text-center text-sm"
                  style={{ color: 'var(--neuron-muted)' }}
                >
                  no matching unlocked notes found.
                </div>
              ) : (
                <ul role="listbox" aria-label="Matching notes">
                  {items.map((item, idx) => {
                    const { note, matchCount, matchLines } = item;
                    const locked = isNoteLocked(note) && !unlockedNoteIds.has(note.id);
                    const title = getNoteTitle(note.content, note.title);
                    const noteTags = locked ? [] : getNoteTags(note);
                    const selected = idx === selectedIdx;
                    const isCurrent = note.id === activeNoteId;

                    return (
                      <li key={note.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          data-testid={`spotlight-result-${note.id}`}
                          onMouseEnter={() => setSelectedIdx(idx)}
                          onClick={() => handleSelectItem(idx)}
                          className="flex w-full cursor-pointer flex-col items-start gap-1 px-4 py-2.5 text-left transition-colors"
                          style={{
                            backgroundColor: selected
                              ? 'color-mix(in srgb, var(--neuron-accent) 12%, transparent)'
                              : 'transparent',
                          }}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="inline-flex min-w-0 items-center gap-2 text-sm font-medium text-[var(--neuron-text)]">
                              {locked && (
                                <Lock
                                  className="h-3.5 w-3.5 shrink-0"
                                  style={{ color: 'var(--neuron-accent)' }}
                                  aria-hidden="true"
                                />
                              )}
                              {note.icon && (
                                <span
                                  data-testid={`spotlight-note-icon-${note.id}`}
                                  className="inline-flex shrink-0 items-center text-sm leading-none"
                                >
                                  <EmojiGlyph emoji={note.icon} vendor={emojiVendor} />
                                </span>
                              )}
                              <span className="truncate">
                                {highlightMatch(title, query, emojiVendor)}
                              </span>
                              {isCurrent && (
                                <span
                                  className="text-[11px] font-normal"
                                  style={{ color: 'var(--neuron-accent)' }}
                                >
                                  open
                                </span>
                              )}
                            </span>
                            <span
                              className="shrink-0 text-[11px] tabular-nums"
                              style={{ color: 'var(--neuron-muted)' }}
                            >
                              {query.trim() && matchCount > 0
                                ? `${matchCount} ${matchCount === 1 ? 'hit' : 'hits'} · `
                                : ''}
                              {formatRelativeTime(note.updatedAt)}
                            </span>
                          </div>

                          {!locked && noteTags.length > 0 && (
                            <div
                              data-testid={`spotlight-note-tags-${note.id}`}
                              className="flex flex-wrap items-center gap-1.5 pt-0.5"
                            >
                              {noteTags.map((tag) => {
                                const isMatch =
                                  tagFilterQuery !== null &&
                                  tag.toLowerCase().includes(tagFilterQuery);
                                return (
                                  <span
                                    key={tag.toLowerCase()}
                                    data-active={isMatch ? 'true' : undefined}
                                    className="neuron-tag-meta"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className="font-semibold"
                                      style={{ color: 'var(--neuron-accent)', opacity: 0.7 }}
                                    >
                                      #
                                    </span>
                                    <span>{tag}</span>
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {!locked && matchLines.length > 0 && (
                            <div className="flex w-full flex-col gap-0.5">
                              {matchLines.slice(0, 2).map((ml) => (
                                <span
                                  key={`${note.id}-L${ml.lineNumber}`}
                                  className="line-clamp-1 text-xs"
                                  style={{ color: 'var(--neuron-muted)' }}
                                >
                                  <span
                                    className="mr-1.5 tabular-nums opacity-75"
                                    style={{ color: 'var(--neuron-accent)' }}
                                  >
                                    L{ml.lineNumber}
                                  </span>
                                  {highlightMatch(ml.text, query, emojiVendor)}
                                </span>
                              ))}
                            </div>
                          )}

                          {locked && (
                            <span
                              className="text-xs italic"
                              style={{ color: 'var(--neuron-muted)' }}
                            >
                              locked note · contents hidden until unlocked
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
