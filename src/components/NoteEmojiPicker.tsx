import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Search, X } from 'lucide-react';
import type { EmojiVendorOption } from '../types/neuron';
import { searchEmojis } from '../utils/emojiVendor';
import { EmojiGlyph } from './EmojiGlyph';

const QUICK_NOTE_EMOJIS = [
  '📝', '💡', '🧠', '📌', '📖', '✨',
  '🔥', '⚡', '🌿', '🌙', '☀️', '🌊',
  '🎨', '🎵', '📐', '🧪', '💻', '🗂️',
  '✅', '❤️', '🎯', '🪴', '☕', '🚀',
];

interface NoteEmojiPickerProps {
  open: boolean;
  anchorRect: DOMRect | null;
  currentIcon?: string;
  emojiVendor: EmojiVendorOption;
  onSelect: (emoji?: string) => void;
  onClose: () => void;
}

export function NoteEmojiPicker({
  open,
  anchorRect,
  currentIcon,
  emojiVendor,
  onSelect,
  onClose,
}: NoteEmojiPickerProps) {
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 80,
    left: 80,
  });
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !anchorRect) return;
    const width = 264;
    const estHeight = 250;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(
      12,
      Math.min(anchorRect.left, vw - width - 12),
    );
    const fitsBelow = anchorRect.bottom + 8 + estHeight <= vh - 12;
    const top = fitsBelow
      ? anchorRect.bottom + 8
      : Math.max(12, anchorRect.top - estHeight - 8);
    setCoords({ top, left });
  }, [open, anchorRect]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (panelRef.current && target && panelRef.current.contains(target)) {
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

  const displayedEmojis = useMemo(() => {
    const q = query.trim();
    if (q.length >= 2) {
      return searchEmojis(q, 24).map((item) => item.emoji);
    }
    return QUICK_NOTE_EMOJIS;
  }, [query]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && anchorRect && (
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-label="Choose note icon"
          data-testid="note-emoji-picker"
          initial={{ opacity: 0, y: -4, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -3, scale: 0.97 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: coords.top,
            left: coords.left,
            width: 264,
            zIndex: 70,
            backgroundColor: 'var(--neuron-surface)',
            borderColor: 'var(--neuron-border)',
            color: 'var(--neuron-text)',
          }}
          className="rounded-xl border p-2.5 shadow-2xl"
        >
          <div className="mb-2 flex items-center gap-1.5">
            <div
              className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border px-2 py-1"
              style={{
                backgroundColor: 'var(--neuron-bg)',
                borderColor: 'var(--neuron-border)',
              }}
            >
              <Search
                className="h-3 w-3 shrink-0 opacity-60"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                data-testid="note-emoji-search-input"
                aria-label="Search emojis"
                placeholder="search emoji..."
                className="min-w-0 flex-1 bg-transparent text-xs text-[var(--neuron-text)] placeholder:opacity-55 focus:outline-none"
              />
            </div>

            {currentIcon && (
              <button
                type="button"
                data-testid="note-emoji-clear-btn"
                onClick={() => {
                  onSelect(undefined);
                  onClose();
                }}
                title="Remove note icon"
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)]"
                style={{
                  borderColor: 'var(--neuron-border)',
                  color: 'var(--neuron-muted)',
                }}
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span>remove</span>
              </button>
            )}
          </div>

          {displayedEmojis.length === 0 ? (
            <p
              className="py-4 text-center text-xs"
              style={{ color: 'var(--neuron-muted)' }}
            >
              no matching emojis
            </p>
          ) : (
            <div className="grid grid-cols-6 gap-1">
              {displayedEmojis.map((emoji) => {
                const selected = currentIcon === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    data-testid={`note-emoji-option-${emoji}`}
                    aria-label={`Select emoji ${emoji}`}
                    aria-pressed={selected}
                    onClick={() => {
                      onSelect(emoji);
                      onClose();
                    }}
                    className="flex h-9 w-full cursor-pointer items-center justify-center rounded-md border text-base transition-transform hover:scale-105"
                    style={{
                      borderColor: selected
                        ? 'var(--neuron-accent)'
                        : 'transparent',
                      backgroundColor: selected
                        ? 'color-mix(in srgb, var(--neuron-accent) 16%, transparent)'
                        : 'transparent',
                    }}
                  >
                    <EmojiGlyph emoji={emoji} vendor={emojiVendor} />
                  </button>
                );
              })}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
