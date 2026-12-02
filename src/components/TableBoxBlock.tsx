import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, Minus, Plus, X } from 'lucide-react';
import type {
  ColorPalette,
  EmojiVendorOption,
  FontOption,
  SoundId,
  SoundVolume,
  TextAlignMode,
} from '../types/neuron';
import { PALETTES, resolveFontCssFamily } from '../data/palettes';
import { EMOJI_VENDORS, getEmojiImageUrls } from '../utils/emojiVendor';
import {
  applyAlignmentToRawLine,
  parseMarkdownLines,
  splitParsedLineParts,
  toggleRawLinePrefix,
  toggleTaskCheckboxAtLine,
} from '../utils/obsidianMarkdown';
import { getSelectionFormattingState } from '../utils/selectionFormatting';
import { matchEditorShortcut } from '../utils/shortcuts';
import { classifyKeyEventForSound, playTypingSound } from '../utils/soundEngine';
import {
  addBoxColumn,
  addBoxColumnMeta,
  addBoxRow,
  DEFAULT_BOX_COL_WIDTH,
  moveBoxColumn,
  moveBoxColumnMeta,
  moveBoxRow,
  normalizeBlurredCols,
  normalizeBoxColWidths,
  removeBoxColumn,
  removeBoxColumnMeta,
  removeBoxRow,
  resizeBoxColumnWidths,
  toggleBoxColumnBlur,
  type BoxSerializeOptions,
} from '../utils/tableBox';
import {
  applyRunColor,
  applyRunFont,
  clearRunsFormat,
  domToRuns,
  expandPlainRunsInlineShortcuts,
  findVisibleTextRangeInDom,
  getVisibleSelectionOffsets,
  inlineMarkdownToHtml,
  inlineMarkdownToRuns,
  runsEqual,
  runsToInlineMarkdown,
  runsToPlainText,
  setVisibleSelectionOffsets,
  splitRunsAt,
  toggleRunFormat,
  type DomNodeLike,
  type EmojiRenderTarget,
  type EmojiResolver,
  type FontCssResolver,
  type InlineToggleProp,
} from '../utils/wysiwygMarkdown';
import {
  SelectionToolbar,
  type SelectionToolbarPosition,
} from './SelectionToolbar';

interface TableBoxBlockProps {
  blockId: string;
  rows: string[][];
  colWidths?: number[];
  blurredCols?: number[];
  sound: SoundId;
  soundVolume: SoundVolume;
  palette?: ColorPalette;
  availableFonts?: FontOption[];
  emojiVendor?: EmojiVendorOption;
  latexEnabled?: boolean;
  readOnly?: boolean;
  onChangeRows: (
    nextRows: string[][],
    nextMeta?: BoxSerializeOptions,
    options?: { discrete?: boolean },
  ) => void;
  onDeleteBox: () => void;
  onExitBelow?: () => void;
}

function SixDotHorizontal({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 18 10"
      className={className ?? 'h-2.5 w-4'}
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="3" cy="2.5" r="1.4" />
      <circle cx="9" cy="2.5" r="1.4" />
      <circle cx="15" cy="2.5" r="1.4" />
      <circle cx="3" cy="7.5" r="1.4" />
      <circle cx="9" cy="7.5" r="1.4" />
      <circle cx="15" cy="7.5" r="1.4" />
    </svg>
  );
}

function SixDotVertical({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 10 18"
      className={className ?? 'h-4 w-2.5'}
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="2.5" cy="3" r="1.4" />
      <circle cx="7.5" cy="3" r="1.4" />
      <circle cx="2.5" cy="9" r="1.4" />
      <circle cx="7.5" cy="9" r="1.4" />
      <circle cx="2.5" cy="15" r="1.4" />
      <circle cx="7.5" cy="15" r="1.4" />
    </svg>
  );
}

interface CellSelectionState {
  rIdx: number;
  cIdx: number;
  lIdx: number;
  start: number;
  end: number;
}

function computeCellToolbarPos(range: Range): SelectionToolbarPosition | null {
  const rects = Array.from(range.getClientRects()).filter(
    (r) => r.width > 0.5 && r.height > 0.5,
  );
  const anchorRect = rects[0] ?? range.getBoundingClientRect();
  if (!anchorRect || anchorRect.width <= 0) return null;

  const toolbarApproxWidth = 396;
  const centerX = anchorRect.left + anchorRect.width / 2;
  const minLeft = 12;
  const maxLeft = Math.max(
    minLeft,
    window.innerWidth - toolbarApproxWidth - 12,
  );
  const clampedLeft = Math.min(
    Math.max(minLeft, centerX - toolbarApproxWidth / 2),
    maxLeft,
  );
  const placeBelow = anchorRect.top - 82 < 98;
  const top = placeBelow
    ? Math.min(window.innerHeight - 92, anchorRect.bottom + 14)
    : Math.max(12, anchorRect.top - 82);
  const arrowOffset = Math.min(
    toolbarApproxWidth - 24,
    Math.max(14, centerX - clampedLeft - 5),
  );
  return {
    left: clampedLeft,
    top,
    arrowOffset,
    placement: placeBelow ? 'below' : 'above',
  };
}

interface BoxCellLineProps {
  rawLine: string;
  bodyMd: string;
  align?: TextAlignMode;
  isTask: boolean;
  checked: boolean;
  rIdx: number;
  cIdx: number;
  lIdx: number;
  isHeader: boolean;
  showPlaceholder: boolean;
  isBlurred: boolean;
  readOnly: boolean;
  latexEnabled: boolean;
  emojiVendor: EmojiVendorOption;
  resolveEmoji: EmojiResolver;
  resolveFont: FontCssResolver;
  registerLineEl: (el: HTMLDivElement | null) => void;
  pendingSelRef: React.MutableRefObject<{
    rIdx: number;
    cIdx: number;
    lIdx: number;
    start: number;
    end: number;
  } | null>;
  consumeLocalEcho: (bodyMd: string) => boolean;
  onFocusLine: () => void;
  onBlurLine: () => void;
  onDomInput: (el: HTMLDivElement) => void;
  onKeyDownLine: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  onSyncSelection: (el: HTMLDivElement) => void;
  onToggleCheckbox: () => void;
}

