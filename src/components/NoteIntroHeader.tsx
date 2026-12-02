import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Hash, Plus, Smile, X } from 'lucide-react';
import type {
  ColorPalette,
  EmojiVendorOption,
  FontOption,
  HarperDialectId,
  Note,
  TextAlignMode,
} from '../types/neuron';
import { resolveFontCssFamily } from '../data/palettes';
import { getEmojiImageUrls } from '../utils/emojiVendor';
import {
  computeSyncLintIssues,
  filterAndSortIssues,
  harperEngine,
  type HarperSuggestion,
  type NeuronLintIssue,
} from '../utils/harperEngine';
import {
  applyAlignmentToRawLine,
  extractLineAlignmentParts,
} from '../utils/obsidianMarkdown';
import { matchEditorShortcut } from '../utils/shortcuts';
import { getNoteTags, normalizeTagText, rankTagSuggestions } from '../utils/tags';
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
  replaceVisibleRangeInRuns,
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
  type StyledRun,
} from '../utils/wysiwygMarkdown';
import { EmojiGlyph } from './EmojiGlyph';
import { HarperLintOverlay } from './HarperLintOverlay';
import { HarperLintPopover, type HarperPopoverState } from './HarperLintPopover';
import { NoteEmojiPicker } from './NoteEmojiPicker';
import {
  SelectionToolbar,
  type SelectionToolbarPosition,
} from './SelectionToolbar';
import type { SelectionFormattingState } from '../utils/selectionFormatting';

const EMPTY_WORD_SET = new Set<string>();

interface NoteIntroHeaderProps {
  note: Note;
  palette: ColorPalette;
  availableFonts?: FontOption[];
  emojiVendor: EmojiVendorOption;
  existingTags: string[];
  spellcheckEnabled?: boolean;
  harperDialect?: HarperDialectId;
  harperLintConfig?: Record<string, boolean>;
  customDictionary?: string[];
  latexEnabled?: boolean;
  readOnly?: boolean;
  onAddCustomWord?: (word: string) => void;
  onDisableHarperRule?: (ruleKey: string) => void;
  onUpdateTitle: (nextTitle: string) => void;
  onUpdateDescription: (nextDescription: string) => void;
  onUpdateIcon: (nextIcon?: string) => void;
  onUpdateTags: (nextTags: string[]) => void;
  onSearchTag: (tag: string) => void;
  onFocusBody: () => void;
}

type ActiveIntroSelection =
  | {
      target: 'title';
      start: number;
      end: number;
    }
  | {
      target: 'description';
      lineIndex: number;
      start: number;
      end: number;
    };

function summarizeSingleRunsSelection(
  runs: StyledRun[],
  start: number,
  end: number,
  align: TextAlignMode,
): SelectionFormattingState {
  const s = Math.max(0, Math.min(start, end));
  const e = Math.max(s, Math.max(start, end));
  if (s === e) {
    return {
      bold: false,
      italic: false,
      underline: false,
      strike: false,
      highlight: false,
      wikilink: false,
      quote: false,
      textAlign: align,
    };
  }
  const first = splitRunsAt(runs, s);
  const second = splitRunsAt(first.out, e);
  const slice = second.out
    .slice(first.index, second.index)
    .filter((r) => r.text.length > 0);
  if (slice.length === 0) {
    return {
      bold: false,
      italic: false,
      underline: false,
      strike: false,
      highlight: false,
      wikilink: false,
      quote: false,
      textAlign: align,
    };
  }
  const firstColor = slice[0].color;
  const activeColor =
    firstColor &&
    slice.every(
      (r) => r.color && r.color.toLowerCase() === firstColor.toLowerCase(),
    )
      ? firstColor
      : undefined;
  const firstFont = slice[0].font;
  const activeFont =
    firstFont &&
    slice.every(
      (r) => r.font && r.font.toLowerCase() === firstFont.toLowerCase(),
    )
      ? firstFont
      : undefined;

  return {
    bold: slice.every((r) => Boolean(r.bold)),
    italic: slice.every((r) => Boolean(r.italic)),
    underline: slice.every((r) => Boolean(r.underline)),
    strike: slice.every((r) => Boolean(r.strike)),
    highlight: slice.every((r) => Boolean(r.highlight)),
    wikilink: slice.every((r) => Boolean(r.wikilink)),
    quote: false,
    activeColor,
    activeFont,
    textAlign: align,
  };
}

