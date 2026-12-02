import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Clock, RotateCcw } from 'lucide-react';
import type { Note, TimeFormat } from '../types/neuron';
import {
  formatRevisionTimestamp,
  type NoteRevision,
} from '../utils/history';
import {
  countWords,
  extractCleanDisplayLines,
  formatInsightDate,
  formatRelativeTime,
} from '../utils/notes';

interface NoteHistoryPopoverProps {
  open: boolean;
  anchorRect: DOMRect | null;
  note: Note;
  revisions: NoteRevision[];
  timeFormat: TimeFormat;
  onRestoreRevision: (revisionId: string) => void;
  onClose: () => void;
}

export function NoteHistoryPopover({
  open,
  anchorRect,
  note,
  revisions,
  timeFormat,
  onRestoreRevision,
  onClose,
}: NoteHistoryPopoverProps) {
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 64,
    left: 80,
  });
  const panelRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!open || !anchorRect) return;
    const width = 340;
    const vw = window.innerWidth;
    const left = Math.max(
      12,
      Math.min(anchorRect.right - width, vw - width - 12),
    );
    const top = Math.max(12, anchorRect.bottom + 8);
    setCoords({ top, left });
  }, [open, anchorRect]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (panelRef.current && target && panelRef.current.contains(target)) {
        return;
      }
      if (
        target instanceof Element &&
        target.closest('[data-testid="header-history-btn"]')
      ) {
        return;
      }
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, onClose]);

  const orderedRevisions = useMemo(() => {
    return [...revisions].reverse();
  }, [revisions]);

  const lastEditedSummary = useMemo(() => {
    const latestTs =
      orderedRevisions[0]?.timestamp && orderedRevisions[0].timestamp > note.updatedAt
        ? orderedRevisions[0].timestamp
        : note.updatedAt;
    const rel = formatRelativeTime(latestTs);
    const exact = formatInsightDate(latestTs, { showTime: true, timeFormat });
    return `last edited ${rel} · ${exact.label}`;
  }, [note.updatedAt, orderedRevisions, timeFormat]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && anchorRect && (
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-label="Note edit history"
          data-testid="note-history-popover"
          initial={{ opacity: 0, y: -5, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.97 }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: coords.top,
            left: coords.left,
            width: 340,
            zIndex: 60,
            backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 92%, transparent)',
            borderColor: 'var(--neuron-border)',
            color: 'var(--neuron-text)',
          }}
          className="overflow-hidden rounded-xl border shadow-2xl backdrop-blur-md"
        >
          {/* Header with always-on last edited indicator */}
          <div
            className="flex flex-col gap-1 border-b px-3.5 py-2.5"
            style={{ borderColor: 'var(--neuron-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wide">
                edit history
              </span>
              <span
                className="text-[11px] tabular-nums"
                style={{ color: 'var(--neuron-muted)' }}
              >
                {orderedRevisions.length}{' '}
                {orderedRevisions.length === 1 ? 'edit' : 'edits'} saved
              </span>
            </div>
            <div
              data-testid="history-last-edited"
              className="inline-flex items-center gap-1.5 text-[11px] tabular-nums"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <Clock className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
              <span className="truncate">{lastEditedSummary}</span>
            </div>
          </div>

          {/* Revision timeline */}
          <div className="max-h-72 overflow-y-auto p-1.5">
            {orderedRevisions.length === 0 ? (
              <div
                className="px-3 py-5 text-center text-xs"
                style={{ color: 'var(--neuron-muted)' }}
              >
                every edit is saved automatically as you write.
              </div>
            ) : (
              <ul className="flex flex-col gap-1">
                {orderedRevisions.map((rev, idx) => {
                  const revTags = rev.tags ?? [];
                  const noteTags = note.tags ?? [];
                  const tagsMatch =
                    revTags.length === noteTags.length &&
                    revTags.every((t, i) => t === noteTags[i]);
                  const isCurrent =
                    rev.content === note.content &&
                    (rev.title ?? '') === (note.title ?? '') &&
                    (rev.icon ?? '') === (note.icon ?? '') &&
                    tagsMatch;
                  const previewLines = extractCleanDisplayLines(rev.content);
                  const preview = previewLines.join(' · ') || '(empty note)';
                  const words = countWords(rev.content);
                  const timeLabel = formatRevisionTimestamp(rev.timestamp, {
                    timeFormat,
                  });
                  const relLabel = formatRelativeTime(rev.timestamp);

                  return (
                    <li key={rev.id}>
                      <button
                        type="button"
                        data-testid={`history-revision-row-${idx}`}
                        onClick={() => {
                          if (!isCurrent) {
                            onRestoreRevision(rev.id);
                          }
                        }}
                        className="group flex w-full cursor-pointer flex-col gap-1 rounded-lg border px-2.5 py-2 text-left transition-colors hover:bg-[var(--neuron-bg)] focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                        style={{
                          borderColor: isCurrent
                            ? 'var(--neuron-accent)'
                            : 'transparent',
                          backgroundColor: isCurrent
                            ? 'color-mix(in srgb, var(--neuron-accent) 10%, var(--neuron-bg))'
                            : 'transparent',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                          <span
                            className="inline-flex items-center gap-1.5 font-medium"
                            style={{
                              color: isCurrent
                                ? 'var(--neuron-accent)'
                                : 'var(--neuron-text)',
                            }}
                          >
                            {isCurrent ? (
                              <Check className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <RotateCcw
                                className="h-3 w-3 opacity-55 transition-opacity group-hover:opacity-100"
                                aria-hidden="true"
                              />
                            )}
                            <span>{relLabel}</span>
                            <span style={{ color: 'var(--neuron-muted)' }}>·</span>
                            <span style={{ color: 'var(--neuron-muted)' }}>
                              {timeLabel}
                            </span>
                          </span>
                          <span
                            className="shrink-0"
                            style={{
                              color: isCurrent
                                ? 'var(--neuron-accent)'
                                : 'var(--neuron-muted)',
                            }}
                          >
                            {isCurrent ? 'current' : `${words}w`}
                          </span>
                        </div>
                        <p
                          className="line-clamp-1 text-xs"
                          style={{ color: 'var(--neuron-muted)' }}
                        >
                          {preview}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