function BoxCellLine({
  bodyMd,
  align,
  isTask,
  checked,
  rIdx,
  cIdx,
  lIdx,
  isHeader,
  showPlaceholder,
  isBlurred,
  readOnly,
  latexEnabled,
  emojiVendor,
  resolveEmoji,
  resolveFont,
  registerLineEl,
  pendingSelRef,
  consumeLocalEcho,
  onFocusLine,
  onBlurLine,
  onDomInput,
  onKeyDownLine,
  onSyncSelection,
  onToggleCheckbox,
}: BoxCellLineProps) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const lastVendorRef = useRef(emojiVendor.id);
  const lastFontResolverRef = useRef<FontCssResolver>(resolveFont);
  const isComposingRef = useRef(false);

  const plainText = useMemo(
    () => runsToPlainText(inlineMarkdownToRuns(bodyMd, {}, { latexEnabled })),
    [bodyMd, latexEnabled],
  );

  useEffect(() => {
    const el = elRef.current;
    if (!el || isComposingRef.current) return;

    const vendorChanged = lastVendorRef.current !== emojiVendor.id;
    const fontChanged = lastFontResolverRef.current !== resolveFont;
    const isFocused = document.activeElement === el;
    const pending = pendingSelRef.current;
    const hasPendingForMe =
      Boolean(pending) &&
      pending!.rIdx === rIdx &&
      pending!.cIdx === cIdx &&
      pending!.lIdx === lIdx;
    const wasEcho = consumeLocalEcho(bodyMd);

    if (!wasEcho || vendorChanged || fontChanged || hasPendingForMe || !isFocused) {
      const domRuns = domToRuns(el as unknown as DomNodeLike);
      const targetRuns = inlineMarkdownToRuns(bodyMd, {}, { latexEnabled });
      if (!runsEqual(domRuns, targetRuns) || vendorChanged || fontChanged) {
        let preserveSel: { start: number; end: number } | null = null;
        if (!hasPendingForMe && isFocused) {
          preserveSel = getVisibleSelectionOffsets(el);
        }
        const html = inlineMarkdownToHtml(bodyMd, resolveEmoji, {
          latexEnabled,
          resolveFont,
        });
        if (el.innerHTML !== html) {
          el.innerHTML = html;
        }
        if (preserveSel) {
          setVisibleSelectionOffsets(
            el,
            preserveSel.start,
            preserveSel.end,
            preserveSel.start === preserveSel.end,
          );
        }
      }
      lastVendorRef.current = emojiVendor.id;
      lastFontResolverRef.current = resolveFont;
    }

    if (hasPendingForMe && pending) {
      pendingSelRef.current = null;
      if (document.activeElement !== el) {
        el.focus({ preventScroll: true });
      }
      setVisibleSelectionOffsets(
        el,
        pending.start,
        pending.end,
        pending.start === pending.end,
      );
    }
  }, [
    bodyMd,
    cIdx,
    consumeLocalEcho,
    emojiVendor.id,
    lIdx,
    latexEnabled,
    pendingSelRef,
    rIdx,
    resolveEmoji,
    resolveFont,
  ]);

  const editableDisabled = isBlurred || readOnly;

  return (
    <div className="flex items-start gap-2">
      {isTask && (
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          aria-label={checked ? 'Uncheck cell task' : 'Complete cell task'}
          data-task-checkbox={checked ? 'checked' : 'unchecked'}
          data-testid={`box-cell-checkbox-${rIdx}-${cIdx}-${lIdx}`}
          disabled={editableDisabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            if (!editableDisabled) onToggleCheckbox();
          }}
          className={`mt-[0.22em] inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)] ${
            editableDisabled ? 'cursor-default' : 'cursor-pointer'
          }`}
          style={{
            borderColor: checked ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
            backgroundColor: checked ? 'var(--neuron-accent)' : 'transparent',
            color: 'var(--neuron-bg)',
          }}
        >
          {checked && (
            <svg
              viewBox="0 0 12 12"
              className="h-2.5 w-2.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="2.2 6.4 4.8 9 9.8 3.2" />
            </svg>
          )}
        </button>
      )}
      <div className="relative min-w-0 flex-1">
        {showPlaceholder && plainText.length === 0 && !editableDisabled && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 select-none text-[0.94rem] leading-snug text-[var(--neuron-muted)]/35"
            style={{
              textAlign: align ?? 'left',
              fontFamily: 'var(--neuron-font)',
            }}
          >
            {isHeader ? 'header' : 'cell'}
          </span>
        )}
        <div
          ref={(el) => {
            elRef.current = el;
            registerLineEl(el);
          }}
          contentEditable={!editableDisabled}
          suppressContentEditableWarning
          role={editableDisabled ? undefined : 'textbox'}
          aria-multiline="true"
          tabIndex={editableDisabled ? -1 : 0}
          aria-label={`Row ${rIdx + 1} Column ${cIdx + 1} Line ${lIdx + 1}${isBlurred ? ' (hidden)' : ''}`}
          data-box-cell-line={`${rIdx}-${cIdx}-${lIdx}`}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          onFocus={() => {
            if (!editableDisabled) onFocusLine();
          }}
          onBlur={onBlurLine}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={(e) => {
            isComposingRef.current = false;
            if (!editableDisabled) onDomInput(e.currentTarget);
          }}
          onInput={(e) => {
            if (editableDisabled) return;
            const native = e.nativeEvent as InputEvent | undefined;
            if (native?.isComposing) {
              isComposingRef.current = true;
              return;
            }
            isComposingRef.current = false;
            const el = e.currentTarget;
            if (
              el.textContent === '' &&
              !el.querySelector('img, [data-tag], [data-latex]')
            ) {
              if (el.innerHTML !== '') el.innerHTML = '';
            }
            onDomInput(el);
          }}
          onKeyDown={(e) => {
            if (!editableDisabled) onKeyDownLine(e);
          }}
          onKeyUp={(e) => {
            if (!editableDisabled) onSyncSelection(e.currentTarget);
          }}
          onMouseUp={(e) => {
            if (!editableDisabled) onSyncSelection(e.currentTarget);
          }}
          style={{
            fontFamily: 'var(--neuron-font)',
            caretColor: 'var(--neuron-accent)',
            textAlign: align ?? 'left',
            overflowWrap: 'anywhere',
          }}
          className={`neuron-ce min-h-[1.35em] w-full break-words whitespace-pre-wrap bg-transparent text-[0.94rem] leading-snug text-[var(--neuron-text)] focus:outline-none ${
            isHeader ? 'font-semibold tracking-[-0.01em]' : 'font-normal'
          } ${isTask && checked ? 'line-through opacity-55' : ''}`}
        />
      </div>
    </div>
  );
}

interface BoxCellEditorProps {
  value: string;
  rIdx: number;
  cIdx: number;
  isHeader: boolean;
  isFocusedCell: boolean;
  isBlurred: boolean;
  readOnly: boolean;
  latexEnabled: boolean;
  emojiVendor: EmojiVendorOption;
  resolveEmoji: EmojiResolver;
  resolveFont: FontCssResolver;
  registerLineEl: (lIdx: number, el: HTMLDivElement | null) => void;
  focusLine: (rIdx: number, cIdx: number, lIdx: number, start?: number, end?: number) => void;
  pendingSelRef: React.MutableRefObject<{
    rIdx: number;
    cIdx: number;
    lIdx: number;
    start: number;
    end: number;
  } | null>;
  consumeLocalEcho: (lIdx: number, bodyMd: string) => boolean;
  onFocusCell: () => void;
  onBlurCell: () => void;
  onDomInputLine: (lIdx: number, el: HTMLDivElement) => void;
  onKeyDownLine: (lIdx: number, e: React.KeyboardEvent<HTMLDivElement>) => void;
  onSyncSelectionLine: (lIdx: number, el: HTMLDivElement) => void;
  onToggleCheckboxLine: (lIdx: number) => void;
}

function BoxCellEditor({
  value,
  rIdx,
  cIdx,
  isHeader,
  isFocusedCell,
  isBlurred,
  readOnly,
  latexEnabled,
  emojiVendor,
  resolveEmoji,
  resolveFont,
  registerLineEl,
  focusLine,
  pendingSelRef,
  consumeLocalEcho,
  onFocusCell,
  onBlurCell,
  onDomInputLine,
  onKeyDownLine,
  onSyncSelectionLine,
  onToggleCheckboxLine,
}: BoxCellEditorProps) {
  const parsedLines = useMemo(() => parseMarkdownLines(value), [value]);

  return (
    <div
      data-testid={`box-cell-${rIdx}-${cIdx}`}
      data-blurred={isBlurred ? 'true' : 'false'}
      tabIndex={isBlurred || readOnly ? undefined : -1}
      onFocus={(e) => {
        if (e.target === e.currentTarget && !isBlurred && !readOnly) {
          focusLine(rIdx, cIdx, 0);
        }
      }}
      onMouseDown={(e) => {
        if (isBlurred || readOnly) return;
        const target = e.target as HTMLElement | null;
        if (!target?.closest('[data-box-cell-line], [data-task-checkbox]')) {
          e.preventDefault();
          const lastIdx = Math.max(0, parsedLines.length - 1);
          focusLine(rIdx, cIdx, lastIdx);
        }
      }}
      style={
        isBlurred
          ? {
              filter: 'blur(6px)',
              opacity: 0.72,
            }
          : undefined
      }
      className={`flex min-h-[2.5rem] w-full flex-col gap-0.5 px-3.5 py-2.5 transition-[filter,opacity] duration-150 focus:outline-none ${
        isBlurred ? 'pointer-events-none select-none' : ''
      }`}
    >
      {parsedLines.map((parsed, lIdx) => {
        const { bodyMd } = splitParsedLineParts(parsed);
        return (
          <BoxCellLine
            key={`cell-${rIdx}-${cIdx}-line-${lIdx}`}
            rawLine={parsed.raw}
            bodyMd={bodyMd}
            align={parsed.align}
            isTask={parsed.kind === 'task'}
            checked={Boolean(parsed.checked)}
            rIdx={rIdx}
            cIdx={cIdx}
            lIdx={lIdx}
            isHeader={isHeader && lIdx === 0}
            showPlaceholder={isFocusedCell && lIdx === 0 && parsedLines.length === 1}
            isBlurred={isBlurred}
            readOnly={readOnly}
            latexEnabled={latexEnabled}
            emojiVendor={emojiVendor}
            resolveEmoji={resolveEmoji}
            resolveFont={resolveFont}
            registerLineEl={(el) => registerLineEl(lIdx, el)}
            pendingSelRef={pendingSelRef}
            consumeLocalEcho={(md) => consumeLocalEcho(lIdx, md)}
            onFocusLine={onFocusCell}
            onBlurLine={onBlurCell}
            onDomInput={(el) => onDomInputLine(lIdx, el)}
            onKeyDownLine={(e) => onKeyDownLine(lIdx, e)}
            onSyncSelection={(el) => onSyncSelectionLine(lIdx, el)}
            onToggleCheckbox={() => onToggleCheckboxLine(lIdx)}
          />
        );
      })}
    </div>
  );
}