function computeToolbarPosFromRange(range: Range): SelectionToolbarPosition | null {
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

interface IntroDescLineProps {
  lineIndex: number;
  rawLine: string;
  readOnly: boolean;
  showPlaceholder: boolean;
  latexEnabled: boolean;
  emojiVendor: EmojiVendorOption;
  resolveEmoji: EmojiResolver;
  resolveFont: FontCssResolver;
  registerEl: (lineIndex: number, el: HTMLDivElement | null) => void;
  pendingSelRef: React.MutableRefObject<{
    lineIndex: number;
    start: number;
    end: number;
  } | null>;
  consumeLocalEcho: (lineIndex: number, coreMd: string) => boolean;
  onInputLine: (lineIndex: number, el: HTMLDivElement) => void;
  onKeyDownLine: (
    lineIndex: number,
    e: React.KeyboardEvent<HTMLDivElement>,
  ) => void;
  onSyncSelection: (lineIndex: number, el: HTMLDivElement) => void;
  onBlurLine: () => void;
}

function IntroDescLine({
  lineIndex,
  rawLine,
  readOnly,
  showPlaceholder,
  latexEnabled,
  emojiVendor,
  resolveEmoji,
  resolveFont,
  registerEl,
  pendingSelRef,
  consumeLocalEcho,
  onInputLine,
  onKeyDownLine,
  onSyncSelection,
  onBlurLine,
}: IntroDescLineProps) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const lastVendorRef = useRef(emojiVendor.id);
  const lastFontSigRef = useRef<FontCssResolver>(resolveFont);
  const isComposingRef = useRef(false);

  const { core, align } = useMemo(
    () => extractLineAlignmentParts(rawLine),
    [rawLine],
  );
  const plainText = useMemo(
    () => runsToPlainText(inlineMarkdownToRuns(core, {}, { latexEnabled })),
    [core, latexEnabled],
  );

  useLayoutEffect(() => {
    const el = elRef.current;
    if (!el || isComposingRef.current) return;

    const vendorChanged = lastVendorRef.current !== emojiVendor.id;
    const fontChanged = lastFontSigRef.current !== resolveFont;
    const isFocused = document.activeElement === el;
    const hasPending = pendingSelRef.current?.lineIndex === lineIndex;
    const wasEcho = consumeLocalEcho(lineIndex, core);

    if (!wasEcho || vendorChanged || fontChanged || hasPending || !isFocused) {
      const domRuns = domToRuns(el as unknown as DomNodeLike);
      const targetRuns = inlineMarkdownToRuns(core, {}, { latexEnabled });
      if (!runsEqual(domRuns, targetRuns) || vendorChanged || fontChanged) {
        let preserveSel: { start: number; end: number } | null = null;
        if (!hasPending && isFocused) {
          preserveSel = getVisibleSelectionOffsets(el);
        }
        const html = inlineMarkdownToHtml(core, resolveEmoji, {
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
      lastFontSigRef.current = resolveFont;
    }

    const pending = pendingSelRef.current;
    if (pending && pending.lineIndex === lineIndex) {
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
    consumeLocalEcho,
    core,
    emojiVendor.id,
    latexEnabled,
    lineIndex,
    pendingSelRef,
    resolveEmoji,
    resolveFont,
  ]);

  return (
    <div className="relative w-full">
      {showPlaceholder && plainText.length === 0 && !readOnly && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 select-none text-sm leading-relaxed opacity-35"
          style={{
            fontFamily: 'var(--neuron-font)',
            color: 'var(--neuron-muted)',
            textAlign: align ?? 'left',
          }}
        >
          add a description...
        </span>
      )}
      <div
        ref={(el) => {
          elRef.current = el;
          registerEl(lineIndex, el);
        }}
        contentEditable={!readOnly}
        suppressContentEditableWarning
        role={readOnly ? undefined : 'textbox'}
        aria-label={
          lineIndex === 0 ? 'Note description' : `Description line ${lineIndex + 1}`
        }
        data-intro-desc-line={lineIndex}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={(e) => {
          isComposingRef.current = false;
          onInputLine(lineIndex, e.currentTarget);
        }}
        onInput={(e) => {
          if (readOnly) return;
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
          onInputLine(lineIndex, el);
        }}
        onKeyDown={(e) => {
          if (!readOnly) onKeyDownLine(lineIndex, e);
        }}
        onKeyUp={(e) => {
          if (!readOnly) onSyncSelection(lineIndex, e.currentTarget);
        }}
        onMouseUp={(e) => {
          if (!readOnly) onSyncSelection(lineIndex, e.currentTarget);
        }}
        onClick={(e) => e.stopPropagation()}
        onBlur={onBlurLine}
        className="neuron-ce min-h-[1.5em] w-full break-words whitespace-pre-wrap text-sm leading-relaxed text-[var(--neuron-muted)] focus:outline-none"
        style={{
          fontFamily: 'var(--neuron-font)',
          caretColor: 'var(--neuron-accent)',
          textAlign: align ?? 'left',
        }}
      />
    </div>
  );
}

export function NoteIntroHeader({
  note,
  palette,
  availableFonts,
  emojiVendor,
  existingTags,
  spellcheckEnabled = true,
  harperDialect = 'american',
  harperLintConfig = {},
  customDictionary = [],
  latexEnabled = true,
  readOnly = false,
  onAddCustomWord,
  onDisableHarperRule,
  onUpdateTitle,
  onUpdateDescription,
  onUpdateIcon,
  onUpdateTags,
  onSearchTag,
  onFocusBody,
}: NoteIntroHeaderProps) {
  const [emojiPickerRect, setEmojiPickerRect] = useState<DOMRect | null>(null);
  const [addingTag, setAddingTag] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [activeTagSugIdx, setActiveTagSugIdx] = useState(0);
  const [navigatedTagSug, setNavigatedTagSug] = useState(false);
  const tagInputRef = useRef<HTMLInputElement | null>(null);
  const tagComposerRef = useRef<HTMLDivElement | null>(null);

  const introHeaderRef = useRef<HTMLDivElement | null>(null);
  const titleEditorRef = useRef<HTMLDivElement | null>(null);
  const [titleEditorEl, setTitleEditorEl] = useState<HTMLDivElement | null>(null);
  const [titleWrapperEl, setTitleWrapperEl] = useState<HTMLDivElement | null>(null);
  const titlePopoverRef = useRef<HTMLDivElement | null>(null);
  const [titlePopover, setTitlePopover] = useState<HarperPopoverState | null>(null);
  const [ignoredWords, setIgnoredWords] = useState<string[]>([]);
  const [ignoredIssueIds, setIgnoredIssueIds] = useState<string[]>([]);
  const [activeTypingOffset, setActiveTypingOffset] = useState<number | null>(null);
  const [harperReadyNonce, setHarperReadyNonce] = useState(0);
  const [harperTitleIssues, setHarperTitleIssues] = useState<{
    text: string;
    configSig: string;
    issues: NeuronLintIssue[];
  } | null>(null);
  const lintIdleTimerRef = useRef<number | null>(null);
  const titlePendingSelRef = useRef<{ start: number; end: number } | null>(null);
  const titleLocalEchoQueueRef = useRef<string[]>([]);
  const isTitleComposingRef = useRef(false);
  const lastTitleVendorRef = useRef(emojiVendor.id);

  // Description multi-line refs
  const descLineRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const descPendingSelRef = useRef<{
    lineIndex: number;
    start: number;
    end: number;
  } | null>(null);
  const descLocalEchoesRef = useRef<Map<number, string[]>>(new Map());

  // Shared floating selection toolbar for Title & Description
  const [activeSel, setActiveSel] = useState<ActiveIntroSelection | null>(null);
  const [toolbarPos, setToolbarPos] = useState<SelectionToolbarPosition | null>(
    null,
  );

  const resolveFont: FontCssResolver = useCallback(
    (fontId: string) => resolveFontCssFamily(fontId, availableFonts),
    [availableFonts],
  );
  const lastTitleFontResolverRef = useRef<FontCssResolver>(resolveFont);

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

  const rawTitle = (note.title ?? '').replace(/\r?\n/g, ' ');
  const {
    core: titleCore,
    suffix: titleSuffix,
    align: titleAlign,
  } = useMemo(() => extractLineAlignmentParts(rawTitle), [rawTitle]);
  const titleRuns = useMemo<StyledRun[]>(
    () => inlineMarkdownToRuns(titleCore, {}, { latexEnabled }),
    [latexEnabled, titleCore],
  );
  const titlePlainText = useMemo(() => runsToPlainText(titleRuns), [titleRuns]);

  const rawDescription = note.description ?? '';
  const descriptionLines = useMemo(
    () => (rawDescription ? rawDescription.split('\n') : ['']),
    [rawDescription],
  );

  useEffect(() => {
    setTitlePopover(null);
    setIgnoredWords([]);
    setIgnoredIssueIds([]);
    setActiveTypingOffset(null);
    setActiveSel(null);
    setToolbarPos(null);
    titleLocalEchoQueueRef.current = [];
    descLocalEchoesRef.current.clear();
  }, [note.id]);

  useEffect(() => {
    if (readOnly) {
      setTitlePopover(null);
      setActiveSel(null);
      setToolbarPos(null);
      setEmojiPickerRect(null);
      setAddingTag(false);
    }
  }, [readOnly]);

  useEffect(() => {
    const unsub = harperEngine.subscribe(() => {
      setHarperReadyNonce((n) => n + 1);
    });
    if (spellcheckEnabled) {
      void harperEngine.ensureLinter();
    }
    return unsub;
  }, [spellcheckEnabled]);

  useEffect(() => {
    return () => {
      if (lintIdleTimerRef.current !== null) {
        window.clearTimeout(lintIdleTimerRef.current);
      }
    };
  }, []);

  // Sync rich Title contentEditable DOM cleanly
  useLayoutEffect(() => {
    const el = titleEditorRef.current;
    if (!el || isTitleComposingRef.current) return;

    const vendorChanged = lastTitleVendorRef.current !== emojiVendor.id;
    const fontChanged = lastTitleFontResolverRef.current !== resolveFont;
    const isFocused = document.activeElement === el;
    const hasPending = Boolean(titlePendingSelRef.current);
    const echoIdx = titleLocalEchoQueueRef.current.indexOf(titleCore);
    const wasEcho = echoIdx !== -1;
    if (wasEcho) {
      titleLocalEchoQueueRef.current.splice(0, echoIdx + 1);
    }

    if (!wasEcho || vendorChanged || fontChanged || hasPending || !isFocused) {
      const domRuns = domToRuns(el as unknown as DomNodeLike);
      if (!runsEqual(domRuns, titleRuns) || vendorChanged || fontChanged) {
        let preserveSel: { start: number; end: number } | null = null;
        if (!hasPending && isFocused) {
          preserveSel = getVisibleSelectionOffsets(el);
        }
        const html = inlineMarkdownToHtml(titleCore, resolveEmoji, {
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
      lastTitleVendorRef.current = emojiVendor.id;
      lastTitleFontResolverRef.current = resolveFont;
    }

    const pending = titlePendingSelRef.current;
    if (pending) {
      titlePendingSelRef.current = null;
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
  }, [emojiVendor.id, latexEnabled, resolveEmoji, resolveFont, titleCore, titleRuns]);

  const customWordSet = useMemo(
    () => new Set(customDictionary.map((w) => w.trim().toLowerCase()).filter(Boolean)),
    [customDictionary],
  );
  const ignoredWordSet = useMemo(
    () => new Set(ignoredWords.map((w) => w.toLowerCase())),
    [ignoredWords],
  );
  const ignoredIssueSet = useMemo(() => new Set(ignoredIssueIds), [ignoredIssueIds]);

  const effectiveLintConfig = useMemo(
    () => ({
      ...harperLintConfig,
      SpellCheck: spellcheckEnabled,
    }),
    [harperLintConfig, spellcheckEnabled],
  );

  const configSig = useMemo(
    () =>
      JSON.stringify({
        d: harperDialect,
        s: spellcheckEnabled,
        c: effectiveLintConfig,
        w: [...customDictionary].sort(),
      }),
    [harperDialect, spellcheckEnabled, effectiveLintConfig, customDictionary],
  );

  useEffect(() => {
    if (readOnly || !spellcheckEnabled || !titlePlainText.trim()) {
      setHarperTitleIssues(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void harperEngine
        .lintLine(titleRuns, {
          dialect: harperDialect,
          grammarEnabled: false,
          lintConfig: effectiveLintConfig,
          customWords: customDictionary,
          customWordSet: EMPTY_WORD_SET,
          ignoredWordSet: EMPTY_WORD_SET,
          activeCaretInLine: null,
        })
        .then((issues) => {
          if (cancelled) return;
          setHarperTitleIssues({
            text: titlePlainText,
            configSig,
            issues,
          });
        })
        .catch(() => {
          // Leave synchronous offline fallback active
        });
    }, 55);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    configSig,
    customDictionary,
    effectiveLintConfig,
    harperDialect,
    harperReadyNonce,
    readOnly,
    spellcheckEnabled,
    titlePlainText,
    titleRuns,
  ]);

  const titleIssues = useMemo(() => {
    if (readOnly || !spellcheckEnabled || !titlePlainText.trim()) return [];
    let raw: NeuronLintIssue[];
    if (
      harperTitleIssues &&
      harperTitleIssues.text === titlePlainText &&
      harperTitleIssues.configSig === configSig
    ) {
      raw = filterAndSortIssues(
        harperTitleIssues.issues,
        [],
        customWordSet,
        ignoredWordSet,
        activeTypingOffset,
      );
    } else {
      raw = computeSyncLintIssues(titleRuns, {
        customWords: customWordSet,
        ignoredWords: ignoredWordSet,
        activeCaretInLine: activeTypingOffset,
        spellcheckEnabled: true,
        grammarEnabled: false,
        lintConfig: effectiveLintConfig,
      });
    }
    return raw.filter(
      (issue) => issue.severity === 'spelling' && !ignoredIssueSet.has(issue.id),
    );
  }, [
    activeTypingOffset,
    configSig,
    customWordSet,
    effectiveLintConfig,
    harperTitleIssues,
    ignoredIssueSet,
    ignoredWordSet,
    readOnly,
    spellcheckEnabled,
    titlePlainText,
    titleRuns,
  ]);

  const scheduleLintIdleReveal = () => {
    if (lintIdleTimerRef.current !== null) {
      window.clearTimeout(lintIdleTimerRef.current);
    }
    lintIdleTimerRef.current = window.setTimeout(() => {
      lintIdleTimerRef.current = null;
      setActiveTypingOffset(null);
    }, 640);
  };

  useEffect(() => {
    if (!titlePopover) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        titlePopoverRef.current?.contains(target) ||
        titleEditorRef.current?.contains(target)
      ) {
        return;
      }
      setTitlePopover(null);
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [titlePopover]);

  // Dismiss intro selection toolbar when clicking outside intro
  useEffect(() => {
    if (!activeSel) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-testid="selection-toolbar"]')) return;
      if (introHeaderRef.current?.contains(target)) return;
      setActiveSel(null);
      setToolbarPos(null);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [activeSel]);

  const openTitleIssuePopover = (caret: number) => {
    if (readOnly || !spellcheckEnabled || !titleEditorRef.current || !introHeaderRef.current) {
      setTitlePopover(null);
      return;
    }
    const matched = titleIssues.find(
      (issue) => caret >= issue.start && caret <= issue.end,
    );
    if (!matched) {
      setTitlePopover(null);
      return;
    }
    const range = findVisibleTextRangeInDom(
      titleEditorRef.current,
      matched.start,
      matched.end,
    );
    const headerRect = introHeaderRef.current.getBoundingClientRect();
    const targetRect =
      range?.getBoundingClientRect() ?? titleEditorRef.current.getBoundingClientRect();
    const top = Math.max(24, targetRect.bottom - headerRect.top + 8);
    const maxLeft = Math.max(0, headerRect.width - 288);
    const left = Math.max(0, Math.min(maxLeft, targetRect.left - headerRect.left));
    setTitlePopover({
      lineIndex: 0,
      issue: matched,
      top,
      left,
    });
  };

  const handleAcceptTitleSuggestion = (suggestion: HarperSuggestion) => {
    if (!titlePopover) return;
    const { issue } = titlePopover;
    const replacement = suggestion.kind === 'remove' ? '' : suggestion.text;
    const nextRuns = replaceVisibleRangeInRuns(
      titleRuns,
      issue.start,
      issue.end,
      replacement,
    );
    const nextCaret = issue.start + replacement.length;
    setTitlePopover(null);
    setActiveTypingOffset(null);
    titlePendingSelRef.current = { start: nextCaret, end: nextCaret };
    onUpdateTitle(runsToInlineMarkdown(nextRuns) + titleSuffix);
  };

  const syncTitleSelection = useCallback((el: HTMLDivElement, clicked = false) => {
    const vis = getVisibleSelectionOffsets(el);
    if (!vis) {
      setActiveSel(null);
      setToolbarPos(null);
      return;
    }
    if (vis.start !== vis.end) {
      setTitlePopover(null);
      setActiveSel({ target: 'title', start: vis.start, end: vis.end });
      const sel = window.getSelection();
      const range =
        sel && sel.rangeCount > 0 && el.contains(sel.focusNode)
          ? sel.getRangeAt(0)
          : findVisibleTextRangeInDom(el, vis.start, vis.end);
      setToolbarPos(range ? computeToolbarPosFromRange(range) : null);
    } else {
      setActiveSel(null);
      setToolbarPos(null);
      if (clicked) {
        setActiveTypingOffset(null);
        openTitleIssuePopover(vis.start);
      }
    }
  }, [openTitleIssuePopover]);

  const handleTitleDomInput = (el: HTMLDivElement) => {
    let nextRuns = domToRuns(el as unknown as DomNodeLike);
    const vis = getVisibleSelectionOffsets(el);
    const caret = vis?.end ?? runsToPlainText(nextRuns).length;

    const expanded = expandPlainRunsInlineShortcuts(nextRuns, caret, {
      latexEnabled,
    });
    if (expanded.changed) {
      nextRuns = expanded.runs;
      titlePendingSelRef.current = {
        start: expanded.visibleCaretOffset,
        end: expanded.visibleCaretOffset,
      };
    } else {
      const nextMd = runsToInlineMarkdown(nextRuns);
      titleLocalEchoQueueRef.current.push(nextMd);
    }

    const nextMd = runsToInlineMarkdown(nextRuns);
    setActiveTypingOffset(caret);
    scheduleLintIdleReveal();
    setTitlePopover(null);
    setActiveSel(null);
    setToolbarPos(null);
    onUpdateTitle(nextMd + titleSuffix);
  };

  // Description handlers
  const registerDescEl = useCallback((lineIndex: number, el: HTMLDivElement | null) => {
    if (el) descLineRefs.current.set(lineIndex, el);
    else descLineRefs.current.delete(lineIndex);
  }, []);

  const consumeDescEcho = useCallback((lineIndex: number, coreMd: string) => {
    const queue = descLocalEchoesRef.current.get(lineIndex);
    if (!queue || queue.length === 0) return false;
    const idx = queue.indexOf(coreMd);
    if (idx === -1) return false;
    queue.splice(0, idx + 1);
    if (queue.length === 0) descLocalEchoesRef.current.delete(lineIndex);
    return true;
  }, []);

  const commitDescriptionLines = useCallback(
    (nextLines: string[]) => {
      const joined = nextLines.join('\n');
      onUpdateDescription(joined);
    },
    [onUpdateDescription],
  );

  const handleDescInput = useCallback(
    (lineIndex: number, el: HTMLDivElement) => {
      const rawLine = descriptionLines[lineIndex] ?? '';
      const { suffix } = extractLineAlignmentParts(rawLine);
      let nextRuns = domToRuns(el as unknown as DomNodeLike);
      const vis = getVisibleSelectionOffsets(el);
      const caret = vis?.end ?? runsToPlainText(nextRuns).length;

      const expanded = expandPlainRunsInlineShortcuts(nextRuns, caret, {
        latexEnabled,
      });
      if (expanded.changed) {
        nextRuns = expanded.runs;
        descPendingSelRef.current = {
          lineIndex,
          start: expanded.visibleCaretOffset,
          end: expanded.visibleCaretOffset,
        };
      } else {
        const coreMd = runsToInlineMarkdown(nextRuns);
        const q = descLocalEchoesRef.current.get(lineIndex) ?? [];
        q.push(coreMd);
        descLocalEchoesRef.current.set(lineIndex, q);
      }

      const nextLines = [...descriptionLines];
      nextLines[lineIndex] = runsToInlineMarkdown(nextRuns) + suffix;
      setActiveSel(null);
      setToolbarPos(null);
      commitDescriptionLines(nextLines);
    },
    [commitDescriptionLines, descriptionLines, latexEnabled],
  );

  const syncDescSelection = useCallback((lineIndex: number, el: HTMLDivElement) => {
    const vis = getVisibleSelectionOffsets(el);
    if (!vis || vis.start === vis.end) {
      setActiveSel(null);
      setToolbarPos(null);
      return;
    }
    setActiveSel({
      target: 'description',
      lineIndex,
      start: vis.start,
      end: vis.end,
    });
    const sel = window.getSelection();
    const range =
      sel && sel.rangeCount > 0 && el.contains(sel.focusNode)
        ? sel.getRangeAt(0)
        : findVisibleTextRangeInDom(el, vis.start, vis.end);
    setToolbarPos(range ? computeToolbarPosFromRange(range) : null);
  }, []);

  // Formatting operations shared across Title & Description
  const applyIntroInlineToggle = useCallback(
    (prop: InlineToggleProp) => {
      if (!activeSel) return;
      if (activeSel.target === 'title') {
        const el = titleEditorRef.current;
        const liveRuns = el
          ? domToRuns(el as unknown as DomNodeLike)
          : titleRuns;
        const nextRuns = toggleRunFormat(
          liveRuns,
          activeSel.start,
          activeSel.end,
          prop,
        );
        titlePendingSelRef.current = {
          start: activeSel.start,
          end: activeSel.end,
        };
        onUpdateTitle(runsToInlineMarkdown(nextRuns) + titleSuffix);
        return;
      }

      const lineIdx = activeSel.lineIndex;
      const rawLine = descriptionLines[lineIdx] ?? '';
      const { core, suffix } = extractLineAlignmentParts(rawLine);
      const el = descLineRefs.current.get(lineIdx);
      const liveRuns = el
        ? domToRuns(el as unknown as DomNodeLike)
        : inlineMarkdownToRuns(core, {}, { latexEnabled });
      const nextRuns = toggleRunFormat(
        liveRuns,
        activeSel.start,
        activeSel.end,
        prop,
      );
      const nextLines = [...descriptionLines];
      nextLines[lineIdx] = runsToInlineMarkdown(nextRuns) + suffix;
      descPendingSelRef.current = {
        lineIndex: lineIdx,
        start: activeSel.start,
        end: activeSel.end,
      };
      commitDescriptionLines(nextLines);
    },
    [
      activeSel,
      commitDescriptionLines,
      descriptionLines,
      latexEnabled,
      onUpdateTitle,
      titleRuns,
      titleSuffix,
    ],
  );

  const applyIntroClearFormat = useCallback(() => {
    if (!activeSel) return;
    if (activeSel.target === 'title') {
      const el = titleEditorRef.current;
      const liveRuns = el
        ? domToRuns(el as unknown as DomNodeLike)
        : titleRuns;
      const nextRuns = clearRunsFormat(
        liveRuns,
        activeSel.start,
        activeSel.end,
      );
      titlePendingSelRef.current = {
        start: activeSel.start,
        end: activeSel.end,
      };
      onUpdateTitle(runsToInlineMarkdown(nextRuns) + titleSuffix);
      return;
    }

    const lineIdx = activeSel.lineIndex;
    const rawLine = descriptionLines[lineIdx] ?? '';
    const { core, suffix } = extractLineAlignmentParts(rawLine);
    const el = descLineRefs.current.get(lineIdx);
    const liveRuns = el
      ? domToRuns(el as unknown as DomNodeLike)
      : inlineMarkdownToRuns(core, {}, { latexEnabled });
    const nextRuns = clearRunsFormat(liveRuns, activeSel.start, activeSel.end);
    const nextLines = [...descriptionLines];
    nextLines[lineIdx] = runsToInlineMarkdown(nextRuns) + suffix;
    descPendingSelRef.current = {
      lineIndex: lineIdx,
      start: activeSel.start,
      end: activeSel.end,
    };
    commitDescriptionLines(nextLines);
  }, [
    activeSel,
    commitDescriptionLines,
    descriptionLines,
    latexEnabled,
    onUpdateTitle,
    titleRuns,
    titleSuffix,
  ]);

  const applyIntroColor = useCallback(
    (hex: string | null) => {
      if (!activeSel) return;
      if (activeSel.target === 'title') {
        const el = titleEditorRef.current;
        const liveRuns = el
          ? domToRuns(el as unknown as DomNodeLike)
          : titleRuns;
        const nextRuns = applyRunColor(
          liveRuns,
          activeSel.start,
          activeSel.end,
          hex,
        );
        titlePendingSelRef.current = {
          start: activeSel.start,
          end: activeSel.end,
        };
        onUpdateTitle(runsToInlineMarkdown(nextRuns) + titleSuffix);
        return;
      }

      const lineIdx = activeSel.lineIndex;
      const rawLine = descriptionLines[lineIdx] ?? '';
      const { core, suffix } = extractLineAlignmentParts(rawLine);
      const el = descLineRefs.current.get(lineIdx);
      const liveRuns = el
        ? domToRuns(el as unknown as DomNodeLike)
        : inlineMarkdownToRuns(core, {}, { latexEnabled });
      const nextRuns = applyRunColor(
        liveRuns,
        activeSel.start,
        activeSel.end,
        hex,
      );
      const nextLines = [...descriptionLines];
      nextLines[lineIdx] = runsToInlineMarkdown(nextRuns) + suffix;
      descPendingSelRef.current = {
        lineIndex: lineIdx,
        start: activeSel.start,
        end: activeSel.end,
      };
      commitDescriptionLines(nextLines);
    },
    [
      activeSel,
      commitDescriptionLines,
      descriptionLines,
      latexEnabled,
      onUpdateTitle,
      titleRuns,
      titleSuffix,
    ],
  );

  const applyIntroFont = useCallback(
    (fontId: string | null) => {
      if (!activeSel) return;
      if (activeSel.target === 'title') {
        const el = titleEditorRef.current;
        const liveRuns = el
          ? domToRuns(el as unknown as DomNodeLike)
          : titleRuns;
        const nextRuns = applyRunFont(
          liveRuns,
          activeSel.start,
          activeSel.end,
          fontId,
        );
        titlePendingSelRef.current = {
          start: activeSel.start,
          end: activeSel.end,
        };
        onUpdateTitle(runsToInlineMarkdown(nextRuns) + titleSuffix);
        return;
      }

      const lineIdx = activeSel.lineIndex;
      const rawLine = descriptionLines[lineIdx] ?? '';
      const { core, suffix } = extractLineAlignmentParts(rawLine);
      const el = descLineRefs.current.get(lineIdx);
      const liveRuns = el
        ? domToRuns(el as unknown as DomNodeLike)
        : inlineMarkdownToRuns(core, {}, { latexEnabled });
      const nextRuns = applyRunFont(
        liveRuns,
        activeSel.start,
        activeSel.end,
        fontId,
      );
      const nextLines = [...descriptionLines];
      nextLines[lineIdx] = runsToInlineMarkdown(nextRuns) + suffix;
      descPendingSelRef.current = {
        lineIndex: lineIdx,
        start: activeSel.start,
        end: activeSel.end,
      };
      commitDescriptionLines(nextLines);
    },
    [
      activeSel,
      commitDescriptionLines,
      descriptionLines,
      latexEnabled,
      onUpdateTitle,
      titleRuns,
      titleSuffix,
    ],
  );

  const applyIntroAlign = useCallback(
    (align: TextAlignMode) => {
      if (!activeSel) return;
      if (activeSel.target === 'title') {
        titlePendingSelRef.current = {
          start: activeSel.start,
          end: activeSel.end,
        };
        onUpdateTitle(applyAlignmentToRawLine(rawTitle, align));
        return;
      }
      const lineIdx = activeSel.lineIndex;
      const nextLines = [...descriptionLines];
      nextLines[lineIdx] = applyAlignmentToRawLine(nextLines[lineIdx] ?? '', align);
      descPendingSelRef.current = {
        lineIndex: lineIdx,
        start: activeSel.start,
        end: activeSel.end,
      };
      commitDescriptionLines(nextLines);
    },
    [
      activeSel,
      commitDescriptionLines,
      descriptionLines,
      onUpdateTitle,
      rawTitle,
    ],
  );

  const activeFormattingState = useMemo<SelectionFormattingState | undefined>(() => {
    if (!activeSel) return undefined;
    if (activeSel.target === 'title') {
      return summarizeSingleRunsSelection(
        titleRuns,
        activeSel.start,
        activeSel.end,
        titleAlign ?? 'left',
      );
    }
    const rawLine = descriptionLines[activeSel.lineIndex] ?? '';
    const { core, align } = extractLineAlignmentParts(rawLine);
    const runs = inlineMarkdownToRuns(core, {}, { latexEnabled });
    return summarizeSingleRunsSelection(
      runs,
      activeSel.start,
      activeSel.end,
      align ?? 'left',
    );
  }, [activeSel, descriptionLines, latexEnabled, titleAlign, titleRuns]);

  const handleTitleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (readOnly) return;
    if (e.key === 'Escape' && titlePopover) {
      e.preventDefault();
      setTitlePopover(null);
      return;
    }

    const shortcut = matchEditorShortcut(e);
    if (shortcut) {
      const el = titleEditorRef.current;
      const vis = el ? getVisibleSelectionOffsets(el) : null;
      if (vis && vis.start !== vis.end) {
        if (shortcut === 'inline-bold') {
          e.preventDefault();
          const next = toggleRunFormat(titleRuns, vis.start, vis.end, 'bold');
          titlePendingSelRef.current = { start: vis.start, end: vis.end };
          onUpdateTitle(runsToInlineMarkdown(next) + titleSuffix);
          return;
        }
        if (shortcut === 'inline-italic') {
          e.preventDefault();
          const next = toggleRunFormat(titleRuns, vis.start, vis.end, 'italic');
          titlePendingSelRef.current = { start: vis.start, end: vis.end };
          onUpdateTitle(runsToInlineMarkdown(next) + titleSuffix);
          return;
        }
        if (shortcut === 'inline-underline') {
          e.preventDefault();
          const next = toggleRunFormat(titleRuns, vis.start, vis.end, 'underline');
          titlePendingSelRef.current = { start: vis.start, end: vis.end };
          onUpdateTitle(runsToInlineMarkdown(next) + titleSuffix);
          return;
        }
        if (shortcut === 'inline-strike') {
          e.preventDefault();
          const next = toggleRunFormat(titleRuns, vis.start, vis.end, 'strike');
          titlePendingSelRef.current = { start: vis.start, end: vis.end };
          onUpdateTitle(runsToInlineMarkdown(next) + titleSuffix);
          return;
        }
        if (shortcut === 'inline-highlight') {
          e.preventDefault();
          const next = toggleRunFormat(titleRuns, vis.start, vis.end, 'highlight');
          titlePendingSelRef.current = { start: vis.start, end: vis.end };
          onUpdateTitle(runsToInlineMarkdown(next) + titleSuffix);
          return;
        }
        if (shortcut === 'inline-wikilink') {
          e.preventDefault();
          const next = toggleRunFormat(titleRuns, vis.start, vis.end, 'wikilink');
          titlePendingSelRef.current = { start: vis.start, end: vis.end };
          onUpdateTitle(runsToInlineMarkdown(next) + titleSuffix);
          return;
        }
        if (shortcut === 'clear-inline') {
          e.preventDefault();
          const next = clearRunsFormat(titleRuns, vis.start, vis.end);
          titlePendingSelRef.current = { start: vis.start, end: vis.end };
          onUpdateTitle(runsToInlineMarkdown(next) + titleSuffix);
          return;
        }
      }
    }

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      setTitlePopover(null);
      setActiveSel(null);
      setToolbarPos(null);
      const firstDesc = descLineRefs.current.get(0);
      if (firstDesc) {
        firstDesc.focus();
      } else {
        onFocusBody();
      }
    }
  };

  const handleDescKeyDown = (
    lineIndex: number,
    e: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    if (readOnly) return;
    const el = e.currentTarget;
    const rawLine = descriptionLines[lineIndex] ?? '';
    const { core, suffix } = extractLineAlignmentParts(rawLine);
    const runs = inlineMarkdownToRuns(core, {}, { latexEnabled });
    const plainLen = runsToPlainText(runs).length;
    const vis = getVisibleSelectionOffsets(el) ?? { start: plainLen, end: plainLen };

    const shortcut = matchEditorShortcut(e);
    if (shortcut && vis.start !== vis.end) {
      const propMap: Partial<Record<string, InlineToggleProp>> = {
        'inline-bold': 'bold',
        'inline-italic': 'italic',
        'inline-underline': 'underline',
        'inline-strike': 'strike',
        'inline-highlight': 'highlight',
        'inline-wikilink': 'wikilink',
      };
      const prop = propMap[shortcut];
      if (prop) {
        e.preventDefault();
        const nextRuns = toggleRunFormat(runs, vis.start, vis.end, prop);
        const nextLines = [...descriptionLines];
        nextLines[lineIndex] = runsToInlineMarkdown(nextRuns) + suffix;
        descPendingSelRef.current = { lineIndex, start: vis.start, end: vis.end };
        commitDescriptionLines(nextLines);
        return;
      }
      if (shortcut === 'clear-inline') {
        e.preventDefault();
        const nextRuns = clearRunsFormat(runs, vis.start, vis.end);
        const nextLines = [...descriptionLines];
        nextLines[lineIndex] = runsToInlineMarkdown(nextRuns) + suffix;
        descPendingSelRef.current = { lineIndex, start: vis.start, end: vis.end };
        commitDescriptionLines(nextLines);
        return;
      }
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const splitStart = splitRunsAt(runs, vis.start);
      const splitEnd = splitRunsAt(runs, vis.end);
      const beforeRuns = splitStart.out.slice(0, splitStart.index);
      const afterRuns = splitEnd.out.slice(splitEnd.index);
      const nextLines = [...descriptionLines];
      nextLines.splice(
        lineIndex,
        1,
        runsToInlineMarkdown(beforeRuns) + suffix,
        runsToInlineMarkdown(afterRuns) + suffix,
      );
      descPendingSelRef.current = { lineIndex: lineIndex + 1, start: 0, end: 0 };
      setActiveSel(null);
      setToolbarPos(null);
      commitDescriptionLines(nextLines);
      return;
    }

    if (
      e.key === 'Backspace' &&
      vis.start === 0 &&
      vis.end === 0 &&
      lineIndex > 0
    ) {
      e.preventDefault();
      const prevRaw = descriptionLines[lineIndex - 1] ?? '';
      const prevParts = extractLineAlignmentParts(prevRaw);
      const prevRuns = inlineMarkdownToRuns(prevParts.core, {}, { latexEnabled });
      const prevLen = runsToPlainText(prevRuns).length;
      const mergedRuns = [...prevRuns, ...runs];
      const nextLines = [...descriptionLines];
      nextLines.splice(
        lineIndex - 1,
        2,
        runsToInlineMarkdown(mergedRuns) + prevParts.suffix,
      );
      descPendingSelRef.current = {
        lineIndex: lineIndex - 1,
        start: prevLen,
        end: prevLen,
      };
      setActiveSel(null);
      setToolbarPos(null);
      commitDescriptionLines(nextLines);
      return;
    }

    if (e.key === 'ArrowUp' && vis.start === 0 && vis.end === 0) {
      e.preventDefault();
      setActiveSel(null);
      setToolbarPos(null);
      if (lineIndex > 0) {
        const prevEl = descLineRefs.current.get(lineIndex - 1);
        if (prevEl) {
          const prevPlainLen = runsToPlainText(
            domToRuns(prevEl as unknown as DomNodeLike),
          ).length;
          prevEl.focus();
          setVisibleSelectionOffsets(prevEl, prevPlainLen, prevPlainLen);
        }
      } else if (titleEditorRef.current) {
        titleEditorRef.current.focus();
        setVisibleSelectionOffsets(
          titleEditorRef.current,
          titlePlainText.length,
          titlePlainText.length,
        );
      }
      return;
    }

    if (
      e.key === 'ArrowDown' &&
      vis.start === plainLen &&
      vis.end === plainLen
    ) {
      e.preventDefault();
      setActiveSel(null);
      setToolbarPos(null);
      if (lineIndex < descriptionLines.length - 1) {
        const nextEl = descLineRefs.current.get(lineIndex + 1);
        if (nextEl) {
          nextEl.focus();
          setVisibleSelectionOffsets(nextEl, 0, 0);
        }
      } else {
        onFocusBody();
      }
    }
  };

  // Tags state
  const explicitTags = useMemo(() => note.tags ?? [], [note.tags]);
  const allNoteTags = useMemo(() => getNoteTags(note), [note]);
  const explicitSet = useMemo(
    () => new Set(explicitTags.map((t) => t.toLowerCase())),
    [explicitTags],
  );

  const filteredSuggestions = useMemo(() => {
    const ranked = rankTagSuggestions(tagDraft, existingTags, {
      excludeTags: allNoteTags,
      maxResults: 6,
    });
    return tagDraft.trim() ? ranked : ranked.filter((item) => !item.isNew);
  }, [allNoteTags, existingTags, tagDraft]);

  useEffect(() => {
    setActiveTagSugIdx(0);
    setNavigatedTagSug(false);
  }, [tagDraft, filteredSuggestions[0]?.tag]);

  const activeTagSuggestion =
    filteredSuggestions[activeTagSugIdx] ?? filteredSuggestions[0] ?? null;

  const commitAddTag = (raw: string) => {
    const clean = normalizeTagText(raw);
    if (!clean) return;
    const exists = explicitTags.some((t) => t.toLowerCase() === clean.toLowerCase());
    if (!exists) {
      onUpdateTags([...explicitTags, clean]);
    }
    setTagDraft('');
    setActiveTagSugIdx(0);
    setNavigatedTagSug(false);
    setAddingTag(false);
  };

  const handleRemoveTag = (tagToRemove: string) => {
    const targetLower = tagToRemove.toLowerCase();
    onUpdateTags(explicitTags.filter((t) => t.toLowerCase() !== targetLower));
  };

  const introGhostPreviewText = useMemo(() => {
    if (!addingTag || !tagDraft.trim() || !activeTagSuggestion || activeTagSuggestion.isNew) {
      return null;
    }
    const cleanDraft = normalizeTagText(tagDraft);
    if (activeTagSuggestion.tag.toLowerCase() === cleanDraft.toLowerCase()) {
      return null;
    }
    if (activeTagSuggestion.ghostSuffix) {
      return { text: activeTagSuggestion.ghostSuffix, isFuzzy: false };
    }
    return { text: ` → #${activeTagSuggestion.tag}`, isFuzzy: true };
  }, [activeTagSuggestion, addingTag, tagDraft]);

  const tagSizerText = useMemo(() => {
    if (!tagDraft) return 'tag';
    return introGhostPreviewText
      ? `${tagDraft}${introGhostPreviewText.text}`
      : tagDraft;
  }, [introGhostPreviewText, tagDraft]);

  const showDescriptionSection = !readOnly || rawDescription.trim().length > 0;

  return (
    <motion.div
      ref={introHeaderRef}
      data-testid="note-intro-header"
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      style={{ fontFamily: 'var(--neuron-font)' }}
      className="group/intro relative mb-6 flex flex-col gap-2"
    >
      {/* Top sub-row above "New page": large borderless emoji or hover-only Add icon */}
      {(note.icon || !readOnly) && (
        <div className="flex min-h-[26px] items-center gap-2">
          {note.icon ? (
            readOnly ? (
              <div
                data-testid="intro-note-icon-display"
                className="inline-flex items-center justify-center rounded-lg bg-transparent p-0 text-[3.1rem] leading-none sm:text-[3.5rem]"
              >
                <EmojiGlyph emoji={note.icon} vendor={emojiVendor} />
              </div>
            ) : (
              <button
                type="button"
                data-testid="intro-note-icon-btn"
                aria-label="Change note icon"
                title="Change or remove note icon"
                onClick={(e) =>
                  setEmojiPickerRect(e.currentTarget.getBoundingClientRect())
                }
                className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-transparent p-0 text-[3.1rem] leading-none transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--neuron-accent)] sm:text-[3.5rem]"
              >
                <EmojiGlyph emoji={note.icon} vendor={emojiVendor} />
              </button>
            )
          ) : (
            <button
              type="button"
              data-testid="intro-add-icon-btn"
              onClick={(e) =>
                setEmojiPickerRect(e.currentTarget.getBoundingClientRect())
              }
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium transition-opacity duration-200 hover:bg-[var(--neuron-surface)] hover:text-[var(--neuron-text)] hover:!opacity-100 focus-visible:!opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)] ${
                emojiPickerRect
                  ? 'opacity-100'
                  : 'opacity-0 group-hover/intro:opacity-70 group-focus-within/intro:opacity-70'
              }`}
              style={{
                color: 'var(--neuron-muted)',
                fontFamily: 'var(--neuron-font)',
              }}
            >
              <Smile className="h-3.5 w-3.5" aria-hidden="true" />
              <span>add icon</span>
            </button>
          )}
        </div>
      )}

      {/* Main Page Title ("New page") — rich WYSIWYG formatting + multi-font + align + Harper wave overlay */}
      <div
        ref={setTitleWrapperEl}
        className="relative w-full pb-1"
      >
        {titlePlainText.length === 0 && !readOnly && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 select-none text-[clamp(2.25rem,3.6vw,3.15rem)] font-bold leading-[1.22] tracking-[-0.03em] opacity-28"
            style={{
              fontFamily: 'var(--neuron-font)',
              color: 'var(--neuron-text)',
              textAlign: titleAlign ?? 'left',
            }}
          >
            New page
          </span>
        )}
        <div
          ref={(el) => {
            titleEditorRef.current = el;
            setTitleEditorEl(el);
          }}
          contentEditable={!readOnly}
          suppressContentEditableWarning
          role={readOnly ? 'heading' : 'textbox'}
          aria-level={readOnly ? 1 : undefined}
          aria-multiline="false"
          aria-label="Note title"
          data-testid="intro-title-input"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          onCompositionStart={() => {
            isTitleComposingRef.current = true;
          }}
          onCompositionEnd={(e) => {
            isTitleComposingRef.current = false;
            if (!readOnly) handleTitleDomInput(e.currentTarget);
          }}
          onInput={(e) => {
            if (readOnly) return;
            const native = e.nativeEvent as InputEvent | undefined;
            if (native?.isComposing) {
              isTitleComposingRef.current = true;
              return;
            }
            isTitleComposingRef.current = false;
            const el = e.currentTarget;
            if (
              el.textContent === '' &&
              !el.querySelector('img, [data-tag], [data-latex]')
            ) {
              if (el.innerHTML !== '') el.innerHTML = '';
            }
            handleTitleDomInput(el);
          }}
          onBlur={() => {
            if (lintIdleTimerRef.current !== null) {
              window.clearTimeout(lintIdleTimerRef.current);
              lintIdleTimerRef.current = null;
            }
            setActiveTypingOffset(null);
          }}
          onKeyUp={(e) => {
            if (!readOnly) syncTitleSelection(e.currentTarget, false);
          }}
          onMouseUp={(e) => {
            if (!readOnly) syncTitleSelection(e.currentTarget, false);
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (!readOnly) syncTitleSelection(e.currentTarget, true);
          }}
          onKeyDown={handleTitleKeyDown}
          onErrorCapture={(e) => {
            const target = e.target as HTMLElement | null;
            if (
              target instanceof HTMLImageElement &&
              target.hasAttribute('data-emoji')
            ) {
              const emoji = target.getAttribute('data-emoji') ?? '';
              const urls = getEmojiImageUrls(emoji, emojiVendor);
              const attempt =
                Number(target.getAttribute('data-emoji-attempt') ?? '0') + 1;
              if (attempt < urls.length) {
                target.setAttribute('data-emoji-attempt', String(attempt));
                target.src = urls[attempt];
              } else {
                const span = document.createElement('span');
                span.setAttribute('data-emoji', emoji);
                span.setAttribute('data-emoji-failed', '1');
                span.className = 'inline-block leading-none select-none';
                span.textContent = emoji;
                target.replaceWith(span);
              }
            }
          }}
          className="neuron-ce relative z-10 min-h-[1.22em] w-full break-words whitespace-pre-wrap text-[clamp(2.25rem,3.6vw,3.15rem)] font-bold leading-[1.22] tracking-[-0.03em] text-[var(--neuron-text)] focus:outline-none"
          style={{
            fontFamily: 'var(--neuron-font)',
            caretColor: 'var(--neuron-accent)',
            textAlign: titleAlign ?? 'left',
          }}
        />
        {!readOnly && (
          <HarperLintOverlay
            editableEl={titleEditorEl}
            wrapperEl={titleWrapperEl}
            issues={titleIssues}
            bodyText={titlePlainText}
            layoutSignature={`${note.id}-${titleCore.length}-${harperReadyNonce}`}
          />
        )}
      </div>

      {/* Rich editable multi-line Description under Title */}
      {showDescriptionSection && (
        <div
          data-testid="intro-description-input"
          className="flex flex-col gap-0.5 pb-1"
          style={{ fontFamily: 'var(--neuron-font)' }}
        >
          {descriptionLines.map((rawLine, idx) => (
            <IntroDescLine
              key={`desc-line-${idx}`}
              lineIndex={idx}
              rawLine={rawLine}
              readOnly={readOnly}
              showPlaceholder={idx === 0 && descriptionLines.length === 1}
              latexEnabled={latexEnabled}
              emojiVendor={emojiVendor}
              resolveEmoji={resolveEmoji}
              resolveFont={resolveFont}
              registerEl={registerDescEl}
              pendingSelRef={descPendingSelRef}
              consumeLocalEcho={consumeDescEcho}
              onInputLine={handleDescInput}
              onKeyDownLine={handleDescKeyDown}
              onSyncSelection={syncDescSelection}
              onBlurLine={() => {
                // Toolbar dismiss handled by window pointerdown / focus transitions
              }}
            />
          ))}
        </div>
      )}

      {/* Sub-row under Description: tags + compact animated tag trigger / composer */}
      {(allNoteTags.length > 0 || !readOnly) && (
        <div
          className="relative flex min-h-[26px] flex-wrap items-center gap-1.5 pt-0.5"
          style={{ fontFamily: 'var(--neuron-font)' }}
        >
          <AnimatePresence initial={false} mode="popLayout">
            {allNoteTags.map((tag) => {
              const isExplicit = explicitSet.has(tag.toLowerCase());
              return (
                <motion.span
                  key={tag.toLowerCase()}
                  layout="position"
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  data-testid={`intro-tag-chip-${tag.toLowerCase()}`}
                  className="neuron-tag-chip group/tagchip px-2 py-0.5 text-xs font-medium"
                  style={{ fontFamily: 'var(--neuron-font)' }}
                >
                  {readOnly ? (
                    <span className="inline-flex items-center gap-0.5 leading-snug">
                      <span
                        className="font-semibold"
                        style={{ color: 'var(--neuron-accent)', opacity: 0.72 }}
                        aria-hidden="true"
                      >
                        #
                      </span>
                      <span>{tag}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSearchTag(tag)}
                      title={`Find notes tagged #${tag}`}
                      className="inline-flex cursor-pointer items-center gap-0.5 leading-snug hover:opacity-85"
                    >
                      <span
                        className="font-semibold"
                        style={{ color: 'var(--neuron-accent)', opacity: 0.72 }}
                        aria-hidden="true"
                      >
                        #
                      </span>
                      <span>{tag}</span>
                    </button>
                  )}
                  {isExplicit && !readOnly && (
                    <button
                      type="button"
                      aria-label={`Remove tag ${tag}`}
                      data-testid={`intro-remove-tag-${tag.toLowerCase()}`}
                      onClick={() => handleRemoveTag(tag)}
                      className="ml-0.5 cursor-pointer rounded p-0.5 opacity-45 transition-opacity group-hover/tagchip:opacity-80 hover:!opacity-100 hover:text-[var(--neuron-accent)]"
                    >
                      <X className="h-2.5 w-2.5" aria-hidden="true" />
                    </button>
                  )}
                </motion.span>
              );
            })}

            {!readOnly &&
              (addingTag ? (
                <motion.div
                  key="tag-composer"
                  ref={tagComposerRef}
                  layout="position"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                  className="relative inline-flex items-center"
                >
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitAddTag(tagDraft);
                    }}
                    className="neuron-tag-composer"
                  >
                    <span
                      aria-hidden="true"
                      className="select-none text-xs font-semibold leading-none"
                      style={{ color: 'var(--neuron-accent)', opacity: 0.78 }}
                    >
                      #
                    </span>
                    <div className="relative inline-grid max-w-[16rem] items-center">
                      <span
                        aria-hidden="true"
                        className="invisible col-start-1 row-start-1 px-0.5 text-xs font-medium whitespace-pre select-none"
                      >
                        {tagSizerText}
                      </span>
                      {introGhostPreviewText && (
                        <span
                          aria-hidden="true"
                          data-testid="intro-tag-ghost-preview"
                          className="pointer-events-none col-start-1 row-start-1 flex items-center overflow-hidden px-0.5 text-xs font-medium whitespace-pre select-none"
                        >
                          <span className="invisible">{tagDraft}</span>
                          <span
                            style={{
                              color: 'var(--neuron-muted)',
                              opacity: 0.44,
                              fontStyle: introGhostPreviewText.isFuzzy
                                ? 'italic'
                                : 'normal',
                            }}
                          >
                            {introGhostPreviewText.text}
                          </span>
                        </span>
                      )}
                      <input
                        ref={tagInputRef}
                        type="text"
                        size={1}
                        autoFocus
                        spellCheck={false}
                        autoCorrect="off"
                        autoCapitalize="off"
                        value={tagDraft}
                        onChange={(e) => setTagDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            setAddingTag(false);
                            setTagDraft('');
                            return;
                          }
                          if (filteredSuggestions.length > 0) {
                            if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              setNavigatedTagSug(true);
                              setActiveTagSugIdx(
                                (idx) => (idx + 1) % filteredSuggestions.length,
                              );
                              return;
                            }
                            if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              setNavigatedTagSug(true);
                              setActiveTagSugIdx(
                                (idx) =>
                                  (idx - 1 + filteredSuggestions.length) %
                                  filteredSuggestions.length,
                              );
                              return;
                            }
                            if (
                              e.key === 'Tab' &&
                              (tagDraft.trim().length > 0 || navigatedTagSug) &&
                              activeTagSuggestion
                            ) {
                              e.preventDefault();
                              commitAddTag(activeTagSuggestion.tag);
                              return;
                            }
                            if (
                              e.key === 'Enter' &&
                              navigatedTagSug &&
                              activeTagSuggestion
                            ) {
                              e.preventDefault();
                              commitAddTag(activeTagSuggestion.tag);
                            }
                          }
                        }}
                        onBlur={(e) => {
                          const nextTarget = e.relatedTarget as Node | null;
                          if (
                            nextTarget &&
                            tagComposerRef.current?.contains(nextTarget)
                          ) {
                            return;
                          }
                          window.setTimeout(() => {
                            setAddingTag(false);
                            setTagDraft('');
                          }, 120);
                        }}
                        placeholder="tag"
                        aria-label="Add note tag"
                        data-testid="intro-tag-input"
                        style={{
                          caretColor: 'var(--neuron-accent)',
                          fontFamily: 'var(--neuron-font)',
                        }}
                        className="relative z-10 col-start-1 row-start-1 w-full min-w-[2.2ch] border-0 bg-transparent px-0.5 text-xs font-medium text-[var(--neuron-text)] caret-[var(--neuron-accent)] outline-none placeholder:text-[var(--neuron-muted)] placeholder:opacity-55 focus:outline-none"
                      />
                    </div>
                    {tagDraft.trim() && (
                      <button
                        type="submit"
                        aria-label="Confirm add tag"
                        className="ml-0.5 inline-flex cursor-pointer items-center justify-center rounded p-0.5 opacity-75 transition-opacity hover:opacity-100"
                        style={{ color: 'var(--neuron-accent)' }}
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </form>

                  <AnimatePresence>
                    {filteredSuggestions.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: -3 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -3 }}
                        transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                        data-testid="intro-tag-autocomplete"
                        className="absolute top-full left-0 z-30 mt-1.5 flex min-w-[13.5rem] flex-col gap-0.5 rounded-xl border p-1 shadow-xl backdrop-blur-md"
                        style={{
                          backgroundColor:
                            'color-mix(in srgb, var(--neuron-surface) 95%, #0a0a0c 5%)',
                          borderColor: 'var(--neuron-border)',
                        }}
                      >
                        {filteredSuggestions.map((item, idx) => {
                          const selected = idx === activeTagSugIdx;
                          return (
                            <button
                              key={`${item.tag}-${item.isNew ? 'new' : 'existing'}`}
                              type="button"
                              onMouseEnter={() => {
                                setActiveTagSugIdx(idx);
                                setNavigatedTagSug(true);
                              }}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                commitAddTag(item.tag);
                              }}
                              className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors"
                              style={{
                                backgroundColor: selected
                                  ? 'color-mix(in srgb, var(--neuron-accent) 14%, transparent)'
                                  : undefined,
                                color: 'var(--neuron-text)',
                              }}
                            >
                              <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
                                <span
                                  className="font-semibold"
                                  style={{
                                    color: 'var(--neuron-accent)',
                                    opacity: selected ? 0.95 : 0.7,
                                  }}
                                >
                                  #
                                </span>
                                <span className="truncate">{item.tag}</span>
                              </span>
                              <span
                                className="shrink-0 font-mono text-[10px] opacity-55"
                                style={{ color: 'var(--neuron-muted)' }}
                              >
                                {item.isNew
                                  ? 'create · tab'
                                  : item.matchKind === 'fuzzy'
                                    ? 'nearest · tab'
                                    : 'tab'}
                              </span>
                            </button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ) : allNoteTags.length === 0 ? (
                <motion.button
                  key="add-tags-label-btn"
                  layout="position"
                  type="button"
                  data-testid="intro-add-tags-btn"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: undefined }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.15 }}
                  onClick={() => {
                    setAddingTag(true);
                    window.requestAnimationFrame(() => tagInputRef.current?.focus());
                  }}
                  className="group/addtag inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium opacity-0 transition-[opacity,background-color,color] duration-200 group-hover/intro:opacity-70 group-focus-within/intro:opacity-70 hover:bg-[color-mix(in_srgb,var(--neuron-surface)_68%,transparent)] hover:text-[var(--neuron-text)] hover:!opacity-100 focus-visible:!opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                  style={{
                    color: 'var(--neuron-muted)',
                    fontFamily: 'var(--neuron-font)',
                  }}
                >
                  <Hash
                    className="h-3 w-3 transition-colors group-hover/addtag:text-[var(--neuron-accent)]"
                    aria-hidden="true"
                  />
                  <span>add tags</span>
                </motion.button>
              ) : (
                <motion.button
                  key="add-tags-plus-btn"
                  layout="position"
                  type="button"
                  data-testid="intro-add-tags-btn"
                  aria-label="Add another tag"
                  title="Add tag"
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: undefined, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  transition={{ duration: 0.15 }}
                  onClick={() => {
                    setAddingTag(true);
                    window.requestAnimationFrame(() => tagInputRef.current?.focus());
                  }}
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md opacity-0 transition-[opacity,background-color,color] duration-200 group-hover/intro:opacity-65 group-focus-within/intro:opacity-65 hover:bg-[color-mix(in_srgb,var(--neuron-surface)_70%,transparent)] hover:text-[var(--neuron-text)] hover:!opacity-100 focus-visible:!opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                  style={{ color: 'var(--neuron-muted)' }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </motion.button>
              ))}
          </AnimatePresence>
        </div>
      )}

      {/* Floating Intro Selection Formatting Toolbar */}
      <AnimatePresence>
        {!readOnly && activeSel && toolbarPos && (
          <SelectionToolbar
            position={toolbarPos}
            palette={palette}
            formatting={activeFormattingState}
            onBold={() => applyIntroInlineToggle('bold')}
            onItalic={() => applyIntroInlineToggle('italic')}
            onUnderline={() => applyIntroInlineToggle('underline')}
            onStrike={() => applyIntroInlineToggle('strike')}
            onHighlight={() => applyIntroInlineToggle('highlight')}
            onWikilink={() => applyIntroInlineToggle('wikilink')}
            onClearFormat={applyIntroClearFormat}
            onAlign={applyIntroAlign}
            availableFonts={availableFonts}
            onApplyFont={applyIntroFont}
            onApplyColor={applyIntroColor}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!readOnly && titlePopover && (
          <HarperLintPopover
            popoverRef={titlePopoverRef}
            state={titlePopover}
            onAcceptSuggestion={handleAcceptTitleSuggestion}
            onAddToDictionary={() => {
              onAddCustomWord?.(titlePopover.issue.word);
              setTitlePopover(null);
            }}
            onIgnoreInNote={() => {
              const { issue } = titlePopover;
              if (issue.severity === 'spelling') {
                setIgnoredWords((prev) =>
                  prev.includes(issue.normalized)
                    ? prev
                    : [...prev, issue.normalized],
                );
              }
              setIgnoredIssueIds((prev) =>
                prev.includes(issue.id) ? prev : [...prev, issue.id],
              );
              setTitlePopover(null);
            }}
            onDisableRule={(ruleKey) => {
              onDisableHarperRule?.(ruleKey);
              setTitlePopover(null);
            }}
          />
        )}
      </AnimatePresence>

      {!readOnly && (
        <NoteEmojiPicker
          open={Boolean(emojiPickerRect)}
          anchorRect={emojiPickerRect}
          currentIcon={note.icon}
          emojiVendor={emojiVendor}
          onSelect={(emoji) => onUpdateIcon(emoji)}
          onClose={() => setEmojiPickerRect(null)}
        />
      )}
    </motion.div>
  );
}