export function TableBoxBlock({
  blockId,
  rows,
  colWidths,
  blurredCols,
  sound,
  soundVolume,
  palette = PALETTES[0],
  availableFonts,
  emojiVendor = EMOJI_VENDORS[0],
  latexEnabled = true,
  readOnly = false,
  onChangeRows,
  onDeleteBox,
  onExitBelow,
}: TableBoxBlockProps) {
  const colCount = Math.max(1, rows[0]?.length ?? 2);
  const normalizedPropWidths = normalizeBoxColWidths(colWidths, colCount);
  const normalizedBlurred = normalizeBlurredCols(blurredCols, colCount);
  const blurredSet = new Set(normalizedBlurred);

  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [hoveredRow, setHoveredRow] = useState<number | null>(null);
  const [hoveredDivider, setHoveredDivider] = useState<number | null>(null);
  const [resizingCol, setResizingCol] = useState<number | null>(null);
  const [liveWidths, setLiveWidths] = useState<number[] | null>(null);
  const [focusedCell, setFocusedCell] = useState<{ r: number; c: number } | null>(
    null,
  );
  const [cellSelection, setCellSelection] = useState<CellSelectionState | null>(
    null,
  );
  const [cellToolbarPos, setCellToolbarPos] =
    useState<SelectionToolbarPosition | null>(null);
  const [draggingCol, setDraggingCol] = useState<{ from: number; over: number } | null>(
    null,
  );
  const [draggingRow, setDraggingRow] = useState<{ from: number; over: number } | null>(
    null,
  );
  const [scrollState, setScrollState] = useState({
    canScroll: false,
    thumbLeftPct: 0,
    thumbWidthPct: 100,
    scrollLeft: 0,
    maxScroll: 0,
  });
  const [isDraggingScrollbar, setIsDraggingScrollbar] = useState(false);

  const widths =
    liveWidths && liveWidths.length === colCount ? liveWidths : normalizedPropWidths;
  const totalWidth = widths.reduce((sum, w) => sum + w, 0);

  const boxRootRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollbarTrackRef = useRef<HTMLDivElement | null>(null);
  const colRefs = useRef<Array<HTMLDivElement | null>>([]);
  const rowRefs = useRef<Array<HTMLTableRowElement | null>>([]);
  const cellLineRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const cellLocalEchoesRef = useRef<Map<string, string[]>>(new Map());
  const pendingSelRef = useRef<{
    rIdx: number;
    cIdx: number;
    lIdx: number;
    start: number;
    end: number;
  } | null>(null);

  const latestRowsRef = useRef(rows);
  latestRowsRef.current = rows;
  const latestWidthsRef = useRef(widths);
  latestWidthsRef.current = widths;
  const latestBlurredRef = useRef(normalizedBlurred);
  latestBlurredRef.current = normalizedBlurred;

  useEffect(() => {
    setLiveWidths(null);
  }, [colWidths, colCount]);

  useEffect(() => {
    if (readOnly) {
      setFocusedCell(null);
      setCellSelection(null);
      setCellToolbarPos(null);
    }
  }, [readOnly]);

  useEffect(() => {
    if (!cellSelection) return;
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-testid="selection-toolbar"]')) return;
      if (boxRootRef.current?.contains(target)) return;
      setCellSelection(null);
      setCellToolbarPos(null);
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [cellSelection]);

  const resolveFont: FontCssResolver = useCallback(
    (fontId: string) => resolveFontCssFamily(fontId, availableFonts),
    [availableFonts],
  );

  const resolveEmoji: EmojiResolver = useCallback(
    (emoji: string): EmojiRenderTarget => {
      if (
        emojiVendor.id === 'native' &&
        !emojiVendor.urlTemplate &&
        !emojiVendor.fontFamily
      ) {
        return null;
      }
      if (emojiVendor.fontFamily) {
        return { fontFamily: emojiVendor.fontFamily, vendorId: emojiVendor.id };
      }
      const urls = getEmojiImageUrls(emoji, emojiVendor);
      return urls[0] ? { url: urls[0], vendorId: emojiVendor.id } : null;
    },
    [emojiVendor],
  );

  const getCurrentMeta = useCallback(
    (): BoxSerializeOptions => ({
      colWidths: latestWidthsRef.current,
      blurredCols: latestBlurredRef.current,
    }),
    [],
  );

  const consumeLocalEcho = useCallback(
    (rIdx: number, cIdx: number, lIdx: number, bodyMd: string): boolean => {
      const key = `${rIdx}-${cIdx}-${lIdx}`;
      const q = cellLocalEchoesRef.current.get(key);
      if (!q || q.length === 0) return false;
      const idx = q.indexOf(bodyMd);
      if (idx === -1) return false;
      q.splice(0, idx + 1);
      if (q.length === 0) cellLocalEchoesRef.current.delete(key);
      return true;
    },
    [],
  );

  const focusCellLine = useCallback(
    (
      r: number,
      c: number,
      lIdx = 0,
      start?: number,
      end?: number,
    ) => {
      if (latestBlurredRef.current.includes(c) || readOnly) return;
      const cellVal = latestRowsRef.current[r]?.[c] ?? '';
      const parsedCell = parseMarkdownLines(cellVal);
      const clampedLine = Math.max(0, Math.min(lIdx, parsedCell.length - 1));
      const { bodyMd } = splitParsedLineParts(parsedCell[clampedLine]);
      const lineLen = runsToPlainText(
        inlineMarkdownToRuns(bodyMd, {}, { latexEnabled }),
      ).length;
      const s = start ?? lineLen;
      const e = end ?? s;
      const key = `${r}-${c}-${clampedLine}`;
      const el = cellLineRefs.current.get(key);
      if (el) {
        el.focus({ preventScroll: true });
        setVisibleSelectionOffsets(el, s, e, s === e);
        setFocusedCell({ r, c });
      } else {
        pendingSelRef.current = {
          rIdx: r,
          cIdx: c,
          lIdx: clampedLine,
          start: s,
          end: e,
        };
      }
    },
    [latexEnabled, readOnly],
  );

  const updateCell = useCallback(
    (rIdx: number, cIdx: number, value: string, discrete = false) => {
      const next = latestRowsRef.current.map((row, ri) =>
        ri === rIdx ? row.map((cell, ci) => (ci === cIdx ? value : cell)) : row,
      );
      onChangeRows(next, getCurrentMeta(), { discrete });
    },
    [getCurrentMeta, onChangeRows],
  );

  const handleDomInputLine = useCallback(
    (rIdx: number, cIdx: number, lIdx: number, el: HTMLDivElement) => {
      const cellVal = latestRowsRef.current[rIdx]?.[cIdx] ?? '';
      const rawLines = cellVal.split('\n');
      const parsed = parseMarkdownLines(cellVal)[lIdx];
      const { prefix, suffix } = parsed
        ? splitParsedLineParts(parsed)
        : { prefix: '', suffix: '' };

      let nextRuns = domToRuns(el as unknown as DomNodeLike);
      const vis = getVisibleSelectionOffsets(el);
      const caret = vis?.end ?? runsToPlainText(nextRuns).length;

      const expanded = expandPlainRunsInlineShortcuts(nextRuns, caret, {
        latexEnabled,
      });
      if (expanded.changed) {
        nextRuns = expanded.runs;
        pendingSelRef.current = {
          rIdx,
          cIdx,
          lIdx,
          start: expanded.visibleCaretOffset,
          end: expanded.visibleCaretOffset,
        };
      }

      const bodyMd = runsToInlineMarkdown(nextRuns);
      const combinedLine = prefix + bodyMd + suffix;

      // Live conversion of `[] `, `[ ] `, `[x] `, `- [ ] `, `- [x] ` at start of cell line
      const oldKind = parsed?.kind ?? 'text';
      const reParsed = parseMarkdownLines(combinedLine)[0];
      if (reParsed && reParsed.kind === 'task' && oldKind !== 'task') {
        const converted = splitParsedLineParts(reParsed);
        const convertedLen = runsToPlainText(
          inlineMarkdownToRuns(converted.bodyMd, {}, { latexEnabled }),
        ).length;
        pendingSelRef.current = {
          rIdx,
          cIdx,
          lIdx,
          start: convertedLen,
          end: convertedLen,
        };
        rawLines[lIdx] = combinedLine;
        setCellSelection(null);
        setCellToolbarPos(null);
        updateCell(rIdx, cIdx, rawLines.join('\n'), true);
        return;
      }

      if (!expanded.changed) {
        const key = `${rIdx}-${cIdx}-${lIdx}`;
        const q = cellLocalEchoesRef.current.get(key) ?? [];
        q.push(bodyMd);
        cellLocalEchoesRef.current.set(key, q);
      }

      rawLines[lIdx] = combinedLine;
      setCellSelection(null);
      setCellToolbarPos(null);
      updateCell(rIdx, cIdx, rawLines.join('\n'), false);
    },
    [latexEnabled, updateCell],
  );

  const handleSyncSelectionLine = useCallback(
    (rIdx: number, cIdx: number, lIdx: number, el: HTMLDivElement) => {
      const vis = getVisibleSelectionOffsets(el);
      if (!vis || vis.start === vis.end) {
        setCellSelection(null);
        setCellToolbarPos(null);
        return;
      }
      setCellSelection({
        rIdx,
        cIdx,
        lIdx,
        start: vis.start,
        end: vis.end,
      });
      const sel = window.getSelection();
      const range =
        sel && sel.rangeCount > 0 && el.contains(sel.focusNode)
          ? sel.getRangeAt(0)
          : findVisibleTextRangeInDom(el, vis.start, vis.end);
      setCellToolbarPos(range ? computeCellToolbarPos(range) : null);
    },
    [],
  );

  // Formatting operations inside table cell lines
  const applyCellInlineToggle = useCallback(
    (prop: InlineToggleProp) => {
      if (!cellSelection) return;
      const { rIdx, cIdx, lIdx, start, end } = cellSelection;
      const cellVal = latestRowsRef.current[rIdx]?.[cIdx] ?? '';
      const rawLines = cellVal.split('\n');
      const parsed = parseMarkdownLines(cellVal)[lIdx];
      if (!parsed) return;
      const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
      const runs = inlineMarkdownToRuns(bodyMd, {}, { latexEnabled });
      const nextRuns = toggleRunFormat(runs, start, end, prop);
      rawLines[lIdx] = prefix + runsToInlineMarkdown(nextRuns) + suffix;
      pendingSelRef.current = { rIdx, cIdx, lIdx, start, end };
      updateCell(rIdx, cIdx, rawLines.join('\n'), true);
    },
    [cellSelection, latexEnabled, updateCell],
  );

  const applyCellClearFormat = useCallback(() => {
    if (!cellSelection) return;
    const { rIdx, cIdx, lIdx, start, end } = cellSelection;
    const cellVal = latestRowsRef.current[rIdx]?.[cIdx] ?? '';
    const rawLines = cellVal.split('\n');
    const parsed = parseMarkdownLines(cellVal)[lIdx];
    if (!parsed) return;
    const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
    const runs = inlineMarkdownToRuns(bodyMd, {}, { latexEnabled });
    const nextRuns = clearRunsFormat(runs, start, end);
    rawLines[lIdx] = prefix + runsToInlineMarkdown(nextRuns) + suffix;
    pendingSelRef.current = { rIdx, cIdx, lIdx, start, end };
    updateCell(rIdx, cIdx, rawLines.join('\n'), true);
  }, [cellSelection, latexEnabled, updateCell]);

  const applyCellColor = useCallback(
    (hex: string | null) => {
      if (!cellSelection) return;
      const { rIdx, cIdx, lIdx, start, end } = cellSelection;
      const cellVal = latestRowsRef.current[rIdx]?.[cIdx] ?? '';
      const rawLines = cellVal.split('\n');
      const parsed = parseMarkdownLines(cellVal)[lIdx];
      if (!parsed) return;
      const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
      const runs = inlineMarkdownToRuns(bodyMd, {}, { latexEnabled });
      const nextRuns = applyRunColor(runs, start, end, hex);
      rawLines[lIdx] = prefix + runsToInlineMarkdown(nextRuns) + suffix;
      pendingSelRef.current = { rIdx, cIdx, lIdx, start, end };
      updateCell(rIdx, cIdx, rawLines.join('\n'), true);
    },
    [cellSelection, latexEnabled, updateCell],
  );

  const applyCellFont = useCallback(
    (fontId: string | null) => {
      if (!cellSelection) return;
      const { rIdx, cIdx, lIdx, start, end } = cellSelection;
      const cellVal = latestRowsRef.current[rIdx]?.[cIdx] ?? '';
      const rawLines = cellVal.split('\n');
      const parsed = parseMarkdownLines(cellVal)[lIdx];
      if (!parsed) return;
      const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
      const runs = inlineMarkdownToRuns(bodyMd, {}, { latexEnabled });
      const nextRuns = applyRunFont(runs, start, end, fontId);
      rawLines[lIdx] = prefix + runsToInlineMarkdown(nextRuns) + suffix;
      pendingSelRef.current = { rIdx, cIdx, lIdx, start, end };
      updateCell(rIdx, cIdx, rawLines.join('\n'), true);
    },
    [cellSelection, latexEnabled, updateCell],
  );

  const applyCellAlign = useCallback(
    (align: TextAlignMode) => {
      if (!cellSelection) return;
      const { rIdx, cIdx, lIdx, start, end } = cellSelection;
      const cellVal = latestRowsRef.current[rIdx]?.[cIdx] ?? '';
      const rawLines = cellVal.split('\n');
      rawLines[lIdx] = applyAlignmentToRawLine(rawLines[lIdx] ?? '', align);
      pendingSelRef.current = { rIdx, cIdx, lIdx, start, end };
      updateCell(rIdx, cIdx, rawLines.join('\n'), true);
    },
    [cellSelection, updateCell],
  );

  const applyCellTaskToggle = useCallback(() => {
    if (!cellSelection) return;
    const { rIdx, cIdx, lIdx, start, end } = cellSelection;
    const cellVal = latestRowsRef.current[rIdx]?.[cIdx] ?? '';
    const rawLines = cellVal.split('\n');
    rawLines[lIdx] = toggleRawLinePrefix(rawLines[lIdx] ?? '', 'task');
    pendingSelRef.current = { rIdx, cIdx, lIdx, start, end };
    updateCell(rIdx, cIdx, rawLines.join('\n'), true);
  }, [cellSelection, updateCell]);

  const cellFormattingState = useMemo(() => {
    if (!cellSelection) return undefined;
    const cellVal =
      rows[cellSelection.rIdx]?.[cellSelection.cIdx] ?? '';
    const cellParsed = parseMarkdownLines(cellVal);
    return getSelectionFormattingState(cellParsed, {
      mode: 'single',
      lineIndex: cellSelection.lIdx,
      start: cellSelection.start,
      end: cellSelection.end,
    });
  }, [cellSelection, rows]);

  const handleToggleBlurCol = (cIdx: number) => {
    const nextBlurred = toggleBoxColumnBlur(
      latestBlurredRef.current,
      colCount,
      cIdx,
    );
    if (nextBlurred.includes(cIdx) && focusedCell?.c === cIdx) {
      const activeEl = document.activeElement as HTMLElement | null;
      activeEl?.blur();
      setFocusedCell(null);
      setCellSelection(null);
      setCellToolbarPos(null);
    }
    onChangeRows(
      latestRowsRef.current,
      {
        colWidths: latestWidthsRef.current,
        blurredCols: nextBlurred,
      },
      { discrete: true },
    );
  };

  // Drag column right border to resize (Excel / Word style)
  const startColumnResize = (e: React.PointerEvent, colIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const baseWidths = [...latestWidthsRef.current];
    const initialWidth = baseWidths[colIndex] ?? DEFAULT_BOX_COL_WIDTH;
    let currentWidths = [...baseWidths];

    document.body.classList.add('neuron-dragging');
    setResizingCol(colIndex);

    const handleMove = (moveEvent: PointerEvent) => {
      const delta = moveEvent.clientX - startX;
      currentWidths = resizeBoxColumnWidths(
        baseWidths,
        colCount,
        colIndex,
        initialWidth + delta,
      );
      setLiveWidths(currentWidths);
    };

    const handleUp = () => {
      document.body.classList.remove('neuron-dragging');
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      setResizingCol(null);

      const matchesProp = currentWidths.every(
        (w, idx) => w === normalizedPropWidths[idx],
      );
      if (matchesProp || currentWidths[colIndex] === initialWidth) {
        setLiveWidths(null);
        return;
      }

      onChangeRows(
        latestRowsRef.current,
        {
          colWidths: currentWidths,
          blurredCols: latestBlurredRef.current,
        },
        { discrete: true },
      );
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const resetColumnWidth = (colIndex: number) => {
    const nextWidths = resizeBoxColumnWidths(
      latestWidthsRef.current,
      colCount,
      colIndex,
      DEFAULT_BOX_COL_WIDTH,
    );
    setLiveWidths(null);
    onChangeRows(
      latestRowsRef.current,
      {
        colWidths: nextWidths,
        blurredCols: latestBlurredRef.current,
      },
      { discrete: true },
    );
  };

  // Drag column via 6-dot top handle
  const startColumnDrag = (e: React.PointerEvent, fromCol: number) => {
    e.preventDefault();
    e.stopPropagation();
    document.body.classList.add('neuron-dragging');
    setDraggingCol({ from: fromCol, over: fromCol });
    let currentOver = fromCol;

    const handleMove = (moveEvent: PointerEvent) => {
      const cells = colRefs.current;
      let targetCol = currentOver;
      for (let c = 0; c < colCount; c++) {
        const el = cells[c];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (moveEvent.clientX >= rect.left && moveEvent.clientX <= rect.right) {
          targetCol = c;
          break;
        }
        if (c === 0 && moveEvent.clientX < rect.left) {
          targetCol = 0;
          break;
        }
        if (c === colCount - 1 && moveEvent.clientX > rect.right) {
          targetCol = colCount - 1;
        }
      }
      if (targetCol !== currentOver) {
        currentOver = targetCol;
        setDraggingCol({ from: fromCol, over: targetCol });
      }
    };

    const handleUp = () => {
      document.body.classList.remove('neuron-dragging');
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      if (currentOver !== fromCol) {
        const nextRows = moveBoxColumn(latestRowsRef.current, fromCol, currentOver);
        const nextMeta = moveBoxColumnMeta(
          getCurrentMeta(),
          colCount,
          fromCol,
          currentOver,
        );
        onChangeRows(nextRows, nextMeta, { discrete: true });
      }
      setDraggingCol(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  // Drag row via 6-dot left handle
  const startRowDrag = (e: React.PointerEvent, fromRow: number) => {
    e.preventDefault();
    e.stopPropagation();
    document.body.classList.add('neuron-dragging');
    setDraggingRow({ from: fromRow, over: fromRow });
    let currentOver = fromRow;

    const handleMove = (moveEvent: PointerEvent) => {
      const trs = rowRefs.current;
      let targetRow = currentOver;
      for (let r = 0; r < latestRowsRef.current.length; r++) {
        const el = trs[r];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (moveEvent.clientY >= rect.top && moveEvent.clientY <= rect.bottom) {
          targetRow = r;
          break;
        }
        if (r === 0 && moveEvent.clientY < rect.top) {
          targetRow = 0;
          break;
        }
        if (
          r === latestRowsRef.current.length - 1 &&
          moveEvent.clientY > rect.bottom
        ) {
          targetRow = latestRowsRef.current.length - 1;
        }
      }
      if (targetRow !== currentOver) {
        currentOver = targetRow;
        setDraggingRow({ from: fromRow, over: targetRow });
      }
    };

    const handleUp = () => {
      document.body.classList.remove('neuron-dragging');
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      if (currentOver !== fromRow) {
        onChangeRows(
          moveBoxRow(latestRowsRef.current, fromRow, currentOver),
          getCurrentMeta(),
          { discrete: true },
        );
      }
      setDraggingRow(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  useEffect(() => {
    return () => {
      document.body.classList.remove('neuron-dragging');
    };
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateScrollMetrics = () => {
      const sw = el.scrollWidth;
      const cw = el.clientWidth;
      const maxScroll = Math.max(0, sw - cw);
      const canScroll = maxScroll > 2;
      if (!canScroll) {
        setScrollState((prev) =>
          prev.canScroll
            ? {
                canScroll: false,
                thumbLeftPct: 0,
                thumbWidthPct: 100,
                scrollLeft: 0,
                maxScroll: 0,
              }
            : prev,
        );
        return;
      }
      const thumbWidthPct = Math.max(14, Math.min(92, (cw / sw) * 100));
      const ratio = maxScroll > 0 ? el.scrollLeft / maxScroll : 0;
      const thumbLeftPct = ratio * (100 - thumbWidthPct);
      setScrollState({
        canScroll: true,
        thumbLeftPct,
        thumbWidthPct,
        scrollLeft: el.scrollLeft,
        maxScroll,
      });
    };

    updateScrollMetrics();
    el.addEventListener('scroll', updateScrollMetrics, { passive: true });
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(updateScrollMetrics)
        : null;
    ro?.observe(el);
    if (el.firstElementChild) {
      ro?.observe(el.firstElementChild);
    }

    return () => {
      el.removeEventListener('scroll', updateScrollMetrics);
      ro?.disconnect();
    };
  }, [totalWidth, colCount, rows.length, readOnly]);

  const handleScrollbarTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const scroller = scrollContainerRef.current;
    const track = scrollbarTrackRef.current;
    if (!scroller || !track) return;
    if ((e.target as HTMLElement).dataset.scrollThumb === 'true') return;

    const rect = track.getBoundingClientRect();
    const clickRatio = Math.max(
      0,
      Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)),
    );
    const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    scroller.scrollTo({ left: clickRatio * maxScroll, behavior: 'smooth' });
  };

  const handleScrollbarThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const scroller = scrollContainerRef.current;
    const track = scrollbarTrackRef.current;
    if (!scroller || !track) return;

    const startX = e.clientX;
    const startScrollLeft = scroller.scrollLeft;
    const maxScroll = Math.max(1, scroller.scrollWidth - scroller.clientWidth);
    const thumbPx = (scrollState.thumbWidthPct / 100) * track.clientWidth;
    const usableTrackPx = Math.max(1, track.clientWidth - thumbPx);

    document.body.classList.add('neuron-dragging');
    setIsDraggingScrollbar(true);

    const handleMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const nextScroll = startScrollLeft + (deltaX / usableTrackPx) * maxScroll;
      scroller.scrollLeft = Math.max(0, Math.min(maxScroll, nextScroll));
    };

    const handleUp = () => {
      document.body.classList.remove('neuron-dragging');
      setIsDraggingScrollbar(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const isEmptyBox = rows.every((r) => r.every((c) => c === ''));

  const dividerOffsets: number[] = [];
  let acc = 0;
  for (let c = 0; c < colCount; c++) {
    acc += widths[c] ?? DEFAULT_BOX_COL_WIDTH;
    dividerOffsets.push(acc);
  }

  return (
    <motion.div
      ref={boxRootRef}
      initial={{ opacity: 0, y: 6, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      data-testid={`table-box-${blockId}`}
      className="group/box relative my-4 w-full min-w-0"
      onMouseLeave={() => {
        setHoveredCol(null);
        setHoveredRow(null);
        setHoveredDivider(null);
      }}
      onPointerLeave={() => {
        setHoveredCol(null);
        setHoveredRow(null);
        setHoveredDivider(null);
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        ref={scrollContainerRef}
        data-testid={`table-box-scroll-${blockId}`}
        className="neuron-box-scroll w-full pb-1.5 pr-1.5"
      >
        <div className="relative inline-flex flex-col">
          {/* Top bar: column 6-dot drag handles + eye blur button + column delete + box delete */}
          {!readOnly && (
            <div className="flex h-6 items-center pl-7 pr-8">
              <div
                className="grid shrink-0"
                style={{
                  gridTemplateColumns: widths.map((w) => `${w}px`).join(' '),
                }}
              >
                {Array.from({ length: colCount }, (_, cIdx) => {
                  const isBlurred = blurredSet.has(cIdx);
                  const showHandle =
                    hoveredCol === cIdx ||
                    draggingCol?.from === cIdx ||
                    focusedCell?.c === cIdx;
                  const isDragged = draggingCol?.from === cIdx;
                  const isActiveDivider =
                    hoveredDivider === cIdx || resizingCol === cIdx;

                  return (
                    <div
                      key={`col-handle-${cIdx}`}
                      ref={(el) => {
                        colRefs.current[cIdx] = el;
                      }}
                      onMouseEnter={() => setHoveredCol(cIdx)}
                      onMouseLeave={() =>
                        setHoveredCol((prev) => (prev === cIdx ? null : prev))
                      }
                      className="relative flex h-6 items-center justify-center gap-0.5"
                    >
                      <button
                        type="button"
                        aria-label={`Drag column ${cIdx + 1}`}
                        data-testid={`box-col-handle-${cIdx}`}
                        onPointerDown={(e) => startColumnDrag(e, cIdx)}
                        className={`flex h-5 w-6 cursor-grab active:cursor-grabbing items-center justify-center rounded transition-opacity duration-150 ${
                          showHandle ? 'opacity-85 hover:opacity-100' : 'pointer-events-none opacity-0'
                        }`}
                        style={{
                          color: isDragged ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                        }}
                      >
                        <SixDotHorizontal />
                      </button>

                      <button
                        type="button"
                        aria-label={isBlurred ? `Unblur column ${cIdx + 1}` : `Blur column ${cIdx + 1}`}
                        aria-pressed={isBlurred}
                        title={isBlurred ? 'Unblur column' : 'Blur column'}
                        data-testid={`box-blur-col-${cIdx}`}
                        onClick={() => handleToggleBlurCol(cIdx)}
                        className={`flex h-5 w-5 cursor-pointer items-center justify-center rounded transition-all duration-150 ${
                          isBlurred
                            ? 'opacity-90 hover:opacity-100'
                            : showHandle
                              ? 'opacity-70 hover:!opacity-100 hover:text-[var(--neuron-accent)]'
                              : 'pointer-events-none opacity-0'
                        }`}
                        style={{
                          color: isBlurred ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                        }}
                      >
                        {isBlurred ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>

                      {colCount > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove column ${cIdx + 1}`}
                          data-testid={`box-remove-col-${cIdx}`}
                          onClick={() =>
                            onChangeRows(
                              removeBoxColumn(rows, cIdx),
                              removeBoxColumnMeta(getCurrentMeta(), colCount, cIdx),
                              { discrete: true },
                            )
                          }
                          className={`flex h-4 w-4 cursor-pointer items-center justify-center rounded transition-all duration-150 ${
                            hoveredCol === cIdx
                              ? 'opacity-65 hover:!opacity-100 hover:text-[var(--neuron-accent)]'
                              : 'pointer-events-none opacity-0'
                          }`}
                          style={{ color: 'var(--neuron-muted)' }}
                          title="Remove column"
                        >
                          <Minus className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}

                      <div
                        role="presentation"
                        aria-hidden="true"
                        onPointerDown={(e) => startColumnResize(e, cIdx)}
                        onDoubleClick={() => resetColumnWidth(cIdx)}
                        onMouseEnter={() => setHoveredDivider(cIdx)}
                        onMouseLeave={() =>
                          setHoveredDivider((prev) => (prev === cIdx ? null : prev))
                        }
                        className="absolute top-0.5 right-0 bottom-0.5 z-20 flex w-2 translate-x-1/2 cursor-col-resize items-center justify-center"
                      >
                        <span
                          className={`h-3 w-[1.5px] rounded-full transition-opacity duration-100 ${
                            isActiveDivider
                              ? 'opacity-100'
                              : 'opacity-0 group-hover/box:opacity-35'
                          }`}
                          style={{
                            backgroundColor: isActiveDivider
                              ? 'var(--neuron-accent)'
                              : 'var(--neuron-muted)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                aria-label="Delete box"
                title="Delete box"
                data-testid={`box-delete-${blockId}`}
                onClick={onDeleteBox}
                className="ml-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-transparent opacity-0 transition-all duration-150 group-hover/box:opacity-75 hover:border-[var(--neuron-block-outer-border)] hover:bg-[var(--neuron-block-control-bg)] hover:!opacity-100 hover:text-[var(--neuron-accent)] focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                style={{ color: 'var(--neuron-muted)' }}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="flex items-stretch">
            <div className="flex items-stretch">
              {!readOnly && (
                <div className="flex w-7 shrink-0 flex-col justify-around py-0.5 pr-1">
                  {rows.map((_, rIdx) => {
                    const showRowHandle =
                      hoveredRow === rIdx ||
                      draggingRow?.from === rIdx ||
                      focusedCell?.r === rIdx;
                    const isRowDragged = draggingRow?.from === rIdx;
                    return (
                      <div
                        key={`row-gutter-${rIdx}`}
                        onMouseEnter={() => setHoveredRow(rIdx)}
                        onMouseLeave={() =>
                          setHoveredRow((prev) => (prev === rIdx ? null : prev))
                        }
                        className="flex flex-1 items-center justify-end gap-0.5"
                      >
                        {rows.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remove row ${rIdx + 1}`}
                            data-testid={`box-remove-row-${rIdx}`}
                            onClick={() =>
                              onChangeRows(removeBoxRow(rows, rIdx), getCurrentMeta(), {
                                discrete: true,
                              })
                            }
                            className={`flex h-4 w-3.5 cursor-pointer items-center justify-center rounded transition-all duration-150 ${
                              hoveredRow === rIdx
                                ? 'opacity-65 hover:!opacity-100 hover:text-[var(--neuron-accent)]'
                                : 'pointer-events-none opacity-0'
                            }`}
                            style={{ color: 'var(--neuron-muted)' }}
                            title="Remove row"
                          >
                            <Minus className="h-2.5 w-2.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Drag row ${rIdx + 1}`}
                          data-testid={`box-row-handle-${rIdx}`}
                          onPointerDown={(e) => startRowDrag(e, rIdx)}
                          className={`flex h-6 w-3.5 cursor-grab active:cursor-grabbing items-center justify-center rounded transition-opacity duration-150 ${
                            showRowHandle ? 'opacity-85 hover:opacity-100' : 'pointer-events-none opacity-0'
                          }`}
                          style={{
                            color: isRowDragged ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                          }}
                        >
                          <SixDotVertical />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Rounded Opaque Box Container */}
              <div
                data-testid={`table-box-surface-${blockId}`}
                className="relative overflow-hidden rounded-xl border transition-[border-color,box-shadow] duration-150"
                style={{
                  borderColor: 'var(--neuron-block-outer-border)',
                  backgroundColor: 'var(--neuron-block-bg)',
                  boxShadow: 'var(--neuron-block-shadow)',
                }}
              >
                <table
                  className="table-fixed border-separate border-spacing-0 text-sm"
                  style={{ width: `${totalWidth}px` }}
                >
                  <colgroup>
                    {widths.map((w, cIdx) => (
                      <col key={`col-spec-${cIdx}`} style={{ width: `${w}px` }} />
                    ))}
                  </colgroup>
                  <tbody>
                    {rows.map((row, rIdx) => {
                      const isRowDragged = draggingRow?.from === rIdx;
                      const isRowDropTarget =
                        draggingRow !== null &&
                        draggingRow.over === rIdx &&
                        draggingRow.from !== rIdx;
                      const isLastRow = rIdx === rows.length - 1;

                      return (
                        <tr
                          key={`row-${rIdx}`}
                          ref={(el) => {
                            rowRefs.current[rIdx] = el;
                          }}
                          onMouseEnter={() => setHoveredRow(rIdx)}
                          onMouseLeave={() =>
                            setHoveredRow((prev) => (prev === rIdx ? null : prev))
                          }
                        >
                          {row.map((cell, cIdx) => {
                            const isFirstRow = rIdx === 0;
                            const isFirstCol = cIdx === 0;
                            const isLastCol = cIdx === colCount - 1;
                            const isColDragged = draggingCol?.from === cIdx;
                            const isColDropTarget =
                              draggingCol !== null &&
                              draggingCol.over === cIdx &&
                              draggingCol.from !== cIdx;
                            const isColBlurred = blurredSet.has(cIdx);
                            const highlighted = isColDragged || isRowDragged;
                            const dropHighlighted = isColDropTarget || isRowDropTarget;
                            const isCellFocused =
                              !readOnly &&
                              !isColBlurred &&
                              focusedCell?.r === rIdx &&
                              focusedCell?.c === cIdx;

                            const cornerRadiusClass = [
                              isFirstRow && isFirstCol ? 'rounded-tl-[11px]' : '',
                              isFirstRow && isLastCol ? 'rounded-tr-[11px]' : '',
                              isLastRow && isFirstCol ? 'rounded-bl-[11px]' : '',
                              isLastRow && isLastCol ? 'rounded-br-[11px]' : '',
                            ]
                              .filter(Boolean)
                              .join(' ');

                            const cellBg = highlighted
                              ? 'color-mix(in srgb, var(--neuron-accent) 20%, var(--neuron-surface) 80%)'
                              : dropHighlighted
                                ? 'color-mix(in srgb, var(--neuron-text) 10%, var(--neuron-surface) 90%)'
                                : isCellFocused
                                  ? 'var(--neuron-block-cell-focus)'
                                  : isFirstRow
                                    ? 'var(--neuron-block-header-bg)'
                                    : rIdx % 2 === 1
                                      ? 'var(--neuron-block-bg)'
                                      : 'var(--neuron-block-row-alt)';

                            return (
                              <td
                                key={`cell-${rIdx}-${cIdx}`}
                                data-col-index={cIdx}
                                data-blurred={isColBlurred ? 'true' : 'false'}
                                onMouseEnter={() => {
                                  setHoveredCol(cIdx);
                                  setHoveredRow(rIdx);
                                }}
                                className={`min-w-0 overflow-hidden p-0 align-top transition-colors duration-100 ${cornerRadiusClass} ${
                                  !isLastCol ? 'border-r' : ''
                                } ${!isLastRow ? 'border-b' : ''}`}
                                style={{
                                  borderColor:
                                    isFirstRow && !isLastRow
                                      ? 'var(--neuron-block-outer-border)'
                                      : 'var(--neuron-block-divider)',
                                  backgroundColor: cellBg,
                                  boxShadow: isCellFocused
                                    ? 'inset 0 0 0 1.5px color-mix(in srgb, var(--neuron-accent) 55%, transparent)'
                                    : undefined,
                                }}
                              >
                                <BoxCellEditor
                                  value={cell}
                                  rIdx={rIdx}
                                  cIdx={cIdx}
                                  isHeader={rIdx === 0}
                                  isFocusedCell={isCellFocused}
                                  isBlurred={isColBlurred}
                                  readOnly={readOnly}
                                  latexEnabled={latexEnabled}
                                  emojiVendor={emojiVendor}
                                  resolveEmoji={resolveEmoji}
                                  resolveFont={resolveFont}
                                  registerLineEl={(lIdx, el) => {
                                    const key = `${rIdx}-${cIdx}-${lIdx}`;
                                    if (el) cellLineRefs.current.set(key, el);
                                    else cellLineRefs.current.delete(key);
                                  }}
                                  focusLine={focusCellLine}
                                  pendingSelRef={pendingSelRef}
                                  consumeLocalEcho={(lIdx, bodyMd) =>
                                    consumeLocalEcho(rIdx, cIdx, lIdx, bodyMd)
                                  }
                                  onFocusCell={() => setFocusedCell({ r: rIdx, c: cIdx })}
                                  onBlurCell={() => {
                                    setFocusedCell((prev) =>
                                      prev && prev.r === rIdx && prev.c === cIdx
                                        ? null
                                        : prev,
                                    );
                                  }}
                                  onDomInputLine={(lIdx, el) =>
                                    handleDomInputLine(rIdx, cIdx, lIdx, el)
                                  }
                                  onToggleCheckboxLine={(lIdx) => {
                                    const targetLine = parseMarkdownLines(cell)[lIdx];
                                    if (!targetLine) return;
                                    const nextVal = toggleTaskCheckboxAtLine(
                                      cell,
                                      targetLine.start,
                                      targetLine.end,
                                    );
                                    if (nextVal !== null) {
                                      updateCell(rIdx, cIdx, nextVal, true);
                                    }
                                  }}
                                  onSyncSelectionLine={(lIdx, el) =>
                                    handleSyncSelectionLine(rIdx, cIdx, lIdx, el)
                                  }
                                  onKeyDownLine={(lIdx, e) => {
                                    const soundKind = classifyKeyEventForSound({
                                      key: e.key,
                                      metaKey: e.metaKey,
                                      ctrlKey: e.ctrlKey,
                                      altKey: e.altKey,
                                    });
                                    if (soundKind && sound !== 'off') {
                                      playTypingSound(sound, soundKind, soundVolume, {
                                        isRepeat: e.repeat,
                                      });
                                    }

                                    const lineEl = e.currentTarget;
                                    const parsedLines = parseMarkdownLines(cell);
                                    const parsed = parsedLines[lIdx];
                                    const { prefix, bodyMd, suffix } = parsed
                                      ? splitParsedLineParts(parsed)
                                      : { prefix: '', bodyMd: '', suffix: '' };
                                    const runs = inlineMarkdownToRuns(
                                      bodyMd,
                                      {},
                                      { latexEnabled },
                                    );
                                    const plainLen = runsToPlainText(runs).length;
                                    const vis = getVisibleSelectionOffsets(lineEl) ?? {
                                      start: plainLen,
                                      end: plainLen,
                                    };

                                    if (
                                      e.key === 'Escape' ||
                                      ((e.metaKey || e.ctrlKey) && e.key === 'Enter')
                                    ) {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      e.nativeEvent.stopImmediatePropagation?.();
                                      setCellSelection(null);
                                      setCellToolbarPos(null);
                                      if (onExitBelow) {
                                        onExitBelow();
                                      } else {
                                        lineEl.blur();
                                      }
                                      return;
                                    }

                                    const shortcut = matchEditorShortcut(e);
                                    if (shortcut) {
                                      const propMap: Partial<
                                        Record<string, InlineToggleProp>
                                      > = {
                                        'inline-bold': 'bold',
                                        'inline-italic': 'italic',
                                        'inline-underline': 'underline',
                                        'inline-strike': 'strike',
                                        'inline-highlight': 'highlight',
                                        'inline-wikilink': 'wikilink',
                                      };
                                      const prop = propMap[shortcut];
                                      if (prop && vis.start !== vis.end) {
                                        e.preventDefault();
                                        const rawLines = cell.split('\n');
                                        const nextRuns = toggleRunFormat(
                                          runs,
                                          vis.start,
                                          vis.end,
                                          prop,
                                        );
                                        rawLines[lIdx] =
                                          prefix +
                                          runsToInlineMarkdown(nextRuns) +
                                          suffix;
                                        pendingSelRef.current = {
                                          rIdx,
                                          cIdx,
                                          lIdx,
                                          start: vis.start,
                                          end: vis.end,
                                        };
                                        updateCell(rIdx, cIdx, rawLines.join('\n'), true);
                                        return;
                                      }
                                      if (
                                        shortcut === 'clear-inline' &&
                                        vis.start !== vis.end
                                      ) {
                                        e.preventDefault();
                                        const rawLines = cell.split('\n');
                                        const nextRuns = clearRunsFormat(
                                          runs,
                                          vis.start,
                                          vis.end,
                                        );
                                        rawLines[lIdx] =
                                          prefix +
                                          runsToInlineMarkdown(nextRuns) +
                                          suffix;
                                        pendingSelRef.current = {
                                          rIdx,
                                          cIdx,
                                          lIdx,
                                          start: vis.start,
                                          end: vis.end,
                                        };
                                        updateCell(rIdx, cIdx, rawLines.join('\n'), true);
                                        return;
                                      }
                                      if (shortcut === 'task-list') {
                                        e.preventDefault();
                                        const rawLines = cell.split('\n');
                                        rawLines[lIdx] = toggleRawLinePrefix(
                                          rawLines[lIdx] ?? '',
                                          'task',
                                        );
                                        pendingSelRef.current = {
                                          rIdx,
                                          cIdx,
                                          lIdx,
                                          start: vis.start,
                                          end: vis.end,
                                        };
                                        updateCell(rIdx, cIdx, rawLines.join('\n'), true);
                                        return;
                                      }
                                      if (
                                        shortcut === 'toggle-task' &&
                                        parsed?.kind === 'task'
                                      ) {
                                        e.preventDefault();
                                        const nextVal = toggleTaskCheckboxAtLine(
                                          cell,
                                          parsed.start,
                                          parsed.end,
                                        );
                                        if (nextVal !== null) {
                                          pendingSelRef.current = {
                                            rIdx,
                                            cIdx,
                                            lIdx,
                                            start: vis.start,
                                            end: vis.end,
                                          };
                                          updateCell(rIdx, cIdx, nextVal, true);
                                        }
                                        return;
                                      }
                                    }

                                    if (e.key === 'Tab') {
                                      e.preventDefault();
                                      setCellSelection(null);
                                      setCellToolbarPos(null);
                                      const totalCells = rows.length * colCount;
                                      const currentFlat = rIdx * colCount + cIdx;
                                      const step = e.shiftKey ? -1 : 1;
                                      let nextFlat = currentFlat + step;
                                      while (nextFlat >= 0 && nextFlat < totalCells) {
                                        const nr = Math.floor(nextFlat / colCount);
                                        const nc = nextFlat % colCount;
                                        if (!latestBlurredRef.current.includes(nc)) {
                                          focusCellLine(nr, nc, 0);
                                          break;
                                        }
                                        nextFlat += step;
                                      }
                                      return;
                                    }

                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      setCellSelection(null);
                                      setCellToolbarPos(null);
                                      const rawLines = cell.split('\n');
                                      if (
                                        parsed?.kind === 'task' &&
                                        plainLen === 0 &&
                                        vis.start === 0
                                      ) {
                                        // Unwrap empty task checkbox on Enter
                                        rawLines[lIdx] = suffix;
                                        pendingSelRef.current = {
                                          rIdx,
                                          cIdx,
                                          lIdx,
                                          start: 0,
                                          end: 0,
                                        };
                                        updateCell(rIdx, cIdx, rawLines.join('\n'), true);
                                        return;
                                      }
                                      const splitStart = splitRunsAt(runs, vis.start);
                                      const splitEnd = splitRunsAt(runs, vis.end);
                                      const beforeMd = runsToInlineMarkdown(
                                        splitStart.out.slice(0, splitStart.index),
                                      );
                                      const afterMd = runsToInlineMarkdown(
                                        splitEnd.out.slice(splitEnd.index),
                                      );
                                      let nextPrefix = '';
                                      if (parsed?.kind === 'task') {
                                        nextPrefix = `${parsed.indent}[] `;
                                      } else if (parsed?.kind === 'bullet') {
                                        nextPrefix = `${parsed.indent}${parsed.marker}`;
                                      } else if (parsed?.kind === 'ordered') {
                                        const num = parseInt(parsed.marker, 10) || 1;
                                        nextPrefix = `${parsed.indent}${num + 1}. `;
                                      } else if (parsed?.kind === 'quote') {
                                        nextPrefix = `${parsed.indent}> `;
                                      }
                                      const nextFirst = prefix + beforeMd + suffix;
                                      const nextSecond =
                                        nextPrefix + afterMd + suffix;
                                      rawLines.splice(lIdx, 1, nextFirst, nextSecond);
                                      pendingSelRef.current = {
                                        rIdx,
                                        cIdx,
                                        lIdx: lIdx + 1,
                                        start: 0,
                                        end: 0,
                                      };
                                      updateCell(rIdx, cIdx, rawLines.join('\n'), true);
                                      return;
                                    }

                                    if (e.key === 'ArrowUp') {
                                      if (lIdx > 0 && vis.start === 0 && vis.end === 0) {
                                        e.preventDefault();
                                        setCellSelection(null);
                                        setCellToolbarPos(null);
                                        focusCellLine(rIdx, cIdx, lIdx - 1);
                                        return;
                                      }
                                      if (
                                        lIdx === 0 &&
                                        rIdx > 0 &&
                                        vis.start === 0 &&
                                        vis.end === 0
                                      ) {
                                        e.preventDefault();
                                        setCellSelection(null);
                                        setCellToolbarPos(null);
                                        const prevLines = parseMarkdownLines(
                                          rows[rIdx - 1]?.[cIdx] ?? '',
                                        );
                                        focusCellLine(
                                          rIdx - 1,
                                          cIdx,
                                          Math.max(0, prevLines.length - 1),
                                        );
                                        return;
                                      }
                                    }

                                    if (e.key === 'ArrowDown') {
                                      if (
                                        lIdx < parsedLines.length - 1 &&
                                        vis.start === plainLen &&
                                        vis.end === plainLen
                                      ) {
                                        e.preventDefault();
                                        setCellSelection(null);
                                        setCellToolbarPos(null);
                                        focusCellLine(rIdx, cIdx, lIdx + 1, 0, 0);
                                        return;
                                      }
                                      if (
                                        lIdx === parsedLines.length - 1 &&
                                        rIdx < rows.length - 1 &&
                                        vis.start === plainLen &&
                                        vis.end === plainLen
                                      ) {
                                        e.preventDefault();
                                        setCellSelection(null);
                                        setCellToolbarPos(null);
                                        focusCellLine(rIdx + 1, cIdx, 0);
                                        return;
                                      }
                                    }

                                    if (
                                      e.key === 'Backspace' &&
                                      vis.start === 0 &&
                                      vis.end === 0
                                    ) {
                                      if (parsed?.kind === 'task') {
                                        e.preventDefault();
                                        const rawLines = cell.split('\n');
                                        rawLines[lIdx] = bodyMd + suffix;
                                        pendingSelRef.current = {
                                          rIdx,
                                          cIdx,
                                          lIdx,
                                          start: 0,
                                          end: 0,
                                        };
                                        updateCell(rIdx, cIdx, rawLines.join('\n'), true);
                                        return;
                                      }
                                      if (lIdx > 0) {
                                        e.preventDefault();
                                        const prevParsed = parsedLines[lIdx - 1];
                                        const prevParts =
                                          splitParsedLineParts(prevParsed);
                                        const prevRuns = inlineMarkdownToRuns(
                                          prevParts.bodyMd,
                                          {},
                                          { latexEnabled },
                                        );
                                        const prevLen = runsToPlainText(prevRuns).length;
                                        const merged = [...prevRuns, ...runs];
                                        const rawLines = cell.split('\n');
                                        rawLines.splice(
                                          lIdx - 1,
                                          2,
                                          prevParts.prefix +
                                            runsToInlineMarkdown(merged) +
                                            prevParts.suffix,
                                        );
                                        pendingSelRef.current = {
                                          rIdx,
                                          cIdx,
                                          lIdx: lIdx - 1,
                                          start: prevLen,
                                          end: prevLen,
                                        };
                                        updateCell(rIdx, cIdx, rawLines.join('\n'), true);
                                        return;
                                      }
                                      if (
                                        isEmptyBox &&
                                        rIdx === 0 &&
                                        cIdx === 0 &&
                                        lIdx === 0 &&
                                        cell === ''
                                      ) {
                                        e.preventDefault();
                                        onDeleteBox();
                                      }
                                    }
                                  }}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Full-height vertical column resize handles along column borders */}
                {!readOnly &&
                  dividerOffsets.map((leftPx, cIdx) => {
                    const isLastDivider = cIdx === colCount - 1;
                    const isActive =
                      hoveredDivider === cIdx || resizingCol === cIdx;
                    return (
                      <div
                        key={`col-resize-${cIdx}`}
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={`Resize column ${cIdx + 1}`}
                        title="Drag to resize column (double-click to reset)"
                        data-testid={`box-col-resize-${cIdx}`}
                        onPointerDown={(e) => startColumnResize(e, cIdx)}
                        onDoubleClick={() => resetColumnWidth(cIdx)}
                        onMouseEnter={() => {
                          setHoveredDivider(cIdx);
                          setHoveredCol(cIdx);
                        }}
                        onMouseLeave={() =>
                          setHoveredDivider((prev) => (prev === cIdx ? null : prev))
                        }
                        className="absolute top-0 bottom-0 z-20 flex w-2.5 cursor-col-resize items-stretch justify-center"
                        style={{
                          left: `${leftPx}px`,
                          transform: isLastDivider
                            ? 'translateX(-85%)'
                            : 'translateX(-50%)',
                        }}
                      >
                        <span
                          className={`h-full w-[2px] transition-opacity duration-100 ${
                            isActive ? 'opacity-90' : 'opacity-0'
                          }`}
                          style={{ backgroundColor: 'var(--neuron-accent)' }}
                        />
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Right edge hover "+" strip: appends a column */}
            {!readOnly && (
              <div className="ml-1.5 flex w-6.5 shrink-0 flex-col">
                <button
                  type="button"
                  aria-label="Add column"
                  title="Add column"
                  data-testid="box-add-col"
                  onClick={() =>
                    onChangeRows(
                      addBoxColumn(rows),
                      addBoxColumnMeta(getCurrentMeta(), colCount),
                      { discrete: true },
                    )
                  }
                  className="neuron-btn-pop flex h-full w-full cursor-pointer items-center justify-center rounded-lg border opacity-0 transition-opacity duration-150 group-hover/box:opacity-80 hover:!opacity-100 hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                  style={{
                    borderColor: 'var(--neuron-block-outer-border)',
                    color: 'var(--neuron-muted)',
                    backgroundColor: 'var(--neuron-block-control-bg)',
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Bottom edge hover "+" strip: appends a row */}
          {!readOnly && (
            <div className="mt-1.5 pl-7 pr-8">
              <button
                type="button"
                aria-label="Add row"
                title="Add row"
                data-testid="box-add-row"
                onClick={() =>
                  onChangeRows(addBoxRow(rows), getCurrentMeta(), { discrete: true })
                }
                className="neuron-btn-pop flex h-6 w-full cursor-pointer items-center justify-center rounded-lg border opacity-0 transition-opacity duration-150 group-hover/box:opacity-80 hover:!opacity-100 hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                style={{
                  borderColor: 'var(--neuron-block-outer-border)',
                  color: 'var(--neuron-muted)',
                  backgroundColor: 'var(--neuron-block-control-bg)',
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {scrollState.canScroll && (
        <div className={`mt-1.5 ${readOnly ? '' : 'pl-7 pr-8'}`}>
          <div
            ref={scrollbarTrackRef}
            role="scrollbar"
            aria-orientation="horizontal"
            aria-label="Scroll table horizontally"
            aria-valuemin={0}
            aria-valuemax={Math.round(scrollState.maxScroll)}
            aria-valuenow={Math.round(scrollState.scrollLeft)}
            data-testid={`box-hscroll-bar-${blockId}`}
            onPointerDown={handleScrollbarTrackPointerDown}
            className="relative h-2.5 w-full cursor-pointer rounded-full transition-colors"
            style={{
              backgroundColor:
                'color-mix(in srgb, var(--neuron-border) 55%, transparent)',
            }}
          >
            <div
              data-scroll-thumb="true"
              data-testid={`box-hscroll-thumb-${blockId}`}
              onPointerDown={handleScrollbarThumbPointerDown}
              className="absolute top-0 bottom-0 cursor-grab rounded-full transition-[background-color] duration-150 active:cursor-grabbing"
              style={{
                left: `${scrollState.thumbLeftPct}%`,
                width: `${scrollState.thumbWidthPct}%`,
                backgroundColor: isDraggingScrollbar
                  ? 'var(--neuron-accent)'
                  : 'color-mix(in srgb, var(--neuron-text) 32%, var(--neuron-border))',
              }}
            />
          </div>
        </div>
      )}

      {/* Floating Selection Toolbar for rich formatting & tick boxes inside Table Box cells */}
      {!readOnly && cellSelection && cellToolbarPos && (
        <SelectionToolbar
          position={cellToolbarPos}
          palette={palette}
          formatting={cellFormattingState}
          onBold={() => applyCellInlineToggle('bold')}
          onItalic={() => applyCellInlineToggle('italic')}
          onUnderline={() => applyCellInlineToggle('underline')}
          onStrike={() => applyCellInlineToggle('strike')}
          onHighlight={() => applyCellInlineToggle('highlight')}
          onWikilink={() => applyCellInlineToggle('wikilink')}
          onClearFormat={applyCellClearFormat}
          onTask={applyCellTaskToggle}
          onAlign={applyCellAlign}
          availableFonts={availableFonts}
          onApplyFont={applyCellFont}
          onApplyColor={applyCellColor}
        />
      )}
    </motion.div>
  );
}
