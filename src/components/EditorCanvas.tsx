import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronRight,
  Hash,
  ImagePlus,
} from 'lucide-react';
import type {
  ColorPalette,
  EmojiVendorOption,
  FontOption,
  HarperDialectId,
  LineSpacing,
  PixelCanvasSize,
  SoundId,
  SoundVolume,
  TextAlignMode,
  TextSize,
  TextWidth,
  UiSize,
} from '../types/neuron';
import { resolveFontCssFamily } from '../data/palettes';
import { getLineSpacingById } from '../data/sizing';
import {
  serializeAlbumMarkdown,
  type StoredImage,
} from '../utils/images';
import {
  getEmojiImageUrls,
  searchEmojis,
  splitTextWithEmojis,
  type EmojiSearchItem,
} from '../utils/emojiVendor';
import {
  applyMultiLineAlignment,
  applyMultiLineColor,
  applyMultiLineFont,
  applyMultiLineHeading,
  applyMultiLineInlineToggle,
  applyMultiLinePrefix,
  extractMultiLinePlainText,
  getLineVisibleSliceBounds,
  isCrossLineSelection,
  normalizeMultiLineSelection,
  replaceMultiLineRange,
  type MultiLineSelection,
} from '../utils/multiLineSelection';
import {
  applyAlignmentToRawLine,
  applyHeadingToRawLine,
  computeHiddenLineIndices,
  parseMarkdownLines,
  renumberOrderedLists,
  splitParsedLineParts,
  toggleRawLinePrefix,
  toggleTaskCheckboxAtLine,
  type ParsedLine,
} from '../utils/obsidianMarkdown';
import {
  applyExplicitStyleToRange,
  applyRunColor,
  applyRunFont,
  clearRunsFormat,
  domToRuns,
  expandPlainRunsInlineShortcuts,
  findEmojiShortcodeMatch,
  findVisibleTextRangeInDom,
  formatTypingStyleAttribute,
  getEffectiveStyleAtOffset,
  getVisibleOffsetForDomPoint,
  getVisibleSelectionOffsets,
  hasAnyActiveTypingMark,
  inlineMarkdownToHtml,
  inlineMarkdownToRuns,
  measureCollapsedCaretRectInLine,
  replaceVisibleRangeInRuns,
  runsEqual,
  runsToInlineMarkdown,
  runsToPlainText,
  setVisibleSelectionOffsets,
  splitRunsAt,
  stepVisibleOffsetByGrapheme,
  toggleRunFormat,
  toggleTypingStyleProp,
  type DomNodeLike,
  type EmojiRenderTarget,
  type EmojiResolver,
  type FontCssResolver,
  type InlineToggleProp,
  type StyledRun,
  type TypingStyle,
} from '../utils/wysiwygMarkdown';
import {
  clearRawLinePrefix,
  indentRawListLine,
  matchEditorShortcut,
  outdentRawListLine,
  toggleOrConvertTaskLine,
  type EditorShortcutAction,
} from '../utils/shortcuts';
import {
  classifyKey,
  classifyKeyEventForSound,
  playTypingSound,
} from '../utils/soundEngine';
import { getAutocorrectReplacement } from '../utils/spellcheck';
import {
  buildMaskedLineText,
  computeSyncLintIssues,
  filterAndSortIssues,
  harperEngine,
  type HarperSuggestion,
  type NeuronLintIssue,
} from '../utils/harperEngine';
import {
  createEmptyPixelCanvas,
  serializePixelCanvas,
} from '../utils/pixelCanvas';
import {
  createDefaultBoxRows,
  parseDocumentBlocks,
  serializeBoxRows,
  type DocumentBlock,
} from '../utils/tableBox';
import { EmojiGlyph } from './EmojiGlyph';
import { HarperLintOverlay } from './HarperLintOverlay';
import { HarperLintPopover, type HarperPopoverState } from './HarperLintPopover';
import { ImageLightbox } from './ImageLightbox';
import { InlineImageBlock, type ResolvedAlbumItem } from './InlineImageBlock';
import {
  LatexComposerPopover,
  type LatexComposerState,
} from './LatexComposerPopover';
import { JewelCrest } from './NeuronStar';
import { computeCrestGeometry } from '../utils/crestGeometry';
import {
  findNextNonDividerVisiblePos,
  formatDividerLine,
  removeDividerLineFromLines,
  type DividerStyle,
} from '../utils/divider';
import {
  DividerStylePopover,
  DividerVisual,
  type DividerPopoverState,
} from './DividerBlock';
import { PixelCanvasBlock } from './PixelCanvasBlock';
import {
  getSelectionFormattingState,
} from '../utils/selectionFormatting';
import {
  SelectionToolbar,
  type SelectionToolbarPosition,
} from './SelectionToolbar';
import { TableBoxBlock } from './TableBoxBlock';
import {
  detectAutoFractionAtCaret,
  findLatexCommandMatch,
  getLatexSlotTemplate,
  parseLatexToSlotEditorState,
  searchLatexCommands,
  type LatexCommandEntry,
} from '../utils/latex';
import {
  extractTagsFromContent,
  findInlineHashTagMatch,
  normalizeTagText,
  rankTagSuggestions,
} from '../utils/tags';

const EMPTY_WORD_SET = new Set<string>();
const EMPTY_ISSUES: NeuronLintIssue[] = [];

interface EditorCanvasProps {
  noteId: string;
  content: string;
  sound: SoundId;
  soundVolume: SoundVolume;
  uiSize: UiSize;
  textSize: TextSize;
  font?: string;
  availableFonts?: FontOption[];
  lineSpacing: LineSpacing;
  textWidth: TextWidth;
  isEditorActive?: boolean;
  readOnly?: boolean;
  spellcheckEnabled: boolean;
  autocorrectEnabled: boolean;
  harperGrammarEnabled?: boolean;
  harperDialect?: HarperDialectId;
  harperLintConfig?: Record<string, boolean>;
  boxShortcutEnabled: boolean;
  pixelShortcutEnabled: boolean;
  latexEnabled?: boolean;
  pixelCanvasSize: PixelCanvasSize;
  dyslexicMode: boolean;
  emojiVendor: EmojiVendorOption;
  palette: ColorPalette;
  customDictionary: string[];
  existingTags?: string[];
  images: StoredImage[];
  focusLineRequest?: { noteId: string; lineNumber: number; nonce: number } | null;
  onSearchTag?: (tag: string) => void;
  onDisableHarperRule?: (ruleKey: string) => void;
  onUploadImages: (files: FileList | File[], insertAtCaret?: number) => Promise<void>;
  onUploadImageFiles?: (files: FileList | File[]) => Promise<StoredImage[]>;
  onRenameImage: (imageId: string, nextName: string) => void;
  onUpdateImage?: (updated: StoredImage) => void;
  onRemoveImageFromNote: (imageId: string) => void;
  onAddCustomWord: (word: string) => void;
  onChange: (
    nextContent: string,
    options?: { discrete?: boolean; coalesceKey?: string },
  ) => void;
  onUndo?: () => string | null;
  onRedo?: () => string | null;
}

interface CaretCoords {
  left: number;
  top: number;
  height: number;
  crestWidth: number;
  lineHeight: number;
  textLeft: number;
  textTop: number;
  edgeHeight: number;
  fontSizePx: number;
  fontWeight: string;
}

function getHeadingScaleStyle(parsed: ParsedLine): React.CSSProperties {
  if (parsed.kind !== 'heading') {
    return { fontSize: 'var(--neuron-editor-size)' };
  }
  if (parsed.headingLevel === 1) {
    return { fontSize: 'calc(var(--neuron-editor-size) * 1.65)', lineHeight: 1.18 };
  }
  if (parsed.headingLevel === 2) {
    return { fontSize: 'calc(var(--neuron-editor-size) * 1.32)', lineHeight: 1.24 };
  }
  return { fontSize: 'calc(var(--neuron-editor-size) * 1.14)', lineHeight: 1.28 };
}

function hasUnstyledEmojiInDom(
  el: HTMLElement,
  vendor: EmojiVendorOption,
): boolean {
  if (vendor.id === 'native' && !vendor.urlTemplate && !vendor.fontFamily) {
    return false;
  }
  const walk = (node: Node): boolean => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? '';
      if (!text) return false;
      return splitTextWithEmojis(text).some((part) => part.type === 'emoji');
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const elem = node as Element;
      if (elem.hasAttribute('data-emoji') || elem.tagName === 'IMG') {
        return false;
      }
      for (let i = 0; i < elem.childNodes.length; i++) {
        if (walk(elem.childNodes[i])) return true;
      }
    }
    return false;
  };
  return walk(el);
}


function findAtomicTokenRangeAtOffset(
  runs: StyledRun[],
  offset: number,
  dir: -1 | 1,
): { start: number; end: number } | null {
  let cursor = 0;
  for (const r of runs) {
    const start = cursor;
    const end = start + r.text.length;
    if (r.tag || r.latex) {
      if (dir === -1 && offset > start && offset <= end) {
        return { start, end };
      }
      if (dir === 1 && offset >= start && offset < end) {
        return { start, end };
      }
    }
    cursor = end;
  }
  return null;
}

interface LineBlockProps {
  block: Extract<DocumentBlock, { type: 'line' }>;
  parsed: ParsedLine;
  bodyText: string;
  isPrimaryTestId: boolean;
  isActiveLine: boolean;
  inMultiSelection: boolean;
  isCollapsed: boolean;
  hiddenUnderHeaderCount: number;
  dyslexicMode: boolean;
  emojiVendor: EmojiVendorOption;
  latexEnabled: boolean;
  uiSize: UiSize;
  textSize: TextSize;
  lineSpacing: LineSpacing;
  textWidth: TextWidth;
  lineGapPx: number;
  lineIssues: NeuronLintIssue[];
  layoutSignature: string;
  readOnly: boolean;
  resolveEmoji: EmojiResolver;
  resolveFont: FontCssResolver;
  pendingSelectionRef: React.MutableRefObject<{
    lineIndex: number;
    start: number;
    end: number;
    preferOutsideInlineEnd?: boolean;
  } | null>;
  consumeLocalEcho: (lineIndex: number, bodyMd: string) => boolean;
  registerEditable: (lineIndex: number, el: HTMLDivElement | null) => void;
  onFocusLine: (lineIndex: number, visStart: number, visEnd: number) => void;
  onBlurLine: (lineIndex: number) => void;
  onDomInput: (lineIndex: number, el: HTMLDivElement) => void;
  onLineKeyDown: (
    lineIndex: number,
    e: React.KeyboardEvent<HTMLDivElement>,
  ) => void;
  onLineMouseDown: (
    lineIndex: number,
    e: React.MouseEvent<HTMLDivElement>,
  ) => void;
  onPastePlainText: (
    lineIndex: number,
    text: string,
    el: HTMLDivElement,
  ) => void;
  onSyncLineSelection: (
    lineIndex: number,
    visStart: number,
    visEnd: number,
    clicked?: boolean,
  ) => void;
  onToggleTask: (parsed: ParsedLine) => void;
  onToggleFold: (lineIndex: number) => void;
  onMeasureActive: () => void;
  onClickTag?: (tag: string) => void;
  onClickLatex?: (
    lineIndex: number,
    targetEl: HTMLElement,
    tex: string,
    displayMode: boolean,
    startOffset: number,
    endOffset: number,
  ) => void;
  isDividerSelected: boolean;
  onClickDivider: (lineIndex: number, rect: DOMRect) => void;
}

const LineBlock = memo(function LineBlock({
  block,
  parsed,
  bodyText,
  isPrimaryTestId,
  isActiveLine,
  inMultiSelection,
  isCollapsed,
  hiddenUnderHeaderCount,
  dyslexicMode,
  emojiVendor,
  latexEnabled,
  uiSize,
  textSize,
  lineSpacing,
  textWidth,
  lineGapPx,
  lineIssues,
  layoutSignature,
  readOnly,
  resolveEmoji,
  resolveFont,
  pendingSelectionRef,
  consumeLocalEcho,
  registerEditable,
  onFocusLine,
  onBlurLine,
  onDomInput,
  onLineKeyDown,
  onLineMouseDown,
  onPastePlainText,
  onSyncLineSelection,
  onToggleTask,
  onToggleFold,
  onMeasureActive,
  onClickTag,
  onClickLatex,
  isDividerSelected,
  onClickDivider,
}: LineBlockProps) {
  const editableRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const lastVendorIdRef = useRef<string>(emojiVendor.id);
  const lastLatexEnabledRef = useRef<boolean>(latexEnabled);
  const lastFontResolverRef = useRef<FontCssResolver>(resolveFont);
  const isComposingRef = useRef<boolean>(false);

  const scaleStyle = useMemo(() => getHeadingScaleStyle(parsed), [parsed]);

  const baseTypographyClass = dyslexicMode
    ? 'tracking-[0.04em] [word-spacing:0.14em] font-normal'
    : 'tracking-[-0.022em] font-normal';

  const headingTypographyClass =
    parsed.kind === 'heading'
      ? parsed.headingLevel && parsed.headingLevel <= 2
        ? 'neuron-heading'
        : 'neuron-bold opacity-95'
      : '';

  const quoteTypographyClass = parsed.kind === 'quote' ? 'italic opacity-85' : '';
  const taskDoneClass =
    parsed.kind === 'task' && parsed.checked ? 'line-through opacity-50' : '';

  // Keep contentEditable innerHTML synchronized ONLY when styled runs or emoji vendor differ from live DOM
  useLayoutEffect(() => {
    const el = editableRef.current;
    if (!el || isComposingRef.current) return;

    const vendorChanged = lastVendorIdRef.current !== emojiVendor.id;
    const latexChanged = lastLatexEnabledRef.current !== latexEnabled;
    const fontChanged = lastFontResolverRef.current !== resolveFont;
    const isFocusedLiveEl = document.activeElement === el;
    const hasPendingSel = Boolean(pendingSelectionRef.current);
    const wasLocalEcho = consumeLocalEcho(block.lineIndex, bodyText);
    const hasRawEmoji = hasUnstyledEmojiInDom(el, emojiVendor);

    if (
      !wasLocalEcho ||
      vendorChanged ||
      latexChanged ||
      fontChanged ||
      hasPendingSel ||
      !isFocusedLiveEl ||
      hasRawEmoji
    ) {
      const currentDomRuns = domToRuns(el as unknown as DomNodeLike);
      const targetRuns = inlineMarkdownToRuns(bodyText, {}, { latexEnabled });
      if (
        !runsEqual(currentDomRuns, targetRuns) ||
        vendorChanged ||
        latexChanged ||
        fontChanged ||
        hasRawEmoji
      ) {
        let preserveSel: { start: number; end: number } | null = null;
        if (!pendingSelectionRef.current && hasRawEmoji && isFocusedLiveEl) {
          preserveSel = getVisibleSelectionOffsets(el);
        }
        const targetHtml = inlineMarkdownToHtml(bodyText, resolveEmoji, {
          latexEnabled,
          resolveFont,
        });
        if (el.innerHTML !== targetHtml) {
          el.innerHTML = targetHtml;
        }
        lastVendorIdRef.current = emojiVendor.id;
        lastLatexEnabledRef.current = latexEnabled;
        lastFontResolverRef.current = resolveFont;
        if (preserveSel) {
          setVisibleSelectionOffsets(
            el,
            preserveSel.start,
            preserveSel.end,
            preserveSel.start === preserveSel.end,
          );
        }
      } else {
        lastVendorIdRef.current = emojiVendor.id;
        lastLatexEnabledRef.current = latexEnabled;
        lastFontResolverRef.current = resolveFont;
      }
    }

    // Apply any queued selection directly after DOM sync so focus & caret never flicker
    const pending = pendingSelectionRef.current;
    if (pending && pending.lineIndex === block.lineIndex) {
      pendingSelectionRef.current = null;
      if (!readOnly) {
        if (document.activeElement !== el) {
          el.focus({ preventScroll: true });
        }
        setVisibleSelectionOffsets(
          el,
          pending.start,
          pending.end,
          Boolean(pending.preferOutsideInlineEnd),
        );
      }
    }

    if (isActiveLine && !readOnly) {
      onMeasureActive();
    }
  }, [
    bodyText,
    block.lineIndex,
    consumeLocalEcho,
    emojiVendor,
    isActiveLine,
    latexEnabled,
    lineSpacing,
    onMeasureActive,
    pendingSelectionRef,
    readOnly,
    resolveEmoji,
    resolveFont,
    textSize,
    textWidth,
    uiSize,
    parsed.kind,
    parsed.headingLevel,
  ]);

  // Ensure resize updates crest & toolbar geometry cleanly
  useEffect(() => {
    const el = editableRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (isActiveLine) onMeasureActive();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isActiveLine, onMeasureActive]);

  const indentPx = Math.min(48, parsed.indent.length * 14);

  return (
    <div
      data-line-index={block.lineIndex}
      data-line-kind={parsed.kind}
      data-heading-level={parsed.headingLevel}
      className={`group/line relative flex items-start ${
        parsed.kind === 'heading' ? 'mt-3 mb-1' : ''
      }`}
      style={{
        paddingLeft: indentPx > 0 ? `${indentPx}px` : undefined,
        marginTop: parsed.kind === 'heading' ? undefined : `${lineGapPx}px`,
        marginBottom: parsed.kind === 'heading' ? undefined : `${lineGapPx}px`,
      }}
      onMouseDown={(e) => {
        if (readOnly) return;
        if (e.target === e.currentTarget) {
          e.preventDefault();
          const el = editableRef.current;
          if (!el) return;
          el.focus({ preventScroll: true });
          const plainLen = runsToPlainText(
            domToRuns(el as unknown as DomNodeLike),
          ).length;
          setVisibleSelectionOffsets(el, plainLen, plainLen);
          onSyncLineSelection(block.lineIndex, plainLen, plainLen, false);
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      {/* Heading collapse chevron in left gutter */}
      {parsed.kind === 'heading' && !readOnly && (
        <button
          type="button"
          aria-label={isCollapsed ? 'Expand section' : 'Collapse section'}
          aria-expanded={!isCollapsed}
          data-testid={`fold-header-${block.lineIndex}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFold(block.lineIndex);
          }}
          className={`absolute -left-8 top-[0.24em] flex h-6 w-6 cursor-pointer items-center justify-center rounded transition-all duration-150 hover:bg-white/10 ${
            isCollapsed
              ? 'opacity-90'
              : 'opacity-25 group-hover/line:opacity-80 focus-visible:opacity-90'
          }`}
          style={{
            color: isCollapsed ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
          }}
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      )}

      {/* Task checkbox */}
      {parsed.kind === 'task' && (
        <button
          type="button"
          role="checkbox"
          disabled={readOnly}
          aria-checked={Boolean(parsed.checked)}
          aria-label={parsed.checked ? 'Uncheck task' : 'Complete task'}
          data-task-checkbox={parsed.checked ? 'checked' : 'unchecked'}
          data-testid={`task-checkbox-${block.lineIndex}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            if (!readOnly) onToggleTask(parsed);
          }}
          className={`mt-[0.28em] mr-3 inline-flex h-[0.74em] w-[0.74em] shrink-0 items-center justify-center rounded-[3px] border-[1.6px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)] ${
            readOnly ? 'cursor-default' : 'cursor-pointer'
          }`}
          style={{
            ...scaleStyle,
            borderColor: parsed.checked
              ? 'var(--neuron-accent)'
              : 'var(--neuron-muted)',
            backgroundColor: parsed.checked ? 'var(--neuron-accent)' : 'transparent',
            color: 'var(--neuron-bg)',
          }}
        >
          {parsed.checked && (
            <svg
              viewBox="0 0 12 12"
              className="h-[0.52em] w-[0.52em]"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="2.2 6.4 4.8 9 9.8 3.2" />
            </svg>
          )}
        </button>
      )}

      {parsed.kind === 'bullet' && (
        <span
          aria-hidden="true"
          className="mr-3 inline-flex w-[0.65em] shrink-0 justify-center select-none"
          style={{ ...scaleStyle, color: 'var(--neuron-accent)' }}
        >
          •
        </span>
      )}

      {parsed.kind === 'ordered' && (
        <span
          aria-hidden="true"
          className="mr-2.5 shrink-0 select-none opacity-90"
          style={{ ...scaleStyle, color: 'var(--neuron-accent)' }}
        >
          {parsed.marker.trim()}
        </span>
      )}

      {parsed.kind === 'quote' && (
        <span
          aria-hidden="true"
          className="mt-[0.14em] mr-3.5 w-[2.5px] shrink-0 self-stretch rounded-full opacity-80"
          style={{ backgroundColor: 'var(--neuron-accent)' }}
        />
      )}

      {/* Clean WYSIWYG Editable Plane — Zero Shadow Delimiters */}
      <div ref={wrapperRef} className="relative min-w-0 flex-1">
        {parsed.kind === 'divider' && (
          <div className="absolute inset-x-0 top-1/2 z-10 -translate-y-1/2">
            <DividerVisual
              lineIndex={block.lineIndex}
              styleType={parsed.dividerStyle ?? 'solid'}
              color={parsed.dividerColor}
              isSelected={isDividerSelected}
              readOnly={readOnly}
              onClick={(rect) => {
                if (!readOnly) onClickDivider(block.lineIndex, rect);
              }}
            />
          </div>
        )}

        <div
          ref={(el) => {
            editableRef.current = el;
            registerEditable(block.lineIndex, el);
          }}
          contentEditable={!readOnly}
          suppressContentEditableWarning
          role={readOnly ? undefined : 'textbox'}
          aria-multiline={readOnly ? undefined : 'false'}
          aria-readonly={readOnly || undefined}
          tabIndex={readOnly ? -1 : 0}
          aria-label={
            block.lineIndex === 0
              ? 'Note editor'
              : `Line ${block.lineIndex + 1}`
          }
          data-testid={
            isPrimaryTestId ? 'note-editor' : `note-line-${block.lineIndex}`
          }
          data-line-editor={block.lineIndex}
          data-align={parsed.align ?? 'left'}
          data-in-multi-selection={!readOnly && inMultiSelection && bodyText.length === 0 ? 'true' : undefined}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          onMouseDown={(e) => {
            if (readOnly) return;
            const targetEl = e.target as HTMLElement | null;
            if (targetEl?.closest('[data-tag], [data-latex]')) {
              e.preventDefault();
              e.stopPropagation();
              return;
            }
            onLineMouseDown(block.lineIndex, e);
          }}
          onFocus={(e) => {
            const el = e.currentTarget;
            const vis = getVisibleSelectionOffsets(el);
            const fallbackLen = runsToPlainText(
              domToRuns(el as unknown as DomNodeLike),
            ).length;
            onFocusLine(
              block.lineIndex,
              vis?.start ?? fallbackLen,
              vis?.end ?? fallbackLen,
            );
          }}
          onBlur={() => onBlurLine(block.lineIndex)}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={(e) => {
            isComposingRef.current = false;
            const el = e.currentTarget;
            onDomInput(block.lineIndex, el);
          }}
          onInput={(e) => {
            const native = e.nativeEvent as InputEvent | undefined;
            if (native?.isComposing) {
              isComposingRef.current = true;
              return;
            }
            if (isComposingRef.current) {
              isComposingRef.current = false;
            }
            const el = e.currentTarget;
            // Clean stray <br> left by browser when line becomes completely empty
            if (
              el.textContent === '' &&
              !el.querySelector('img, [data-tag], [data-latex]')
            ) {
              if (el.innerHTML !== '') {
                el.innerHTML = '';
              }
            }
            onDomInput(block.lineIndex, el);
          }}
          onKeyDown={(e) => onLineKeyDown(block.lineIndex, e)}
          onPaste={(e) => {
            const items = e.clipboardData?.items;
            const files = e.clipboardData?.files;
            const hasImage =
              (items &&
                Array.from(items).some(
                  (it) => it.kind === 'file' && it.type.startsWith('image/'),
                )) ||
              (files &&
                Array.from(files).some(
                  (f) =>
                    f.type.startsWith('image/') ||
                    /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(f.name),
                ));
            if (hasImage) {
              e.preventDefault();
              return; // Bubble to container's image paste handler
            }
            const plain = e.clipboardData?.getData('text/plain');
            if (plain !== undefined) {
              e.preventDefault();
              e.stopPropagation();
              onPastePlainText(block.lineIndex, plain, e.currentTarget);
            }
          }}
          onKeyUp={(e) => {
            const el = e.currentTarget;
            const vis = getVisibleSelectionOffsets(el);
            if (vis) {
              onSyncLineSelection(block.lineIndex, vis.start, vis.end, false);
            }
          }}
          onMouseUp={(e) => {
            const el = e.currentTarget;
            const vis = getVisibleSelectionOffsets(el);
            if (vis) {
              onSyncLineSelection(block.lineIndex, vis.start, vis.end, false);
            }
          }}
          onClick={(e) => {
            const el = e.currentTarget;
            const targetEl = e.target as HTMLElement | null;
            const tagEl = targetEl?.closest<HTMLElement>('[data-tag]');
            if (tagEl && el.contains(tagEl)) {
              const tagVal = tagEl.getAttribute('data-tag');
              if (tagVal) {
                e.preventDefault();
                e.stopPropagation();
                onClickTag?.(tagVal);
                return;
              }
            }
            if (readOnly) {
              return;
            }
            const latexEl = targetEl?.closest<HTMLElement>('[data-latex]');
            if (latexEl && el.contains(latexEl)) {
              const tex = latexEl.getAttribute('data-latex') ?? '';
              const isDisplay = latexEl.getAttribute('data-latex-display') === '1';
              const parent = latexEl.parentNode;
              const childIdx = parent
                ? Array.prototype.indexOf.call(parent.childNodes, latexEl)
                : -1;
              const startOff =
                parent && childIdx >= 0
                  ? getVisibleOffsetForDomPoint(el, parent, childIdx)
                  : 0;
              const endOff =
                parent && childIdx >= 0
                  ? getVisibleOffsetForDomPoint(el, parent, childIdx + 1)
                  : tex.length;
              e.preventDefault();
              e.stopPropagation();
              onClickLatex?.(
                block.lineIndex,
                latexEl,
                tex,
                isDisplay,
                startOff,
                endOff,
              );
              return;
            }
            const linkEl = targetEl?.closest<HTMLAnchorElement>('[data-neuron-link]');
            if (linkEl && el.contains(linkEl) && !e.altKey) {
              const sel = window.getSelection();
              const isCollapsed = !sel || sel.isCollapsed;
              if (isCollapsed) {
                const rawHref =
                  linkEl.getAttribute('href') ?? linkEl.getAttribute('data-neuron-link') ?? '';
                if (/^(?:https?:\/\/|mailto:)/i.test(rawHref)) {
                  e.preventDefault();
                  e.stopPropagation();
                  const opener = document.createElement('a');
                  opener.href = rawHref;
                  opener.target = '_blank';
                  opener.rel = 'noopener noreferrer';
                  opener.style.display = 'none';
                  document.body.appendChild(opener);
                  opener.click();
                  opener.remove();
                  return;
                }
              }
            }
            if (!readOnly) {
              const vis = getVisibleSelectionOffsets(el);
              if (vis) {
                onSyncLineSelection(block.lineIndex, vis.start, vis.end, true);
              }
            }
          }}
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
          className={`neuron-ce w-full break-words whitespace-pre-wrap text-[var(--neuron-text)] focus:outline-none ${
            readOnly ? 'cursor-default select-text' : 'caret-transparent'
          } ${baseTypographyClass} ${headingTypographyClass} ${quoteTypographyClass} ${taskDoneClass}`}
          style={{
            ...scaleStyle,
            lineHeight:
              parsed.kind === 'heading'
                ? scaleStyle.lineHeight
                : 'var(--neuron-line-height)',
            minHeight:
              parsed.kind === 'heading'
                ? `${scaleStyle.lineHeight ?? 1.24}em`
                : 'var(--neuron-line-height)',
            fontFamily: 'var(--neuron-font)',
            textAlign: parsed.align ?? 'left',
          }}
        />

        {!readOnly && (
          <HarperLintOverlay
            editableEl={editableRef.current}
            wrapperEl={wrapperRef.current}
            issues={lineIssues}
            bodyText={bodyText}
            layoutSignature={layoutSignature}
          />
        )}

        {/* Collapsed section fold badge */}
        {!readOnly && isCollapsed && hiddenUnderHeaderCount > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFold(block.lineIndex);
            }}
            data-testid={`folded-indicator-${block.lineIndex}`}
            className="mt-0.5 inline-flex cursor-pointer items-center gap-1 text-xs opacity-60 transition-opacity hover:opacity-100"
            style={{ color: 'var(--neuron-accent)' }}
          >
            <span>··· {hiddenUnderHeaderCount} hidden</span>
          </button>
        )}
      </div>
    </div>
  );
}, (prev, next) =>
  prev.block.lineIndex === next.block.lineIndex &&
  prev.parsed.raw === next.parsed.raw &&
  prev.parsed.kind === next.parsed.kind &&
  prev.parsed.headingLevel === next.parsed.headingLevel &&
  prev.parsed.checked === next.parsed.checked &&
  prev.parsed.align === next.parsed.align &&
  prev.bodyText === next.bodyText &&
  prev.isPrimaryTestId === next.isPrimaryTestId &&
  prev.isActiveLine === next.isActiveLine &&
  prev.inMultiSelection === next.inMultiSelection &&
  prev.isDividerSelected === next.isDividerSelected &&
  prev.isCollapsed === next.isCollapsed &&
  prev.hiddenUnderHeaderCount === next.hiddenUnderHeaderCount &&
  prev.dyslexicMode === next.dyslexicMode &&
  prev.emojiVendor.id === next.emojiVendor.id &&
  prev.latexEnabled === next.latexEnabled &&
  prev.uiSize === next.uiSize &&
  prev.textSize === next.textSize &&
  prev.lineSpacing === next.lineSpacing &&
  prev.textWidth === next.textWidth &&
  prev.lineGapPx === next.lineGapPx &&
  prev.lineIssues === next.lineIssues &&
  prev.layoutSignature === next.layoutSignature &&
  prev.readOnly === next.readOnly &&
  prev.resolveEmoji === next.resolveEmoji &&
  prev.resolveFont === next.resolveFont,
);

export function EditorCanvas({
  noteId,
  content,
  sound,
  soundVolume,
  uiSize,
  textSize,
  font = 'sans',
  availableFonts = [],
  lineSpacing,
  textWidth,
  isEditorActive = true,
  readOnly = false,
  spellcheckEnabled,
  autocorrectEnabled,
  harperGrammarEnabled = true,
  harperDialect = 'american',
  harperLintConfig = {},
  boxShortcutEnabled,
  pixelShortcutEnabled,
  latexEnabled = true,
  pixelCanvasSize,
  dyslexicMode,
  emojiVendor,
  palette,
  customDictionary,
  existingTags = [],
  images,
  focusLineRequest,
  onSearchTag,
  onDisableHarperRule,
  onUploadImages,
  onUploadImageFiles,
  onRenameImage,
  onUpdateImage,
  onRemoveImageFromNote,
  onAddCustomWord,
  onChange,
  onUndo,
  onRedo,
}: EditorCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const emojiPopoverRef = useRef<HTMLDivElement | null>(null);
  const tagAutocompleteRef = useRef<HTMLDivElement | null>(null);
  const latexAutocompleteRef = useRef<HTMLDivElement | null>(null);
  const latexPopoverRef = useRef<HTMLDivElement | null>(null);
  const latexInputRef = useRef<HTMLInputElement | null>(null);
  const dividerPopoverRef = useRef<HTMLDivElement | null>(null);
  const hiddenImageInputRef = useRef<HTMLInputElement | null>(null);
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const typingTimerRef = useRef<number | null>(null);
  const lintIdleTimerRef = useRef<number | null>(null);
  const dragWatchdogRef = useRef<number | null>(null);
  const pendingSelectionRef = useRef<{
    lineIndex: number;
    start: number;
    end: number;
    preferOutsideInlineEnd?: boolean;
  } | null>(null);
  const pendingBoxFocusStartLineRef = useRef<number | null>(null);
  const pendingLocalEchoesRef = useRef<Map<number, string[]>>(new Map());
  const mouseDragRef = useRef<{
    active: boolean;
    anchorLine: number;
    anchorOffset: number;
    movedAcrossLines: boolean;
  } | null>(null);

  const [activeLineIndex, setActiveLineIndex] = useState<number>(0);
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [multiSelection, setMultiSelection] = useState<MultiLineSelection | null>(null);
  const [caretIndex, setCaretIndex] = useState<number>(0);
  const [isFocused, setIsFocused] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [crestPulseNonce, setCrestPulseNonce] = useState(0);
  const [activeTypingCaret, setActiveTypingCaret] = useState<{
    lineIndex: number;
    offset: number;
  } | null>(null);
  const [ignoredWords, setIgnoredWords] = useState<string[]>([]);
  const [ignoredIssueIds, setIgnoredIssueIds] = useState<string[]>([]);
  const [spellPopover, setSpellPopover] = useState<HarperPopoverState | null>(null);
  const [dismissedEmojiStart, setDismissedEmojiStart] = useState<number | null>(null);
  const [emojiActiveIdx, setEmojiActiveIdx] = useState(0);
  const emojiPickGuardRef = useRef<{ key: string; time: number } | null>(null);
  const [dismissedHashTagStart, setDismissedHashTagStart] = useState<number | null>(null);
  const [hashTagActiveIdx, setHashTagActiveIdx] = useState(0);
  const [dismissedLatexCmdStart, setDismissedLatexCmdStart] = useState<number | null>(null);
  const [latexCmdActiveIdx, setLatexCmdActiveIdx] = useState(0);
  const [harperReady, setHarperReady] = useState(() => harperEngine.isReady());
  const [harperResultNonce, setHarperResultNonce] = useState(0);
  const [collapsedHeaders, setCollapsedHeaders] = useState<Set<number>>(() => new Set());
  const [toolbarPos, setToolbarPos] = useState<SelectionToolbarPosition | null>(null);
  const [caretCoords, setCaretCoords] = useState<CaretCoords>({
    left: -3.2,
    top: 2,
    height: 36,
    crestWidth: 2.5,
    lineHeight: 44,
    textLeft: 0,
    textTop: 0,
    edgeHeight: 44,
    fontSizePx: 24,
    fontWeight: '400',
  });
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isAllSelected, setIsAllSelected] = useState(false);
  const allSelectStampRef = useRef<number>(0);
  const [selectionSyncNonce, setSelectionSyncNonce] = useState(0);
  const [lightboxTarget, setLightboxTarget] = useState<{
    anchorLineIndex: number;
    anchorImageId: string;
    initialIndex: number;
    fallbackImage?: StoredImage;
  } | null>(null);
  const [latexComposer, setLatexComposer] = useState<LatexComposerState | null>(null);
  const [dividerPopover, setDividerPopover] = useState<DividerPopoverState | null>(null);
  const hasOpenOverlayRef = useRef(false);
  hasOpenOverlayRef.current = Boolean(latexComposer || dividerPopover);

  const activeLineIndexRef = useRef(activeLineIndex);
  activeLineIndexRef.current = activeLineIndex;
  const selectionRangeRef = useRef(selectionRange);
  selectionRangeRef.current = selectionRange;
  const isFocusedRef = useRef(isFocused);
  isFocusedRef.current = isFocused;
  const [pendingTypingStyle, setPendingTypingStyle] = useState<{
    lineIndex: number;
    offset: number;
    style: TypingStyle;
  } | null>(null);
  const pendingTypingStyleRef = useRef<{
    lineIndex: number;
    offset: number;
    style: TypingStyle;
  } | null>(null);
  const updatePendingTypingStyle = useCallback(
    (next: { lineIndex: number; offset: number; style: TypingStyle } | null) => {
      pendingTypingStyleRef.current = next;
      setPendingTypingStyle(next);
    },
    [],
  );
  const harperCacheRef = useRef<{
    configSig: string;
    entries: Map<
      string,
      {
        excludedRanges: Array<[number, number]>;
        issues: NeuronLintIssue[];
      }
    >;
    inFlight: Set<string>;
  }>({
    configSig: '',
    entries: new Map(),
    inFlight: new Set(),
  });

  const consumeLocalEcho = useCallback((lineIndex: number, bodyMd: string): boolean => {
    const queue = pendingLocalEchoesRef.current.get(lineIndex);
    if (!queue || queue.length === 0) return false;
    const idx = queue.indexOf(bodyMd);
    if (idx === -1) return false;
    queue.splice(0, idx + 1);
    if (queue.length === 0) {
      pendingLocalEchoesRef.current.delete(lineIndex);
    }
    return true;
  }, []);

  const registerEditable = useCallback(
    (lineIndex: number, el: HTMLDivElement | null) => {
      if (el) {
        lineRefs.current.set(lineIndex, el);
      } else {
        lineRefs.current.delete(lineIndex);
      }
    },
    [],
  );

  const activeLineSpacing = useMemo(
    () => getLineSpacingById(lineSpacing),
    [lineSpacing],
  );

  const resolveEmoji: EmojiResolver = useCallback(
    (emoji: string): EmojiRenderTarget => {
      if (emojiVendor.id === 'native' && !emojiVendor.urlTemplate && !emojiVendor.fontFamily) {
        return null;
      }
      if (emojiVendor.fontFamily) {
        return {
          fontFamily: emojiVendor.fontFamily,
          vendorId: emojiVendor.id,
        };
      }
      const urls = getEmojiImageUrls(emoji, emojiVendor);
      return urls[0]
        ? { url: urls[0], vendorId: emojiVendor.id }
        : null;
    },
    [emojiVendor],
  );

  const resolveFont = useCallback<FontCssResolver>(
    (fontId) => resolveFontCssFamily(fontId, availableFonts),
    [availableFonts],
  );

  const parsedLines = useMemo(() => parseMarkdownLines(content), [content]);
  const blocks = useMemo(() => parseDocumentBlocks(content), [content]);
  const foldInfo = useMemo(
    () =>
      computeHiddenLineIndices(
        parsedLines,
        readOnly ? new Set() : collapsedHeaders,
      ),
    [parsedLines, collapsedHeaders, readOnly],
  );

  const imageMap = useMemo(
    () => new Map(images.map((img) => [img.id, img])),
    [images],
  );

  const activeLightboxBlock = useMemo<
    Extract<DocumentBlock, { type: 'image' | 'album' }> | null
  >(() => {
    if (!lightboxTarget) return null;
    const atAnchor = blocks.find(
      (b): b is Extract<DocumentBlock, { type: 'image' | 'album' }> =>
        b.type === 'image'
          ? b.lineIndex === lightboxTarget.anchorLineIndex
          : b.type === 'album'
            ? b.startLineIndex === lightboxTarget.anchorLineIndex
            : false,
    );
    if (atAnchor) {
      return atAnchor;
    }
    return (
      blocks.find(
        (b): b is Extract<DocumentBlock, { type: 'image' | 'album' }> =>
          (b.type === 'image' && b.imageId === lightboxTarget.anchorImageId) ||
          (b.type === 'album' &&
            b.items.some((it) => it.imageId === lightboxTarget.anchorImageId)),
      ) ?? null
    );
  }, [blocks, lightboxTarget]);

  const activeLightboxAlbumImages = useMemo<StoredImage[]>(() => {
    if (!lightboxTarget) return [];
    if (!activeLightboxBlock) {
      return lightboxTarget.fallbackImage ? [lightboxTarget.fallbackImage] : [];
    }
    if (activeLightboxBlock.type === 'image') {
      const img =
        imageMap.get(activeLightboxBlock.imageId) ?? lightboxTarget.fallbackImage;
      return img ? [img] : [];
    }
    return activeLightboxBlock.items
      .map((it) => imageMap.get(it.imageId))
      .filter((img): img is StoredImage => Boolean(img));
  }, [activeLightboxBlock, imageMap, lightboxTarget]);

  const customWordSet = useMemo(
    () => new Set(customDictionary.map((w) => w.toLowerCase())),
    [customDictionary],
  );
  const ignoredWordSet = useMemo(
    () => new Set(ignoredWords.map((w) => w.toLowerCase())),
    [ignoredWords],
  );

  const visibleLineIndices = useMemo(
    () =>
      blocks
        .filter((b): b is Extract<DocumentBlock, { type: 'line' }> => b.type === 'line')
        .filter((b) => !foldInfo.hiddenIndices.has(b.lineIndex))
        .map((b) => b.lineIndex),
    [blocks, foldInfo.hiddenIndices],
  );

  const primaryTestIdLineIndex = useMemo(() => {
    if (visibleLineIndices.includes(activeLineIndex)) {
      return activeLineIndex;
    }
    return visibleLineIndices[0] ?? 0;
  }, [visibleLineIndices, activeLineIndex]);

  const parseBodyRuns = useCallback(
    (bodyMd: string) => inlineMarkdownToRuns(bodyMd, {}, { latexEnabled }),
    [latexEnabled],
  );

  const ignoredIssueSet = useMemo(
    () => new Set(ignoredIssueIds),
    [ignoredIssueIds],
  );

  const layoutSignature = useMemo(
    () =>
      `${uiSize}:${textSize}:${lineSpacing}:${textWidth}:${dyslexicMode ? '1' : '0'}:${emojiVendor.id}:${latexEnabled ? '1' : '0'}`,
    [uiSize, textSize, lineSpacing, textWidth, dyslexicMode, emojiVendor.id, latexEnabled],
  );

  const effectiveHarperLintConfig = useMemo(
    () => ({
      ...harperLintConfig,
      SpellCheck: spellcheckEnabled,
    }),
    [harperLintConfig, spellcheckEnabled],
  );

  const effectiveHarperConfigSig = useMemo(
    () =>
      JSON.stringify({
        d: harperDialect,
        s: spellcheckEnabled,
        g: harperGrammarEnabled,
        c: effectiveHarperLintConfig,
        w: [...customDictionary].sort(),
        l: latexEnabled,
      }),
    [
      harperDialect,
      spellcheckEnabled,
      harperGrammarEnabled,
      effectiveHarperLintConfig,
      customDictionary,
      latexEnabled,
    ],
  );

  useEffect(() => {
    const unsub = harperEngine.subscribe(() => {
      setHarperReady(harperEngine.isReady());
      setHarperResultNonce((n) => n + 1);
    });
    if (spellcheckEnabled || harperGrammarEnabled) {
      void harperEngine.ensureLinter();
    }
    return unsub;
  }, [spellcheckEnabled, harperGrammarEnabled]);

  useEffect(() => {
    if (readOnly || (!spellcheckEnabled && !harperGrammarEnabled)) return;

    const cache = harperCacheRef.current;
    if (cache.configSig !== effectiveHarperConfigSig) {
      cache.configSig = effectiveHarperConfigSig;
      cache.entries.clear();
      cache.inFlight.clear();
    }

    let cancelled = false;
    const pendingJobs: Array<{ cacheKey: string; runs: StyledRun[] }> = [];

    for (const block of blocks) {
      if (block.type !== 'line') continue;
      if (foldInfo.hiddenIndices.has(block.lineIndex)) continue;
      const parsed = parsedLines[block.lineIndex];
      if (!parsed || parsed.kind === 'codeblock' || parsed.kind === 'divider') continue;
      const { bodyMd: bodyText } = splitParsedLineParts(parsed);
      if (!bodyText.trim()) continue;
      const cacheKey = bodyText;
      if (cache.entries.has(cacheKey) || cache.inFlight.has(cacheKey)) continue;
      const runs = parseBodyRuns(bodyText);
      cache.inFlight.add(cacheKey);
      pendingJobs.push({ cacheKey, runs });
    }

    if (pendingJobs.length === 0) return;

    const timer = window.setTimeout(() => {
      for (const job of pendingJobs) {
        if (cancelled) {
          cache.inFlight.delete(job.cacheKey);
          continue;
        }
        const { excludedRanges } = buildMaskedLineText(job.runs);
        void harperEngine
          .lintLine(job.runs, {
            dialect: harperDialect,
            grammarEnabled: harperGrammarEnabled,
            lintConfig: effectiveHarperLintConfig,
            customWords: customDictionary,
            customWordSet: EMPTY_WORD_SET,
            ignoredWordSet: EMPTY_WORD_SET,
            activeCaretInLine: null,
          })
          .then((issues) => {
            if (cancelled || cache.configSig !== effectiveHarperConfigSig) return;
            if (cache.entries.size > 600) {
              cache.entries.clear();
            }
            cache.entries.set(job.cacheKey, { excludedRanges, issues });
            setHarperResultNonce((n) => n + 1);
          })
          .catch(() => {
            // Leave fallback spellcheck active on transient worker errors
          })
          .finally(() => {
            cache.inFlight.delete(job.cacheKey);
          });
      }
    }, 55);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      for (const job of pendingJobs) {
        cache.inFlight.delete(job.cacheKey);
      }
    };
  }, [
    blocks,
    customDictionary,
    effectiveHarperConfigSig,
    effectiveHarperLintConfig,
    foldInfo.hiddenIndices,
    harperDialect,
    harperGrammarEnabled,
    harperReady,
    parseBodyRuns,
    parsedLines,
    spellcheckEnabled,
  ]);

  // Synchronous per-line Harper / fallback issues map so DOM overlays stay in exact sync
  const lineIssuesMap = useMemo(() => {
    const map = new Map<number, NeuronLintIssue[]>();
    if (readOnly || (!spellcheckEnabled && !harperGrammarEnabled)) return map;

    const cache = harperCacheRef.current;
    const cacheValid = cache.configSig === effectiveHarperConfigSig;

    for (const block of blocks) {
      if (block.type !== 'line') continue;
      if (foldInfo.hiddenIndices.has(block.lineIndex)) continue;
      const parsed = parsedLines[block.lineIndex];
      if (!parsed || parsed.kind === 'codeblock' || parsed.kind === 'divider') continue;
      const { bodyMd: bodyText } = splitParsedLineParts(parsed);
      if (!bodyText.trim()) continue;

      const activeCaretForLine =
        activeTypingCaret && activeTypingCaret.lineIndex === block.lineIndex
          ? activeTypingCaret.offset
          : null;

      let issues: NeuronLintIssue[] = [];
      const cached = cacheValid ? cache.entries.get(bodyText) : undefined;
      if (cached) {
        issues = filterAndSortIssues(
          cached.issues,
          cached.excludedRanges,
          customWordSet,
          ignoredWordSet,
          activeCaretForLine,
        );
      } else if (spellcheckEnabled || harperGrammarEnabled) {
        issues = computeSyncLintIssues(parseBodyRuns(bodyText), {
          customWords: customWordSet,
          ignoredWords: ignoredWordSet,
          activeCaretInLine: activeCaretForLine,
          spellcheckEnabled,
          grammarEnabled: harperGrammarEnabled,
          lintConfig: effectiveHarperLintConfig,
        });
      }

      const activeTagMatchForLine =
        isFocused && block.lineIndex === activeLineIndex
          ? findInlineHashTagMatch(
              runsToPlainText(parseBodyRuns(bodyText)).slice(
                0,
                Math.min(caretIndex, bodyText.length),
              ),
            )
          : null;
      const skipTagRange =
        activeTagMatchForLine &&
        dismissedHashTagStart !== activeTagMatchForLine.hashStart
          ? { start: activeTagMatchForLine.hashStart, end: caretIndex }
          : null;

      const filtered = issues.filter((issue) => {
        if (ignoredIssueSet.has(issue.id)) return false;
        if (issue.severity === 'spelling' && !spellcheckEnabled) return false;
        if (issue.severity === 'grammar' && !harperGrammarEnabled) return false;
        if (
          skipTagRange &&
          issue.start < skipTagRange.end &&
          issue.end > skipTagRange.start
        ) {
          return false;
        }
        return true;
      });

      if (filtered.length > 0) {
        map.set(block.lineIndex, filtered);
      }
    }
    return map;
  }, [
    activeLineIndex,
    activeTypingCaret,
    blocks,
    caretIndex,
    customWordSet,
    dismissedHashTagStart,
    effectiveHarperConfigSig,
    effectiveHarperLintConfig,
    foldInfo.hiddenIndices,
    harperGrammarEnabled,
    harperResultNonce,
    ignoredIssueSet,
    ignoredWordSet,
    isFocused,
    parseBodyRuns,
    parsedLines,
    spellcheckEnabled,
  ]);

  // Apply CSS Custom Highlight (`neuron-sel`) across lines during cross-line mouse drag selections
  useLayoutEffect(() => {
    const cssAny = typeof CSS !== 'undefined' ? (CSS as unknown as { highlights?: Map<string, unknown> }) : undefined;
    const HighlightCtor = (globalThis as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    if (!cssAny?.highlights || !HighlightCtor) return;

    if (!isCrossLineSelection(multiSelection) || !multiSelection) {
      cssAny.highlights.delete('neuron-sel');
      return;
    }

    const norm = normalizeMultiLineSelection(multiSelection);
    const ranges: Range[] = [];
    for (let i = norm.startLine; i <= norm.endLine; i++) {
      const el = lineRefs.current.get(i);
      const parsed = parsedLines[i];
      if (!el || !parsed) continue;
      const { bodyMd } = splitParsedLineParts(parsed);
      const plainLen = runsToPlainText(parseBodyRuns(bodyMd)).length;
      const bounds = getLineVisibleSliceBounds(i, plainLen, norm);
      if (!bounds || bounds.start >= bounds.end) continue;
      const range = findVisibleTextRangeInDom(el, bounds.start, bounds.end);
      if (range) ranges.push(range);
    }

    if (ranges.length > 0) {
      cssAny.highlights.set('neuron-sel', new HighlightCtor(...ranges));
    } else {
      cssAny.highlights.delete('neuron-sel');
    }

    return () => {
      cssAny.highlights?.delete('neuron-sel');
    };
  }, [multiSelection, parsedLines, content, emojiVendor.id, parseBodyRuns]);

  const computeToolbarPosForLineRange = useCallback(
    (startLine: number, endLine: number) => {
      const firstEl = lineRefs.current.get(startLine);
      const lastEl = lineRefs.current.get(endLine) ?? firstEl;
      if (!firstEl || !lastEl) {
        setToolbarPos(null);
        return;
      }
      const firstRect = firstEl.getBoundingClientRect();
      const lastRect = lastEl.getBoundingClientRect();
      if (firstRect.height <= 0) return;
      const toolbarApproxWidth = 396;
      const centerX = firstRect.left + Math.min(firstRect.width, 320) / 2;
      const minLeft = 12;
      const maxLeft = Math.max(
        minLeft,
        window.innerWidth - toolbarApproxWidth - 12,
      );
      const clampedLeft = Math.min(
        Math.max(minLeft, centerX - toolbarApproxWidth / 2),
        maxLeft,
      );
      const placeBelow = firstRect.top - 82 < 98;
      const top = placeBelow
        ? Math.min(window.innerHeight - 92, (lastRect.height > 0 ? lastRect.bottom : firstRect.bottom) + 14)
        : Math.max(12, firstRect.top - 82);
      const arrowOffset = Math.min(
        toolbarApproxWidth - 24,
        Math.max(14, centerX - clampedLeft - 5),
      );
      setToolbarPos({
        left: clampedLeft,
        top,
        arrowOffset,
        placement: placeBelow ? 'below' : 'above',
      });
    },
    [],
  );

  const resolveLineAndOffsetFromPoint = useCallback(
    (clientX: number, clientY: number): { lineIndex: number; offset: number } | null => {
      const doc = document as Document & {
        caretPositionFromPoint?: (
          x: number,
          y: number,
        ) => { offsetNode: Node; offset: number } | null;
        caretRangeFromPoint?: (x: number, y: number) => Range | null;
      };

      const getOffsetInLineEl = (lineEl: HTMLDivElement, node: Node | null, rawOffset: number): number => {
        if (!node || !lineEl.contains(node)) {
          const lineIdx = parseInt(lineEl.getAttribute('data-line-editor') ?? '0', 10);
          const parsed = parsedLines[lineIdx];
          const plainLen = parsed
            ? runsToPlainText(parseBodyRuns(splitParsedLineParts(parsed).bodyMd)).length
            : 0;
          const rect = lineEl.getBoundingClientRect();
          return clientX <= rect.left + 4 ? 0 : plainLen;
        }
        return getVisibleOffsetForDomPoint(lineEl, node, rawOffset);
      };

      let hitNode: Node | null = null;
      let hitOffset = 0;
      if (typeof doc.caretPositionFromPoint === 'function') {
        const pos = doc.caretPositionFromPoint(clientX, clientY);
        if (pos) {
          hitNode = pos.offsetNode;
          hitOffset = pos.offset;
        }
      } else if (typeof doc.caretRangeFromPoint === 'function') {
        const range = doc.caretRangeFromPoint(clientX, clientY);
        if (range) {
          hitNode = range.startContainer;
          hitOffset = range.startOffset;
        }
      }

      if (hitNode) {
        const hitEl =
          hitNode.nodeType === Node.ELEMENT_NODE
            ? (hitNode as Element)
            : hitNode.parentElement;
        const matchedLineEl = hitEl?.closest<HTMLDivElement>('[data-line-editor]');
        if (matchedLineEl && containerRef.current?.contains(matchedLineEl)) {
          const idx = parseInt(matchedLineEl.getAttribute('data-line-editor') ?? '', 10);
          if (Number.isFinite(idx)) {
            const pointEl =
              document.elementFromPoint(clientX, clientY)?.closest('[data-emoji], img') ??
              hitEl?.closest('[data-emoji], img');
            if (pointEl && matchedLineEl.contains(pointEl) && pointEl.parentNode) {
              const rect = pointEl.getBoundingClientRect();
              const childIdx = Array.prototype.indexOf.call(pointEl.parentNode.childNodes, pointEl);
              if (childIdx !== -1 && rect.width > 0) {
                const startOff = getVisibleOffsetForDomPoint(
                  matchedLineEl,
                  pointEl.parentNode,
                  childIdx,
                );
                const endOff = getVisibleOffsetForDomPoint(
                  matchedLineEl,
                  pointEl.parentNode,
                  childIdx + 1,
                );
                return {
                  lineIndex: idx,
                  offset: clientX < rect.left + rect.width / 2 ? startOff : endOff,
                };
              }
            }
            return {
              lineIndex: idx,
              offset: getOffsetInLineEl(matchedLineEl, hitNode, hitOffset),
            };
          }
        }
      }

      let bestLineIdx: number | null = null;
      let bestDist = Infinity;
      for (const idx of visibleLineIndices) {
        const el = lineRefs.current.get(idx);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (clientY >= rect.top && clientY <= rect.bottom) {
          bestLineIdx = idx;
          bestDist = 0;
          break;
        }
        const dist = clientY < rect.top ? rect.top - clientY : clientY - rect.bottom;
        if (dist < bestDist) {
          bestDist = dist;
          bestLineIdx = idx;
        }
      }

      if (bestLineIdx === null) return null;
      const targetEl = lineRefs.current.get(bestLineIdx);
      if (!targetEl) return null;
      const targetRect = targetEl.getBoundingClientRect();
      const parsed = parsedLines[bestLineIdx];
      const plainLen = parsed
        ? runsToPlainText(parseBodyRuns(splitParsedLineParts(parsed).bodyMd)).length
        : 0;

      if (clientX <= targetRect.left + 2) {
        return { lineIndex: bestLineIdx, offset: 0 };
      }

      const clampedX = Math.min(Math.max(clientX, targetRect.left + 1), targetRect.right - 1);
      const clampedY = Math.min(Math.max(clientY, targetRect.top + 2), targetRect.bottom - 2);
      if (typeof doc.caretPositionFromPoint === 'function') {
        const pos = doc.caretPositionFromPoint(clampedX, clampedY);
        if (pos && targetEl.contains(pos.offsetNode)) {
          return {
            lineIndex: bestLineIdx,
            offset: getVisibleOffsetForDomPoint(targetEl, pos.offsetNode, pos.offset),
          };
        }
      } else if (typeof doc.caretRangeFromPoint === 'function') {
        const range = doc.caretRangeFromPoint(clampedX, clampedY);
        if (range && targetEl.contains(range.startContainer)) {
          return {
            lineIndex: bestLineIdx,
            offset: getVisibleOffsetForDomPoint(
              targetEl,
              range.startContainer,
              range.startOffset,
            ),
          };
        }
      }

      return { lineIndex: bestLineIdx, offset: plainLen };
    },
    [parsedLines, visibleLineIndices],
  );

  // Measure live caret & selection directly from the active contentEditable Range
  const measureActiveCaretAndSelection = useCallback(() => {
    const container = containerRef.current;
    const el = lineRefs.current.get(activeLineIndex);
    if (!container || !el) return;

    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const computed = window.getComputedStyle(el);
    const fontSize = parseFloat(computed.fontSize) || 32;
    const lineHeight =
      parseFloat(computed.lineHeight) || fontSize * (dyslexicMode ? 1.6 : 1.34);

    const sel = window.getSelection();
    const hasDomSelection =
      sel && sel.rangeCount > 0 && el.contains(sel.focusNode);

    let measuredEdge: { left: number; top: number; height: number } | null = null;
    let isCollapsed = true;

    if (hasDomSelection && sel) {
      const domRange = sel.getRangeAt(0);
      isCollapsed = domRange.collapsed;

      if (!isCollapsed) {
        const selRects = Array.from(domRange.getClientRects()).filter(
          (r) => r.width > 0.5 && r.height > 0.5,
        );
        const anchorRect = selRects[0] ?? domRange.getBoundingClientRect();
        if (anchorRect && anchorRect.width > 0) {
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
          setToolbarPos({
            left: clampedLeft,
            top,
            arrowOffset,
            placement: placeBelow ? 'below' : 'above',
          });
        } else {
          setToolbarPos((prev) => (prev === null ? prev : null));
        }
      } else if (!isAllSelected && !isCrossLineSelection(multiSelection)) {
        setToolbarPos((prev) => (prev === null ? prev : null));
      }

      measuredEdge = measureCollapsedCaretRectInLine(el, domRange);
    } else if (!isAllSelected && !isCrossLineSelection(multiSelection)) {
      setToolbarPos((prev) => (prev === null ? prev : null));
    }

    // Fallback measurement for empty lines or boundary cursors
    if (!measuredEdge) {
      const targetVis = findVisibleTextRangeInDom(el, caretIndex, caretIndex);
      if (targetVis) {
        measuredEdge = measureCollapsedCaretRectInLine(el, targetVis);
      }
    }

    const fontWeight = computed.fontWeight || '400';
    const lineLeft = Math.max(0, elRect.left - containerRect.left);
    const activeParsed = parsedLines[activeLineIndex];
    const activeBodyMd = activeParsed ? splitParsedLineParts(activeParsed).bodyMd : '';
    const linePlainLength = runsToPlainText(parseBodyRuns(activeBodyMd)).length;
    const activeAlign = activeParsed?.align ?? 'left';
    const fallbackTextLeft =
      activeAlign === 'center'
        ? lineLeft + elRect.width / 2
        : activeAlign === 'right'
          ? lineLeft + elRect.width
          : lineLeft;

    const textLeft = measuredEdge
      ? Math.max(0, measuredEdge.left - containerRect.left)
      : fallbackTextLeft;
    const textTop = measuredEdge
      ? Math.max(0, measuredEdge.top - containerRect.top)
      : Math.max(0, elRect.top - containerRect.top);
    const edgeHeight = measuredEdge
      ? measuredEdge.height || lineHeight
      : lineHeight;

    const crest = computeCrestGeometry({
      fontSizePx: fontSize,
      lineHeightPx: lineHeight,
      edgeHeightPx: edgeHeight,
      textLeft,
      textTop,
      lineLeft,
      containerWidth: containerRect.width,
      uiSize,
      dyslexicMode,
      caretIndex,
      linePlainLength,
    });

    setCaretCoords((prev) =>
      prev.left === crest.left &&
      prev.top === crest.top &&
      prev.height === crest.height &&
      prev.crestWidth === crest.width &&
      prev.lineHeight === lineHeight &&
      prev.textLeft === textLeft &&
      prev.textTop === textTop &&
      prev.edgeHeight === edgeHeight &&
      prev.fontSizePx === fontSize &&
      prev.fontWeight === fontWeight
        ? prev
        : {
            left: crest.left,
            top: crest.top,
            height: crest.height,
            crestWidth: crest.width,
            lineHeight,
            textLeft,
            textTop,
            edgeHeight,
            fontSizePx: fontSize,
            fontWeight,
          },
    );
  }, [
    activeLineIndex,
    caretIndex,
    dyslexicMode,
    font,
    isAllSelected,
    lineSpacing,
    multiSelection,
    parsedLines,
    textSize,
    textWidth,
    uiSize,
  ]);

  useLayoutEffect(() => {
    measureActiveCaretAndSelection();
  }, [
    isFocused,
    isEditorActive,
    activeLineIndex,
    caretIndex,
    selectionRange.start,
    selectionRange.end,
    uiSize,
    textSize,
    font,
    lineSpacing,
    textWidth,
    dyslexicMode,
    measureActiveCaretAndSelection,
  ]);

  // Re-measure on the next animation frame & after webfont settlement whenever size, font, or view changes
  useEffect(() => {
    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      if (!cancelled) measureActiveCaretAndSelection();
    });
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) measureActiveCaretAndSelection();
      });
    }
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [
    uiSize,
    textSize,
    font,
    lineSpacing,
    textWidth,
    dyslexicMode,
    isEditorActive,
    measureActiveCaretAndSelection,
  ]);

  const focusLineAt = useCallback(
    (lineIndex: number, visStart: number, visEnd = visStart) => {
      pendingLocalEchoesRef.current.delete(lineIndex);
      pendingSelectionRef.current = { lineIndex, start: visStart, end: visEnd };
      setActiveTypingCaret((prev) =>
        prev && prev.lineIndex !== lineIndex ? null : prev,
      );
      setActiveLineIndex(lineIndex);
      setCaretIndex(visEnd);
      setSelectionRange({ start: visStart, end: visEnd });
      setIsFocused(true);
      setSelectionSyncNonce((n) => n + 1);
    },
    [],
  );

  // Also ensure focus is applied immediately if target LineBlock did not change props
  useLayoutEffect(() => {
    const pending = pendingSelectionRef.current;
    if (!pending) return;
    const el = lineRefs.current.get(pending.lineIndex);
    if (!el) return;
    pendingSelectionRef.current = null;
    if (document.activeElement !== el) {
      el.focus({ preventScroll: true });
    }
    setVisibleSelectionOffsets(
      el,
      pending.start,
      pending.end,
      Boolean(pending.preferOutsideInlineEnd),
    );
    measureActiveCaretAndSelection();
  }, [content, activeLineIndex, caretIndex, selectionSyncNonce, measureActiveCaretAndSelection]);

  // Synchronously focus the first cell of a newly triggered (B) box right on commit
  useLayoutEffect(() => {
    const startLine = pendingBoxFocusStartLineRef.current;
    if (startLine === null) return;
    const container = containerRef.current;
    if (!container) return;
    const exactTarget = container.querySelector<HTMLElement>(
      `[data-testid="table-box-box-${startLine}"] [data-testid="box-cell-0-0"]`,
    );
    const fallbackTarget = container.querySelector<HTMLElement>(
      '[data-testid="box-cell-0-0"]',
    );
    const target = exactTarget ?? fallbackTarget;
    if (target) {
      pendingBoxFocusStartLineRef.current = null;
      target.focus({ preventScroll: true });
    }
  }, [blocks]);

  const prevImageCountsRef = useRef<Map<string, number> | null>(null);
  const prevImageNoteIdRef = useRef<string>(noteId);
  const justFinishedCrossDragRef = useRef<number>(0);

  // Reset state & focus last line on note switch
  useEffect(() => {
    pendingLocalEchoesRef.current.clear();
    setCollapsedHeaders(new Set());
    setSpellPopover(null);
    setIgnoredIssueIds([]);
    setDismissedHashTagStart(null);
    setDismissedLatexCmdStart(null);
    setLatexComposer(null);
    setDividerPopover(null);
    setToolbarPos(null);
    if (lintIdleTimerRef.current !== null) {
      window.clearTimeout(lintIdleTimerRef.current);
      lintIdleTimerRef.current = null;
    }
    setActiveTypingCaret(null);
    setIsAllSelected(false);
    setMultiSelection(null);
    updatePendingTypingStyle(null);
    mouseDragRef.current = null;
    const lines = parseMarkdownLines(content);
    const allBlocks = parseDocumentBlocks(content);
    const initialCounts = new Map<string, number>();
    for (const b of allBlocks) {
      if (b.type === 'image') {
        initialCounts.set(b.imageId, (initialCounts.get(b.imageId) ?? 0) + 1);
      }
    }
    prevImageNoteIdRef.current = noteId;
    prevImageCountsRef.current = initialCounts;
    const lastLineBlock = [...allBlocks]
      .reverse()
      .find((b): b is Extract<DocumentBlock, { type: 'line' }> => b.type === 'line');
    const targetIdx = lastLineBlock?.lineIndex ?? 0;
    const parsed = lines[targetIdx];
    const bodyText = parsed ? splitParsedLineParts(parsed).bodyMd : '';
    const visLen = runsToPlainText(parseBodyRuns(bodyText)).length;
    if (!readOnly) {
      focusLineAt(targetIdx, visLen, visLen);
    }
    // Intentionally scoped to noteId changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId]);

  // Focus and scroll to target line when jumping from universal Spotlight search
  useEffect(() => {
    if (!focusLineRequest || focusLineRequest.noteId !== noteId) return;
    const rawTarget = Math.max(0, focusLineRequest.lineNumber - 1);
    const targetIdx = visibleLineIndices.includes(rawTarget)
      ? rawTarget
      : (visibleLineIndices.find((idx) => idx >= rawTarget) ??
        visibleLineIndices[visibleLineIndices.length - 1] ??
        0);
    focusLineAt(targetIdx, 0, 0);
    const timer = window.setTimeout(() => {
      const el = lineRefs.current.get(targetIdx);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusLineRequest?.nonce, noteId]);

  // Automatically focus the line immediately below newly pasted/dropped/uploaded images
  useLayoutEffect(() => {
    const currentImages = blocks.filter(
      (b): b is Extract<DocumentBlock, { type: 'image' }> => b.type === 'image',
    );
    const nextCounts = new Map<string, number>();
    for (const b of currentImages) {
      nextCounts.set(b.imageId, (nextCounts.get(b.imageId) ?? 0) + 1);
    }

    if (prevImageNoteIdRef.current !== noteId || prevImageCountsRef.current === null) {
      prevImageNoteIdRef.current = noteId;
      prevImageCountsRef.current = nextCounts;
      return;
    }

    const prevCounts = prevImageCountsRef.current;
    const seen = new Map<string, number>();
    let lastAddedImage: Extract<DocumentBlock, { type: 'image' }> | null = null;
    for (const b of currentImages) {
      const count = (seen.get(b.imageId) ?? 0) + 1;
      seen.set(b.imageId, count);
      if (count > (prevCounts.get(b.imageId) ?? 0)) {
        lastAddedImage = b;
      }
    }
    prevImageCountsRef.current = nextCounts;

    if (lastAddedImage) {
      const nextLineBlock = blocks.find(
        (b): b is Extract<DocumentBlock, { type: 'line' }> =>
          b.type === 'line' && b.lineIndex > lastAddedImage.lineIndex,
      );
      if (nextLineBlock) {
        setSpellPopover(null);
        setToolbarPos(null);
        setIsAllSelected(false);
        setMultiSelection(null);
        focusLineAt(nextLineBlock.lineIndex, 0, 0);
      }
    }
  }, [blocks, focusLineAt, noteId]);

  // Re-measure active caret coordinates whenever container layout shifts (e.g. image decode)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => {
      if (isFocused) {
        measureActiveCaretAndSelection();
      }
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [isFocused, measureActiveCaretAndSelection]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
      if (dragWatchdogRef.current !== null) {
        window.clearTimeout(dragWatchdogRef.current);
      }
    };
  }, []);

  // Ensure file drag overlay NEVER stays stuck on window dragend, drop, blur, Escape, or timeout
  useEffect(() => {
    if (!isDraggingImage) return;
    const clearDrag = () => setIsDraggingImage(false);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setIsDraggingImage(false);
    };
    window.addEventListener('dragend', clearDrag);
    window.addEventListener('drop', clearDrag);
    window.addEventListener('blur', clearDrag);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('dragend', clearDrag);
      window.removeEventListener('drop', clearDrag);
      window.removeEventListener('blur', clearDrag);
      window.removeEventListener('keydown', onKey);
    };
  }, [isDraggingImage]);

  // Dismiss spellcheck popover on outside click
  useEffect(() => {
    if (!spellPopover) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (popoverRef.current?.contains(target)) return;
      setSpellPopover(null);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [spellPopover]);

  // Dismiss latex composer on outside click
  useEffect(() => {
    if (!latexComposer) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (latexPopoverRef.current?.contains(target)) return;
      setLatexComposer(null);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [latexComposer]);

  // Dismiss divider style popover on outside click, Escape, or if target line ceased to be a divider
  useEffect(() => {
    if (!dividerPopover) return;
    const targetLine = parsedLines[dividerPopover.lineIndex];
    if (!targetLine || targetLine.kind !== 'divider') {
      setDividerPopover(null);
      return;
    }
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target && dividerPopoverRef.current?.contains(target)) return;
      if (target?.closest?.('[data-divider-trigger]')) return;
      setDividerPopover(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDividerPopover(null);
      }
    };
    const syncPosition = () => {
      const trigger = document.querySelector<HTMLElement>(
        `[data-divider-trigger="${dividerPopover.lineIndex}"]`,
      );
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const approxWidth = Math.min(340, Math.max(240, window.innerWidth - 24));
      const centerX = rect.left + rect.width / 2;
      const minLeft = 12;
      const maxLeft = Math.max(minLeft, window.innerWidth - approxWidth - 12);
      const nextLeft = Math.min(Math.max(minLeft, centerX - approxWidth / 2), maxLeft);
      const placeBelow = rect.top < 168;
      const nextTop = placeBelow
        ? Math.min(window.innerHeight - 168, rect.bottom + 10)
        : undefined;
      const nextBottom = !placeBelow
        ? Math.max(12, window.innerHeight - rect.top + 10)
        : undefined;
      setDividerPopover((prev) => {
        if (!prev || prev.lineIndex !== dividerPopover.lineIndex) return prev;
        const nextPlacement = placeBelow ? 'below' : 'above';
        if (
          prev.left === nextLeft &&
          prev.placement === nextPlacement &&
          prev.top === nextTop &&
          prev.bottom === nextBottom
        ) {
          return prev;
        }
        return {
          lineIndex: prev.lineIndex,
          left: nextLeft,
          placement: nextPlacement,
          ...(placeBelow ? { top: nextTop } : { bottom: nextBottom }),
        };
      });
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', syncPosition);
    window.addEventListener('scroll', syncPosition, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', syncPosition);
      window.removeEventListener('scroll', syncPosition, true);
    };
  }, [dividerPopover, parsedLines]);

  const selectAllDocumentLines = useCallback(() => {
    const container = containerRef.current;
    const firstIdx = visibleLineIndices[0];
    const lastIdx = visibleLineIndices[visibleLineIndices.length - 1];
    const firstEl = firstIdx !== undefined ? lineRefs.current.get(firstIdx) : null;
    const lastEl = lastIdx !== undefined ? lineRefs.current.get(lastIdx) : null;
    if (!container || !firstEl || !lastEl) return;

    allSelectStampRef.current = Date.now();
    setSpellPopover(null);
    setIsAllSelected(true);
    setIsFocused(true);

    const firstRow = firstEl.closest('[data-line-index]') ?? firstEl;
    const lastRow = lastEl.closest('[data-line-index]') ?? lastEl;

    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      try {
        // Anchor at non-editable row boundaries so Chromium spans across all contentEditable lines
        if (firstRow.parentNode && lastRow.parentNode) {
          range.setStartBefore(firstRow);
          range.setEndAfter(lastRow);
        } else {
          range.setStart(firstEl, 0);
          range.setEnd(lastEl, lastEl.childNodes.length);
        }
        sel.removeAllRanges();
        sel.addRange(range);
      } catch {
        // Ignore transient DOM range errors
      }
    }

    const firstRect = firstEl.getBoundingClientRect();
    const lastRect = lastEl.getBoundingClientRect();
    if (firstRect.height > 0) {
      const toolbarApproxWidth = 396;
      const centerX = firstRect.left + Math.min(firstRect.width, 320) / 2;
      const minLeft = 12;
      const maxLeft = Math.max(
        minLeft,
        window.innerWidth - toolbarApproxWidth - 12,
      );
      const clampedLeft = Math.min(
        Math.max(minLeft, centerX - toolbarApproxWidth / 2),
        maxLeft,
      );
      const placeBelow = firstRect.top - 82 < 98;
      const top = placeBelow
        ? Math.min(window.innerHeight - 92, (lastRect.height > 0 ? lastRect.bottom : firstRect.bottom) + 14)
        : Math.max(12, firstRect.top - 82);
      const arrowOffset = Math.min(
        toolbarApproxWidth - 24,
        Math.max(14, centerX - clampedLeft - 5),
      );
      setToolbarPos({
        left: clampedLeft,
        top,
        arrowOffset,
        placement: placeBelow ? 'below' : 'above',
      });
    }
  }, [visibleLineIndices]);

  // Keep selection range & toolbar synced cleanly on any document selectionchange
  useEffect(() => {
    const handleDocumentSelectionChange = () => {
      if (pendingSelectionRef.current) return;
      if (mouseDragRef.current?.movedAcrossLines) return;
      const sel = window.getSelection();
      const container = containerRef.current;

      if (sel && sel.rangeCount > 0 && container) {
        const range = sel.getRangeAt(0);
        const startEl = (
          range.startContainer.nodeType === Node.ELEMENT_NODE
            ? (range.startContainer as Element)
            : range.startContainer.parentElement
        )?.closest<HTMLDivElement>('[data-line-editor]');
        const endEl = (
          range.endContainer.nodeType === Node.ELEMENT_NODE
            ? (range.endContainer as Element)
            : range.endContainer.parentElement
        )?.closest<HTMLDivElement>('[data-line-editor]');

        const spansContainerOutsideLine =
          !range.collapsed &&
          container.contains(range.commonAncestorContainer) &&
          (!startEl || !endEl || startEl !== endEl);

        if (spansContainerOutsideLine) {
          setIsFocused(true);
          return;
        }
      }

      if (
        isAllSelected &&
        sel &&
        sel.rangeCount > 0 &&
        !sel.getRangeAt(0).collapsed &&
        Date.now() - allSelectStampRef.current < 300
      ) {
        return;
      }

      if (isAllSelected) {
        setIsAllSelected(false);
      }
      if (isCrossLineSelection(multiSelection)) {
        if (Date.now() - justFinishedCrossDragRef.current < 260) {
          return;
        }
        if (!sel || sel.rangeCount === 0) return;
      }

      let targetLineEl: HTMLDivElement | null = null;

      if (sel && sel.rangeCount > 0) {
        const anchorNode = sel.anchorNode;
        const anchorEl =
          anchorNode?.nodeType === Node.ELEMENT_NODE
            ? (anchorNode as Element)
            : anchorNode?.parentElement;
        const matched = anchorEl?.closest<HTMLDivElement>('[data-line-editor]');
        if (matched && containerRef.current?.contains(matched)) {
          targetLineEl = matched;
        }
      }

      if (!targetLineEl && document.activeElement instanceof HTMLDivElement) {
        const attr = document.activeElement.getAttribute('data-line-editor');
        if (attr !== null && containerRef.current?.contains(document.activeElement)) {
          targetLineEl = document.activeElement;
        }
      }

      if (!targetLineEl) return;
      const attr = targetLineEl.getAttribute('data-line-editor');
      if (attr === null) return;
      const lineIdx = parseInt(attr, 10);
      if (!Number.isFinite(lineIdx)) return;
      const vis = getVisibleSelectionOffsets(targetLineEl);
      if (!vis) return;
      const unchanged =
        isFocusedRef.current &&
        lineIdx === activeLineIndexRef.current &&
        vis.start === selectionRangeRef.current.start &&
        vis.end === selectionRangeRef.current.end;
      if (unchanged) {
        return;
      }
      setIsFocused(true);
      setActiveLineIndex(lineIdx);
      setCaretIndex(vis.end);
      setSelectionRange(vis);
      measureActiveCaretAndSelection();
    };
    document.addEventListener('selectionchange', handleDocumentSelectionChange);
    return () =>
      document.removeEventListener('selectionchange', handleDocumentSelectionChange);
  }, [isAllSelected, measureActiveCaretAndSelection, multiSelection]);

  const markTypingPulse = useCallback(() => {
    setIsTyping(true);
    setCrestPulseNonce((n) => n + 1);
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      setIsTyping(false);
    }, 520);
  }, []);

  const scheduleLintIdleReveal = useCallback(() => {
    if (lintIdleTimerRef.current !== null) {
      window.clearTimeout(lintIdleTimerRef.current);
    }
    lintIdleTimerRef.current = window.setTimeout(() => {
      lintIdleTimerRef.current = null;
      setActiveTypingCaret(null);
    }, 640);
  }, []);

  useEffect(() => {
    return () => {
      if (lintIdleTimerRef.current !== null) {
        window.clearTimeout(lintIdleTimerRef.current);
      }
    };
  }, []);

  // Cross-line mouse drag selection handlers (both upward and downward dragging across lines)
  const handleLineMouseDown = useCallback(
    (lineIndex: number, e: React.MouseEvent<HTMLDivElement>) => {
      if (readOnly) return;
      if (e.button !== 0) return;
      pendingSelectionRef.current = null;
      setIsAllSelected(false);
      if (e.shiftKey && isFocused && lineIndex !== activeLineIndex) {
        e.preventDefault();
        const resolved = resolveLineAndOffsetFromPoint(e.clientX, e.clientY);
        const focusOff = resolved?.offset ?? 0;
        const sel: MultiLineSelection = {
          anchorLine: activeLineIndex,
          anchorOffset: caretIndex,
          focusLine: lineIndex,
          focusOffset: focusOff,
        };
        justFinishedCrossDragRef.current = Date.now();
        window.getSelection()?.removeAllRanges();
        setMultiSelection(sel);
        const norm = normalizeMultiLineSelection(sel);
        computeToolbarPosForLineRange(norm.startLine, norm.endLine);
        return;
      }

      setMultiSelection(null);
      const resolved = resolveLineAndOffsetFromPoint(e.clientX, e.clientY);
      const parsed = parsedLines[lineIndex];
      const fallbackLen = parsed
        ? runsToPlainText(parseBodyRuns(splitParsedLineParts(parsed).bodyMd)).length
        : 0;
      const anchorOffset =
        resolved && resolved.lineIndex === lineIndex ? resolved.offset : fallbackLen;
      mouseDragRef.current = {
        active: true,
        anchorLine: lineIndex,
        anchorOffset,
        movedAcrossLines: false,
      };
    },
    [
      activeLineIndex,
      caretIndex,
      computeToolbarPosForLineRange,
      isFocused,
      parseBodyRuns,
      parsedLines,
      readOnly,
      resolveLineAndOffsetFromPoint,
    ],
  );

  useEffect(() => {
    const updateCrossLineDrag = (clientX: number, clientY: number) => {
      const drag = mouseDragRef.current;
      if (!drag || !drag.active) return;
      const resolved = resolveLineAndOffsetFromPoint(clientX, clientY);
      if (!resolved) return;

      if (resolved.lineIndex !== drag.anchorLine || drag.movedAcrossLines) {
        drag.movedAcrossLines = true;
        window.getSelection()?.removeAllRanges();
        setSpellPopover(null);
        setToolbarPos(null);
        setIsFocused(true);
        setMultiSelection({
          anchorLine: drag.anchorLine,
          anchorOffset: drag.anchorOffset,
          focusLine: resolved.lineIndex,
          focusOffset: resolved.offset,
        });
      }
    };

    const finalizeCrossLineDrag = (clientX: number, clientY: number) => {
      const drag = mouseDragRef.current;
      if (!drag || !drag.active) return;
      mouseDragRef.current = null;
      if (!drag.movedAcrossLines) return;

      justFinishedCrossDragRef.current = Date.now();
      const resolved = resolveLineAndOffsetFromPoint(clientX, clientY);
      const focusLine = resolved?.lineIndex ?? drag.anchorLine;
      const focusOffset = resolved?.offset ?? drag.anchorOffset;

      if (focusLine === drag.anchorLine) {
        setMultiSelection(null);
        const s = Math.min(drag.anchorOffset, focusOffset);
        const end = Math.max(drag.anchorOffset, focusOffset);
        focusLineAt(focusLine, s, end);
        return;
      }

      const finalSel: MultiLineSelection = {
        anchorLine: drag.anchorLine,
        anchorOffset: drag.anchorOffset,
        focusLine,
        focusOffset,
      };
      window.getSelection()?.removeAllRanges();
      setMultiSelection(finalSel);
      setIsFocused(true);
      setActiveLineIndex(focusLine);
      setCaretIndex(focusOffset);
      const norm = normalizeMultiLineSelection(finalSel);
      computeToolbarPosForLineRange(norm.startLine, norm.endLine);
    };

    const onWindowMouseMove = (e: MouseEvent) => {
      if (!mouseDragRef.current?.active) return;
      if ((e.buttons & 1) === 0) {
        finalizeCrossLineDrag(e.clientX, e.clientY);
        return;
      }
      updateCrossLineDrag(e.clientX, e.clientY);
    };

    const onWindowMouseUp = (e: MouseEvent) => {
      if (!mouseDragRef.current?.active) return;
      finalizeCrossLineDrag(e.clientX, e.clientY);
    };

    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    };
  }, [computeToolbarPosForLineRange, focusLineAt, resolveLineAndOffsetFromPoint]);

  const restoreCaretAfterHistory = useCallback(
    (prevText: string, nextText: string) => {
      const prevLines = prevText.split('\n');
      const nextLines = nextText.split('\n');
      const nextParsedLines = parseMarkdownLines(nextText);
      const nextBlocks = parseDocumentBlocks(nextText);
      const lineSet = new Set(
        nextBlocks
          .filter((b): b is Extract<DocumentBlock, { type: 'line' }> => b.type === 'line')
          .map((b) => b.lineIndex),
      );

      let diffLine = Math.max(0, nextLines.length - 1);
      const maxLen = Math.max(prevLines.length, nextLines.length);
      for (let i = 0; i < maxLen; i++) {
        if (prevLines[i] !== nextLines[i]) {
          diffLine = Math.min(i, Math.max(0, nextLines.length - 1));
          break;
        }
      }

      if (!lineSet.has(diffLine)) {
        const nearest =
          Array.from(lineSet).find((idx) => idx >= diffLine) ??
          Array.from(lineSet).pop() ??
          0;
        diffLine = nearest;
      }

      const parsed = nextParsedLines[diffLine];
      const plain = parsed
        ? runsToPlainText(parseBodyRuns(splitParsedLineParts(parsed).bodyMd))
        : '';
      setIsAllSelected(false);
      setMultiSelection(null);
      setSpellPopover(null);
      setToolbarPos(null);
      setActiveTypingCaret(null);
      focusLineAt(diffLine, plain.length, plain.length);
    },
    [focusLineAt, parseBodyRuns],
  );

  const performUndo = useCallback(() => {
    if (readOnly || !onUndo) return false;
    pendingLocalEchoesRef.current.clear();
    updatePendingTypingStyle(null);
    const prevText = content;
    const nextText = onUndo();
    if (nextText === null) return false;
    playTypingSound(sound, 'backspace', soundVolume);
    markTypingPulse();
    restoreCaretAfterHistory(prevText, nextText);
    return true;
  }, [content, markTypingPulse, onUndo, readOnly, restoreCaretAfterHistory, sound, soundVolume, updatePendingTypingStyle]);

  const performRedo = useCallback(() => {
    if (readOnly || !onRedo) return false;
    pendingLocalEchoesRef.current.clear();
    updatePendingTypingStyle(null);
    const prevText = content;
    const nextText = onRedo();
    if (nextText === null) return false;
    playTypingSound(sound, 'char', soundVolume);
    markTypingPulse();
    restoreCaretAfterHistory(prevText, nextText);
    return true;
  }, [content, markTypingPulse, onRedo, readOnly, restoreCaretAfterHistory, sound, soundVolume, updatePendingTypingStyle]);

  // Capture Ctrl+Z / Cmd+Z (Undo) and Ctrl+Shift+Z / Ctrl+Y (Redo) anywhere inside the editor
  useEffect(() => {
    if (readOnly) return;
    const onUndoRedoKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const lower = e.key.toLowerCase();
      if (lower !== 'z' && lower !== 'y') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') &&
        (!containerRef.current?.contains(target) ||
          target.hasAttribute('data-composer-input'))
      ) {
        return;
      }
      if (lower === 'z' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        performUndo();
      } else if ((lower === 'z' && e.shiftKey) || (lower === 'y' && !e.shiftKey)) {
        e.preventDefault();
        e.stopPropagation();
        performRedo();
      }
    };
    window.addEventListener('keydown', onUndoRedoKeyDown, true);
    return () => window.removeEventListener('keydown', onUndoRedoKeyDown, true);
  }, [performRedo, performUndo, readOnly]);

  const replaceLineInContent = useCallback(
    (lineIndex: number, nextRawLine: string) => {
      const rawLines = content.split('\n');
      rawLines[lineIndex] = nextRawLine;
      return rawLines.join('\n');
    },
    [content],
  );

  // Convert line index + body plain offset to safe markdown insert offset in content
  const toGlobalOffset = useCallback(
    (lineIndex: number, bodyOffset: number): number => {
      const parsed = parsedLines[lineIndex];
      if (!parsed) return content.length;
      if (bodyOffset <= 0) {
        return parsed.start;
      }
      const { bodyMd } = splitParsedLineParts(parsed);
      const runs = parseBodyRuns(bodyMd);
      const plainLen = runsToPlainText(runs).length;
      if (bodyOffset >= plainLen) {
        return Math.min(content.length, parsed.end);
      }
      const { index, out } = splitRunsAt(runs, bodyOffset);
      const mdBefore = runsToInlineMarkdown(out.slice(0, index));
      return Math.min(content.length, parsed.end, parsed.bodyStart + mdBefore.length);
    },
    [content.length, parseBodyRuns, parsedLines],
  );

  const getSafeImageInsertOffset = useCallback((): number => {
    const enclosingBox = blocks.find(
      (b): b is Extract<DocumentBlock, { type: 'box' }> =>
        b.type === 'box' &&
        activeLineIndex >= b.startLineIndex &&
        activeLineIndex <= b.endLineIndex,
    );
    if (enclosingBox) {
      return enclosingBox.end;
    }
    const activeEl = document.activeElement;
    if (activeEl instanceof HTMLElement) {
      const boxEl = activeEl.closest<HTMLElement>('[data-box-end]');
      const endAttr = boxEl?.getAttribute('data-box-end');
      if (endAttr !== null && endAttr !== undefined) {
        const parsedEnd = parseInt(endAttr, 10);
        if (Number.isFinite(parsedEnd)) return parsedEnd;
      }
    }
    return toGlobalOffset(activeLineIndex, caretIndex);
  }, [activeLineIndex, blocks, caretIndex, toGlobalOffset]);

  const getPopoverCoordsForLineOffset = useCallback(
    (lineIndex: number, offset: number, boxWidth: number) => {
      const container = containerRef.current;
      if (!container) {
        return { top: caretCoords.top + caretCoords.lineHeight + 8, left: 0 };
      }
      const containerRect = container.getBoundingClientRect();
      const lineEl = lineRefs.current.get(lineIndex);
      let top = caretCoords.top + caretCoords.lineHeight + 8;
      let left = Math.max(0, Math.min(caretCoords.left, Math.max(0, containerRect.width - boxWidth)));
      if (lineEl) {
        const range = findVisibleTextRangeInDom(lineEl, offset, offset);
        const edge = range ? measureCollapsedCaretRectInLine(lineEl, range) : null;
        if (edge) {
          top = edge.top - containerRect.top + edge.height + 10;
          left = Math.max(
            0,
            Math.min(
              edge.left - containerRect.left,
              Math.max(0, containerRect.width - boxWidth),
            ),
          );
        } else {
          const lineRect = lineEl.getBoundingClientRect();
          top = lineRect.bottom - containerRect.top + 8;
          left = Math.max(
            0,
            Math.min(
              lineRect.left - containerRect.left,
              Math.max(0, containerRect.width - boxWidth),
            ),
          );
        }
      }
      return { top, left };
    },
    [caretCoords.left, caretCoords.lineHeight, caretCoords.top],
  );

  const openPopoverForIssue = useCallback(
    (lineIndex: number, issue: NeuronLintIssue) => {
      const container = containerRef.current;
      const lineEl = lineRefs.current.get(lineIndex);
      if (!container) return;
      const containerRect = container.getBoundingClientRect();
      let top = caretCoords.top + caretCoords.lineHeight + 6;
      let left = Math.max(0, caretCoords.left);
      if (lineEl) {
        const range = findVisibleTextRangeInDom(lineEl, issue.start, issue.end);
        if (range) {
          const wordRect = range.getBoundingClientRect();
          if (wordRect.height > 0) {
            top = wordRect.bottom - containerRect.top + 8;
            left = Math.max(
              0,
              Math.min(
                wordRect.left - containerRect.left,
                Math.max(0, containerRect.width - 288),
              ),
            );
          }
        }
      }
      setSpellPopover({ lineIndex, issue, top, left });
    },
    [
      caretCoords.left,
      caretCoords.lineHeight,
      caretCoords.top,
    ],
  );

  // Core WYSIWYG DOM input handler
  const handleDomInput = useCallback(
    (lineIndex: number, el: HTMLDivElement) => {
      if (readOnly) return;
      pendingSelectionRef.current = null;
      const parsed = parsedLines[lineIndex];
      if (!parsed) return;
      const { prefix: rawPrefix, bodyMd: prevBodyMd, suffix } =
        splitParsedLineParts(parsed);
      const visSel = getVisibleSelectionOffsets(el) ?? { start: 0, end: 0 };
      let rawRuns = domToRuns(el as unknown as DomNodeLike);
      const activePending = pendingTypingStyleRef.current;
      let appliedPendingStyle = false;
      let preferOutsideAfterPending = false;
      if (activePending && activePending.lineIndex === lineIndex && visSel.start === visSel.end) {
        if (visSel.end > activePending.offset) {
          rawRuns = applyExplicitStyleToRange(
            rawRuns,
            activePending.offset,
            visSel.end,
            activePending.style,
          );
          appliedPendingStyle = true;
          preferOutsideAfterPending = !hasAnyActiveTypingMark(activePending.style);
          updatePendingTypingStyle({
            lineIndex,
            offset: visSel.end,
            style: activePending.style,
          });
        } else if (visSel.end < activePending.offset) {
          updatePendingTypingStyle({
            lineIndex,
            offset: visSel.end,
            style: activePending.style,
          });
        }
      }
      const expanded = expandPlainRunsInlineShortcuts(rawRuns, visSel.end, {
        latexEnabled,
      });
      if (expanded.changed) {
        updatePendingTypingStyle(null);
      }
      const runsToSave = expanded.runs;
      const finalCaret = expanded.visibleCaretOffset;
      const nextBodyPlain = runsToPlainText(runsToSave);
      const nextBodyMd = runsToInlineMarkdown(runsToSave);
      const prefix =
        parsed.kind === 'divider' && nextBodyMd.length > 0
          ? (parsed.dividerBase ?? '--')
          : rawPrefix;
      const combinedRaw = prefix + nextBodyMd + suffix;

      // 1. Live trigger: `(B)` anywhere on a line inserts a 2x2 box
      const boxTriggerMatch = boxShortcutEnabled
        ? nextBodyPlain.match(/^(.*?)\(B\)\s*$/)
        : null;
      if (boxTriggerMatch) {
        const beforeCount = boxTriggerMatch[1].trimEnd().length;
        const beforeRuns = beforeCount > 0 ? splitRunsAt(runsToSave, beforeCount).out : [];
        // Keep only runs before (B) cleanly
        let taken = 0;
        const keptBefore: StyledRun[] = [];
        for (const r of beforeRuns) {
          if (taken >= beforeCount) break;
          const takeLen = Math.min(r.text.length, beforeCount - taken);
          if (takeLen > 0) {
            keptBefore.push({ ...r, text: r.text.slice(0, takeLen) });
            taken += takeLen;
          }
        }
        const beforeLine = prefix + runsToInlineMarkdown(keptBefore);
        const boxMd = serializeBoxRows(createDefaultBoxRows(2, 2));
        const rawLines = content.split('\n');
        const boxLineCount = boxMd.split('\n').length;
        const boxStartLineIndex = lineIndex + (beforeLine.trim() ? 1 : 0);
        const replacement = beforeLine.trim()
          ? `${beforeLine}${suffix}\n${boxMd}\n`
          : `${boxMd}\n`;
        const insertedLines = replacement.split('\n');
        rawLines.splice(lineIndex, 1, ...insertedLines);
        pendingSelectionRef.current = null;
        pendingBoxFocusStartLineRef.current = boxStartLineIndex;
        onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
        const afterBoxLine = boxStartLineIndex + boxLineCount;
        setActiveLineIndex(afterBoxLine);
        setCaretIndex(0);
        setSelectionRange({ start: 0, end: 0 });
        setSpellPopover(null);
        setToolbarPos(null);
        playTypingSound(sound, 'enter', soundVolume);
        markTypingPulse();
        return;
      }

      // 1b. Live trigger: `(P)` anywhere on a line inserts a 16x16, 32x32, or 64x64 pixel canvas
      const pixelTriggerMatch = pixelShortcutEnabled
        ? nextBodyPlain.match(/^(.*?)\(P\)\s*$/)
        : null;
      if (pixelTriggerMatch) {
        const beforeCount = pixelTriggerMatch[1].trimEnd().length;
        const beforeRuns = beforeCount > 0 ? splitRunsAt(runsToSave, beforeCount).out : [];
        let taken = 0;
        const keptBefore: StyledRun[] = [];
        for (const r of beforeRuns) {
          if (taken >= beforeCount) break;
          const takeLen = Math.min(r.text.length, beforeCount - taken);
          if (takeLen > 0) {
            keptBefore.push({ ...r, text: r.text.slice(0, takeLen) });
            taken += takeLen;
          }
        }
        const beforeLine = prefix + runsToInlineMarkdown(keptBefore);
        const pixelMd = serializePixelCanvas(createEmptyPixelCanvas(pixelCanvasSize));
        const rawLines = content.split('\n');
        const pixelLineCount = pixelMd.split('\n').length;
        const replacement = beforeLine.trim()
          ? `${beforeLine}${suffix}\n${pixelMd}\n`
          : `${pixelMd}\n`;
        const insertedLines = replacement.split('\n');
        rawLines.splice(lineIndex, 1, ...insertedLines);
        onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
        const afterPixelLine = lineIndex + (beforeLine.trim() ? 1 : 0) + pixelLineCount;
        setActiveLineIndex(afterPixelLine);
        setCaretIndex(0);
        setSelectionRange({ start: 0, end: 0 });
        setSpellPopover(null);
        setToolbarPos(null);
        playTypingSound(sound, 'enter', soundVolume);
        markTypingPulse();
        focusLineAt(afterPixelLine, 0, 0);
        return;
      }

      // 2. Live trigger: `/image` opens file upload picker
      const imgCmdMatch = nextBodyPlain.match(/^(.*?)\/image\s?$/);
      if (imgCmdMatch) {
        const keepLen = imgCmdMatch[1].length;
        const { index, out } = splitRunsAt(runsToSave, keepLen);
        const cleanedMd = runsToInlineMarkdown(out.slice(0, index));
        onChange(
          renumberOrderedLists(replaceLineInContent(lineIndex, prefix + cleanedMd + suffix)),
          {
            discrete: true,
          },
        );
        focusLineAt(lineIndex, keepLen, keepLen);
        hiddenImageInputRef.current?.click();
        return;
      }

      // 3. Multi-line input fallback
      if (nextBodyMd.includes('\n')) {
        const rawLines = content.split('\n');
        const inserted = combinedRaw.split('\n');
        rawLines.splice(lineIndex, 1, ...inserted);
        onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
        const targetLine = lineIndex + inserted.length - 1;
        const lastInsertedParsed = parseMarkdownLines(
          inserted[inserted.length - 1] ?? '',
        )[0];
        const lastBody = lastInsertedParsed
          ? splitParsedLineParts(lastInsertedParsed).bodyMd
          : '';
        const lastVisLen = runsToPlainText(parseBodyRuns(lastBody)).length;
        focusLineAt(targetLine, lastVisLen, lastVisLen);
        markTypingPulse();
        return;
      }

      // 4. Live block conversion on typing `# `, `## `, `### `, `[] `, `* `, `- `, `1. `, `> `, `--`, `---`
      const oldKind = parsed.kind;
      const nextParsedSingle = parseMarkdownLines(combinedRaw)[0];
      const nextText = renumberOrderedLists(replaceLineInContent(lineIndex, combinedRaw));

      setActiveLineIndex(lineIndex);
      setSpellPopover(null);
      markTypingPulse();

      if (nextParsedSingle && nextParsedSingle.kind !== oldKind) {
        if (nextParsedSingle.kind === 'divider') {
          const rawLines = nextText.split('\n');
          const nextLineRaw = rawLines[lineIndex + 1];
          const nextLineIsBlankWritable =
            nextLineRaw !== undefined &&
            nextLineRaw.trim() === '' &&
            parseMarkdownLines(nextLineRaw)[0]?.kind !== 'divider';
          if (!nextLineIsBlankWritable) {
            rawLines.splice(lineIndex + 1, 0, '');
          }
          const finalText = renumberOrderedLists(rawLines.join('\n'));
          onChange(finalText, { discrete: true });
          setActiveTypingCaret(null);
          updatePendingTypingStyle(null);
          setActiveLineIndex(lineIndex + 1);
          setCaretIndex(0);
          setSelectionRange({ start: 0, end: 0 });
          focusLineAt(lineIndex + 1, 0, 0);
          return;
        }
        const updatedParsed = parseMarkdownLines(nextText)[lineIndex] ?? nextParsedSingle;
        const convertedBody = splitParsedLineParts(updatedParsed).bodyMd;
        const convertedPlainLen = runsToPlainText(
          parseBodyRuns(convertedBody),
        ).length;
        onChange(nextText, { discrete: true });
        setActiveTypingCaret(null);
        focusLineAt(lineIndex, convertedPlainLen, convertedPlainLen);
        return;
      }

      const prevLinePlain = runsToPlainText(parseBodyRuns(prevBodyMd));
      const isForwardInsertion = nextBodyPlain.length > prevLinePlain.length;

      // 4a. Auto-convert simple fractions (e.g. `2/4 `) into rendered LaTeX fractions
      if (
        latexEnabled &&
        isForwardInsertion &&
        visSel.start === visSel.end &&
        finalCaret >= 4
      ) {
        const beforeCaret = nextBodyPlain.slice(0, finalCaret);
        const fracMatch = detectAutoFractionAtCaret(beforeCaret);
        if (fracMatch) {
          let curOffset = 0;
          let insideSpecial = false;
          for (const r of runsToSave) {
            const end = curOffset + r.text.length;
            if ((r.code || r.tag || r.latex) && fracMatch.start < end && fracMatch.end > curOffset) {
              insideSpecial = true;
              break;
            }
            curOffset = end;
          }
          if (!insideSpecial) {
            const firstSplit = splitRunsAt(runsToSave, fracMatch.start);
            const secondSplit = splitRunsAt(
              firstSplit.out,
              fracMatch.end + fracMatch.delimiter.length,
            );
            const beforeRuns = secondSplit.out.slice(0, firstSplit.index);
            const afterRuns = secondSplit.out.slice(secondSplit.index);
            const fracRun: StyledRun = { text: fracMatch.tex, latex: true };
            const delimRun: StyledRun = { text: fracMatch.delimiter };
            const nextRuns = [...beforeRuns, fracRun, delimRun, ...afterRuns];
            const nextCaret =
              fracMatch.start + fracMatch.tex.length + fracMatch.delimiter.length;
            const nextDoc = renumberOrderedLists(
              replaceLineInContent(
                lineIndex,
                prefix + runsToInlineMarkdown(nextRuns) + suffix,
              ),
            );
            pendingLocalEchoesRef.current.delete(lineIndex);
            pendingSelectionRef.current = {
              lineIndex,
              start: nextCaret,
              end: nextCaret,
              preferOutsideInlineEnd: true,
            };
            setActiveTypingCaret(null);
            setCaretIndex(nextCaret);
            setSelectionRange({ start: nextCaret, end: nextCaret });
            onChange(nextDoc, { discrete: true });
            playTypingSound(sound, 'space', soundVolume);
            markTypingPulse();
            return;
          }
        }
      }

      // 4b. Offline autocorrect when a user finishes typing a word with a delimiter (` `, `.`, `,`, `!`, `?`, `;`, `:`)
      if (
        autocorrectEnabled &&
        isForwardInsertion &&
        visSel.start === visSel.end &&
        finalCaret >= 2
      ) {
        const beforeCaret = nextBodyPlain.slice(0, finalCaret);
        const wordMatch = beforeCaret.match(
          /(?:^|[^A-Za-z'’])([A-Za-z'’]{1,28})([ \u00A0.,!?;:])$/,
        );
        if (wordMatch) {
          const word = wordMatch[1];
          const delim = wordMatch[2];
          const wordEnd = finalCaret - 1;
          const wordStart = wordEnd - word.length;
          const charBeforeWord = wordStart > 0 ? beforeCaret[wordStart - 1] : '';
          // Protect abbreviations/paths like `e.g.`, `a.i.`, or Roman numeral `i.` at line start
          const skipSingleI =
            word === 'i' &&
            ((wordStart === 0 && delim === '.') ||
              (charBeforeWord !== '' && /[.\/\\@]/.test(charBeforeWord)));
          // Skip autocorrect inside inline code, tag, or LaTeX runs
          let curOffset = 0;
          let insideCode = false;
          for (const r of runsToSave) {
            const end = curOffset + r.text.length;
            if ((r.code || r.tag || r.latex) && wordStart < end && wordEnd > curOffset) {
              insideCode = true;
              break;
            }
            curOffset = end;
          }
          if (!insideCode && !skipSingleI) {
            const replacement = getAutocorrectReplacement(
              word,
              customWordSet,
              ignoredWordSet,
            );
            if (replacement && replacement !== word) {
              const correctedRuns = replaceVisibleRangeInRuns(
                runsToSave,
                wordStart,
                wordEnd,
                replacement,
              );
              const correctedCaret = wordStart + replacement.length + 1;
              const correctedDoc = renumberOrderedLists(
                replaceLineInContent(
                  lineIndex,
                  prefix + runsToInlineMarkdown(correctedRuns) + suffix,
                ),
              );
              pendingLocalEchoesRef.current.delete(lineIndex);
              pendingSelectionRef.current = {
                lineIndex,
                start: correctedCaret,
                end: correctedCaret,
              };
              setActiveTypingCaret(null);
              setCaretIndex(correctedCaret);
              setSelectionRange({ start: correctedCaret, end: correctedCaret });
              onChange(correctedDoc, { discrete: true });
              return;
            }
          }
        }
      }

      // 5. Avoid redundant no-op echoes (e.g. trailing input after compositionend)
      if (nextText === content && nextParsedSingle?.kind === oldKind && !expanded.changed) {
        setActiveTypingCaret({ lineIndex, offset: finalCaret });
        scheduleLintIdleReveal();
        setCaretIndex(finalCaret);
        setSelectionRange({ start: finalCaret, end: finalCaret });
        return;
      }

      // 6. If inline shortcut like *word* or **word** expanded, or pending typing style applied, queue DOM sync
      if (expanded.changed || appliedPendingStyle) {
        pendingLocalEchoesRef.current.delete(lineIndex);
        pendingSelectionRef.current = {
          lineIndex,
          start: finalCaret,
          end: finalCaret,
          preferOutsideInlineEnd: expanded.changed || preferOutsideAfterPending,
        };
      } else {
        const q = pendingLocalEchoesRef.current.get(lineIndex) ?? [];
        q.push(nextBodyMd);
        if (q.length > 32) q.splice(0, q.length - 32);
        pendingLocalEchoesRef.current.set(lineIndex, q);
      }

      setActiveTypingCaret({ lineIndex, offset: finalCaret });
      scheduleLintIdleReveal();
      setCaretIndex(finalCaret);
      setSelectionRange({ start: finalCaret, end: finalCaret });
      onChange(
        nextText,
        expanded.changed
          ? { discrete: true }
          : { coalesceKey: nextText.length < content.length ? 'del' : 'type' },
      );
    },
    [
      autocorrectEnabled,
      boxShortcutEnabled,
      caretCoords.fontSizePx,
      content,
      customWordSet,
      focusLineAt,
      ignoredWordSet,
      latexEnabled,
      markTypingPulse,
      onChange,
      parseBodyRuns,
      parsedLines,
      pixelCanvasSize,
      pixelShortcutEnabled,
      readOnly,
      replaceLineInContent,
      scheduleLintIdleReveal,
      sound,
      soundVolume,
      updatePendingTypingStyle,
    ],
  );

  // Detect `:emoji`, `/latex`, and `#tag` inline queries on active line using visible plain text
  const activeParsedLine = parsedLines[activeLineIndex];
  const activeBodyText = activeParsedLine
    ? splitParsedLineParts(activeParsedLine).bodyMd
    : '';
  const activeRuns = useMemo(
    () => parseBodyRuns(activeBodyText),
    [activeBodyText, parseBodyRuns],
  );
  const activePlainText = useMemo(
    () => runsToPlainText(activeRuns),
    [activeRuns],
  );

  const isOffsetInsideSpecialRun = useCallback(
    (offset: number): boolean => {
      let cursor = 0;
      for (const r of activeRuns) {
        const end = cursor + r.text.length;
        if ((r.code || r.tag || r.latex) && offset > cursor && offset <= end) {
          return true;
        }
        cursor = end;
      }
      return false;
    },
    [activeRuns],
  );

  const activeEmojiMatch = useMemo(() => {
    if (!isFocused || selectionRange.start !== selectionRange.end || spellPopover || latexComposer) {
      return null;
    }
    const clamped = Math.min(caretIndex, activePlainText.length);
    if (isOffsetInsideSpecialRun(clamped)) return null;
    const before = activePlainText.slice(0, clamped);
    const m = findEmojiShortcodeMatch(before);
    if (!m) return null;
    if (dismissedEmojiStart === m.colonStart) return null;
    const items = searchEmojis(m.query, 6);
    if (items.length === 0) return null;
    return { colonStart: m.colonStart, end: clamped, items };
  }, [
    isFocused,
    selectionRange.start,
    selectionRange.end,
    spellPopover,
    latexComposer,
    caretIndex,
    activePlainText,
    isOffsetInsideSpecialRun,
    dismissedEmojiStart,
  ]);

  const activeLatexCmdMatch = useMemo(() => {
    if (
      !latexEnabled ||
      !isFocused ||
      selectionRange.start !== selectionRange.end ||
      spellPopover ||
      latexComposer ||
      activeEmojiMatch
    ) {
      return null;
    }
    const clamped = Math.min(caretIndex, activePlainText.length);
    if (isOffsetInsideSpecialRun(clamped)) return null;
    const before = activePlainText.slice(0, clamped);
    const m = findLatexCommandMatch(before);
    if (!m) return null;
    if (dismissedLatexCmdStart === m.start) return null;
    const items = searchLatexCommands(m.query, 8);
    if (items.length === 0) return null;
    return { start: m.start, end: clamped, prefix: m.prefix, query: m.query, items };
  }, [
    latexEnabled,
    isFocused,
    selectionRange.start,
    selectionRange.end,
    spellPopover,
    latexComposer,
    activeEmojiMatch,
    caretIndex,
    activePlainText,
    isOffsetInsideSpecialRun,
    dismissedLatexCmdStart,
  ]);

  const activeHashTagMatch = useMemo(() => {
    if (
      !isFocused ||
      selectionRange.start !== selectionRange.end ||
      spellPopover ||
      latexComposer ||
      activeEmojiMatch ||
      activeLatexCmdMatch
    ) {
      return null;
    }
    const clamped = Math.min(caretIndex, activePlainText.length);
    if (isOffsetInsideSpecialRun(clamped)) return null;
    const before = activePlainText.slice(0, clamped);
    const m = findInlineHashTagMatch(before);
    if (!m) return null;
    if (dismissedHashTagStart === m.hashStart) return null;

    const scrubbedActiveLine =
      activePlainText.slice(0, m.hashStart) + ' ' + activePlainText.slice(clamped);
    const rawLines = content.split(/\r?\n/);
    if (activeLineIndex >= 0 && activeLineIndex < rawLines.length) {
      rawLines[activeLineIndex] = scrubbedActiveLine;
    }
    const sameNoteTags = extractTagsFromContent(rawLines.join('\n'));
    for (const r of activeRuns) {
      if (r.tag) sameNoteTags.push(r.text);
    }
    const mergedTagsMap = new Map<string, string>();
    for (const t of existingTags) {
      const k = normalizeTagText(t).toLowerCase();
      if (k && !mergedTagsMap.has(k)) mergedTagsMap.set(k, normalizeTagText(t));
    }
    for (const t of sameNoteTags) {
      const k = normalizeTagText(t).toLowerCase();
      if (k && !mergedTagsMap.has(k)) mergedTagsMap.set(k, normalizeTagText(t));
    }

    const items = rankTagSuggestions(m.query, Array.from(mergedTagsMap.values()), {
      maxResults: 6,
    });

    if (items.length === 0) return null;
    return {
      hashStart: m.hashStart,
      end: clamped,
      query: m.query,
      items,
    };
  }, [
    isFocused,
    selectionRange.start,
    selectionRange.end,
    spellPopover,
    latexComposer,
    activeEmojiMatch,
    activeLatexCmdMatch,
    caretIndex,
    activePlainText,
    activeLineIndex,
    content,
    isOffsetInsideSpecialRun,
    dismissedHashTagStart,
    existingTags,
  ]);

  useEffect(() => {
    setEmojiActiveIdx(0);
  }, [activeEmojiMatch?.colonStart, activeEmojiMatch?.items[0]?.slug]);

  useEffect(() => {
    setLatexCmdActiveIdx(0);
  }, [activeLatexCmdMatch?.start, activeLatexCmdMatch?.items[0]?.command]);

  useEffect(() => {
    setHashTagActiveIdx(0);
  }, [activeHashTagMatch?.hashStart, activeHashTagMatch?.items[0]?.tag]);

  useEffect(() => {
    if (dismissedEmojiStart !== null) {
      const before = activePlainText.slice(0, Math.min(caretIndex, activePlainText.length));
      if (!findEmojiShortcodeMatch(before)) {
        setDismissedEmojiStart(null);
      }
    }
    if (dismissedLatexCmdStart !== null) {
      const before = activePlainText.slice(0, Math.min(caretIndex, activePlainText.length));
      if (!findLatexCommandMatch(before)) {
        setDismissedLatexCmdStart(null);
      }
    }
    if (dismissedHashTagStart !== null) {
      const before = activePlainText.slice(0, Math.min(caretIndex, activePlainText.length));
      if (!findInlineHashTagMatch(before)) {
        setDismissedHashTagStart(null);
      }
    }
  }, [
    activePlainText,
    caretIndex,
    dismissedEmojiStart,
    dismissedLatexCmdStart,
    dismissedHashTagStart,
  ]);

  const handlePickEmojiSuggestion = useCallback(
    (item: EmojiSearchItem) => {
      if (!activeEmojiMatch || !activeParsedLine) return;
      const guardKey = `${activeLineIndex}:${activeEmojiMatch.colonStart}:${item.emoji}`;
      const now = Date.now();
      if (
        emojiPickGuardRef.current &&
        emojiPickGuardRef.current.key === guardKey &&
        now - emojiPickGuardRef.current.time < 120
      ) {
        return;
      }
      emojiPickGuardRef.current = { key: guardKey, time: now };

      const replacement = `${item.emoji} `;
      const nextRuns = replaceVisibleRangeInRuns(
        activeRuns,
        activeEmojiMatch.colonStart,
        activeEmojiMatch.end,
        replacement,
      );
      const nextPos = activeEmojiMatch.colonStart + replacement.length;
      const { prefix, suffix } = splitParsedLineParts(activeParsedLine);
      setDismissedEmojiStart(null);
      setEmojiActiveIdx(0);
      setActiveTypingCaret(null);
      playTypingSound(sound, 'char', soundVolume);
      onChange(
        replaceLineInContent(activeLineIndex, prefix + runsToInlineMarkdown(nextRuns) + suffix),
        { discrete: true },
      );
      focusLineAt(activeLineIndex, nextPos, nextPos);
    },
    [
      activeEmojiMatch,
      activeLineIndex,
      activeParsedLine,
      activeRuns,
      focusLineAt,
      onChange,
      replaceLineInContent,
      sound,
      soundVolume,
    ],
  );

  const handlePickLatexCommand = useCallback(
    (entry: LatexCommandEntry) => {
      if (!activeLatexCmdMatch || !activeParsedLine) return;
      const { prefix, suffix } = splitParsedLineParts(activeParsedLine);
      const firstSplit = splitRunsAt(activeRuns, activeLatexCmdMatch.start);
      const secondSplit = splitRunsAt(firstSplit.out, activeLatexCmdMatch.end);
      const before = secondSplit.out.slice(0, firstSplit.index);
      const after = secondSplit.out.slice(secondSplit.index);

      if (entry.templateId) {
        const tmpl = getLatexSlotTemplate(entry.templateId);
        const defaults: Record<string, string> = {};
        if (tmpl) {
          for (const f of tmpl.fields) {
            defaults[f.key] = f.defaultValue ?? '';
          }
        }
        const cleanedRuns = [...before, ...after];
        const coords = getPopoverCoordsForLineOffset(
          activeLineIndex,
          activeLatexCmdMatch.start,
          400,
        );
        setDismissedLatexCmdStart(null);
        setLatexCmdActiveIdx(0);
        setActiveTypingCaret(null);
        pendingLocalEchoesRef.current.delete(activeLineIndex);
        onChange(
          renumberOrderedLists(
            replaceLineInContent(activeLineIndex, prefix + runsToInlineMarkdown(cleanedRuns) + suffix),
          ),
          { discrete: true },
        );
        setLatexComposer({
          lineIndex: activeLineIndex,
          start: activeLatexCmdMatch.start,
          end: activeLatexCmdMatch.start,
          tex: tmpl ? tmpl.buildTex(defaults) : entry.tex,
          displayMode: false,
          activeGroupIdx: 0,
          mode: tmpl ? 'visual' : 'raw',
          slotTemplateId: tmpl ? tmpl.id : null,
          slotValues: defaults,
          activeSlotKey: tmpl?.fields[0]?.key ?? null,
          top: coords.top,
          left: coords.left,
        });
        playTypingSound(sound, 'space', soundVolume);
        setCaretIndex(activeLatexCmdMatch.start);
        setSelectionRange({
          start: activeLatexCmdMatch.start,
          end: activeLatexCmdMatch.start,
        });
        return;
      }

      const afterPlain = runsToPlainText(after);
      const needsSpace = !afterPlain.startsWith(' ');
      const latexRun: StyledRun = { text: entry.tex, latex: true };
      const inserted: StyledRun[] = needsSpace
        ? [latexRun, { text: ' ' }]
        : [latexRun];
      const nextRuns = [...before, ...inserted, ...after];
      const nextPos =
        activeLatexCmdMatch.start + entry.tex.length + (needsSpace ? 1 : 0);

      setDismissedLatexCmdStart(null);
      setLatexCmdActiveIdx(0);
      setActiveTypingCaret(null);
      pendingLocalEchoesRef.current.delete(activeLineIndex);
      playTypingSound(sound, 'char', soundVolume);
      onChange(
        renumberOrderedLists(
          replaceLineInContent(activeLineIndex, prefix + runsToInlineMarkdown(nextRuns) + suffix),
        ),
        { discrete: true },
      );
      focusLineAt(activeLineIndex, nextPos, nextPos);
    },
    [
      activeLatexCmdMatch,
      activeLineIndex,
      activeParsedLine,
      activeRuns,
      focusLineAt,
      getPopoverCoordsForLineOffset,
      onChange,
      replaceLineInContent,
      sound,
      soundVolume,
    ],
  );

  const handlePickHashTag = useCallback(
    (tagText: string) => {
      if (!activeHashTagMatch || !activeParsedLine) return;
      const clean = normalizeTagText(tagText);
      if (!clean) return;
      const { prefix, suffix } = splitParsedLineParts(activeParsedLine);
      const firstSplit = splitRunsAt(activeRuns, activeHashTagMatch.hashStart);
      const secondSplit = splitRunsAt(firstSplit.out, activeHashTagMatch.end);
      const before = secondSplit.out.slice(0, firstSplit.index);
      const after = secondSplit.out.slice(secondSplit.index);
      const afterPlain = runsToPlainText(after);
      const needsSpace = !afterPlain.startsWith(' ');
      const inserted: StyledRun[] = needsSpace
        ? [{ text: clean, tag: true }, { text: ' ' }]
        : [{ text: clean, tag: true }];
      const nextRuns = [...before, ...inserted, ...after];
      const nextPos =
        activeHashTagMatch.hashStart + clean.length + (needsSpace ? 1 : 0);

      setDismissedHashTagStart(null);
      setHashTagActiveIdx(0);
      setActiveTypingCaret(null);
      pendingLocalEchoesRef.current.delete(activeLineIndex);
      playTypingSound(sound, 'char', soundVolume);
      onChange(
        renumberOrderedLists(
          replaceLineInContent(activeLineIndex, prefix + runsToInlineMarkdown(nextRuns) + suffix),
        ),
        { discrete: true },
      );
      focusLineAt(activeLineIndex, nextPos, nextPos);
    },
    [
      activeHashTagMatch,
      activeLineIndex,
      activeParsedLine,
      activeRuns,
      focusLineAt,
      onChange,
      replaceLineInContent,
      sound,
      soundVolume,
    ],
  );

  const getLiveActiveSelection = useCallback(() => {
    const el = lineRefs.current.get(activeLineIndex);
    if (el && document.activeElement === el) {
      const liveRuns = domToRuns(el as unknown as DomNodeLike);
      const vis = getVisibleSelectionOffsets(el);
      if (vis) {
        return {
          s: Math.min(vis.start, vis.end),
          e: Math.max(vis.start, vis.end),
          runs: liveRuns,
          elFocused: true,
        };
      }
    }
    return {
      s: Math.min(selectionRangeRef.current.start, selectionRangeRef.current.end),
      e: Math.max(selectionRangeRef.current.start, selectionRangeRef.current.end),
      runs: activeRuns,
      elFocused: false,
    };
  }, [activeLineIndex, activeRuns]);

  // Inline WYSIWYG toggle formatting (bold, italic, underline, strike, highlight, code, wikilink)
  const runInlineToggle = useCallback(
    (prop: InlineToggleProp) => {
      if (readOnly) return;
      pendingLocalEchoesRef.current.clear();
      if (isAllSelected) {
        updatePendingTypingStyle(null);
        const rawLines = content.split('\n');
        for (const block of blocks) {
          if (block.type !== 'line') continue;
          const parsed = parsedLines[block.lineIndex];
          if (!parsed || parsed.kind === 'divider' || parsed.kind === 'codeblock') continue;
          const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
          const runs = parseBodyRuns(bodyMd);
          const len = runsToPlainText(runs).length;
          if (len === 0) continue;
          rawLines[block.lineIndex] =
            prefix + runsToInlineMarkdown(toggleRunFormat(runs, 0, len, prop)) + suffix;
        }
        onChange(rawLines.join('\n'), { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        window.requestAnimationFrame(() => selectAllDocumentLines());
        return;
      }

      if (multiSelection && isCrossLineSelection(multiSelection)) {
        updatePendingTypingStyle(null);
        const nextText = applyMultiLineInlineToggle(content, parsedLines, multiSelection, prop);
        onChange(nextText, { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        return;
      }

      if (!activeParsedLine) return;
      const { s, e, runs: liveRuns, elFocused } = getLiveActiveSelection();
      if (s === e) {
        const cur = pendingTypingStyleRef.current;
        const baseStyle =
          cur && cur.lineIndex === activeLineIndex && cur.offset === s
            ? cur.style
            : getEffectiveStyleAtOffset(liveRuns, s);
        const nextStyle = toggleTypingStyleProp(baseStyle, prop);
        updatePendingTypingStyle({
          lineIndex: activeLineIndex,
          offset: s,
          style: nextStyle,
        });
        if (!elFocused) {
          const targetEl = lineRefs.current.get(activeLineIndex);
          targetEl?.focus({ preventScroll: true });
          if (targetEl) {
            setVisibleSelectionOffsets(
              targetEl,
              s,
              s,
              !hasAnyActiveTypingMark(nextStyle),
            );
          }
          setIsFocused(true);
        }
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        return;
      }

      updatePendingTypingStyle(null);
      const nextRuns = toggleRunFormat(liveRuns, s, e, prop);
      const { prefix, suffix } = splitParsedLineParts(activeParsedLine);
      onChange(
        replaceLineInContent(
          activeLineIndex,
          prefix + runsToInlineMarkdown(nextRuns) + suffix,
        ),
        { discrete: true },
      );
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      focusLineAt(activeLineIndex, s, e);
    },
    [
      activeLineIndex,
      activeParsedLine,
      blocks,
      content,
      focusLineAt,
      getLiveActiveSelection,
      isAllSelected,
      markTypingPulse,
      multiSelection,
      onChange,
      parseBodyRuns,
      parsedLines,
      readOnly,
      replaceLineInContent,
      selectAllDocumentLines,
      sound,
      soundVolume,
      updatePendingTypingStyle,
    ],
  );

  const runClearInlineFormat = useCallback(() => {
    if (readOnly) return;
    pendingLocalEchoesRef.current.clear();
    if (isAllSelected) {
      updatePendingTypingStyle(null);
      const rawLines = content.split('\n');
      for (const block of blocks) {
        if (block.type !== 'line') continue;
        const parsed = parsedLines[block.lineIndex];
        if (!parsed || parsed.kind === 'divider' || parsed.kind === 'codeblock') continue;
        const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
        const runs = parseBodyRuns(bodyMd);
        const len = runsToPlainText(runs).length;
        if (len === 0) continue;
        rawLines[block.lineIndex] =
          prefix + runsToInlineMarkdown(clearRunsFormat(runs, 0, len)) + suffix;
      }
      onChange(rawLines.join('\n'), { discrete: true });
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      window.requestAnimationFrame(() => selectAllDocumentLines());
      return;
    }
    if (multiSelection && isCrossLineSelection(multiSelection)) {
      updatePendingTypingStyle(null);
      const norm = normalizeMultiLineSelection(multiSelection);
      const rawLines = content.split('\n');
      for (let i = norm.startLine; i <= norm.endLine; i++) {
        const parsed = parsedLines[i];
        if (!parsed || parsed.kind === 'divider' || parsed.kind === 'codeblock') continue;
        const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
        const runs = parseBodyRuns(bodyMd);
        const plainLen = runsToPlainText(runs).length;
        const bounds = getLineVisibleSliceBounds(i, plainLen, norm);
        if (!bounds || bounds.start === bounds.end) continue;
        rawLines[i] =
          prefix +
          runsToInlineMarkdown(clearRunsFormat(runs, bounds.start, bounds.end)) +
          suffix;
      }
      onChange(rawLines.join('\n'), { discrete: true });
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      return;
    }
    if (!activeParsedLine) return;
    const { s, e, runs: liveRuns } = getLiveActiveSelection();
    if (s === e) {
      updatePendingTypingStyle({
        lineIndex: activeLineIndex,
        offset: s,
        style: {},
      });
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      return;
    }
    updatePendingTypingStyle(null);
    const nextRuns = clearRunsFormat(liveRuns, s, e);
    const { prefix, suffix } = splitParsedLineParts(activeParsedLine);
    onChange(
      replaceLineInContent(
        activeLineIndex,
        prefix + runsToInlineMarkdown(nextRuns) + suffix,
      ),
      { discrete: true },
    );
    playTypingSound(sound, 'char', soundVolume);
    markTypingPulse();
    focusLineAt(activeLineIndex, s, e);
  }, [
    activeLineIndex,
    activeParsedLine,
    blocks,
    content,
    focusLineAt,
    getLiveActiveSelection,
    isAllSelected,
    markTypingPulse,
    multiSelection,
    onChange,
    parseBodyRuns,
    parsedLines,
    readOnly,
    replaceLineInContent,
    selectAllDocumentLines,
    sound,
    soundVolume,
    updatePendingTypingStyle,
  ]);

  // Clean replacement color application (replaces any existing color instead of stacking)
  const runApplyColor = useCallback(
    (hex: string | null) => {
      if (readOnly) return;
      pendingLocalEchoesRef.current.clear();
      if (isAllSelected) {
        const rawLines = content.split('\n');
        for (const block of blocks) {
          if (block.type !== 'line') continue;
          const parsed = parsedLines[block.lineIndex];
          if (!parsed || parsed.kind === 'divider' || parsed.kind === 'codeblock') continue;
          const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
          const runs = parseBodyRuns(bodyMd);
          const len = runsToPlainText(runs).length;
          if (len === 0) continue;
          rawLines[block.lineIndex] =
            prefix + runsToInlineMarkdown(applyRunColor(runs, 0, len, hex)) + suffix;
        }
        onChange(rawLines.join('\n'), { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        window.requestAnimationFrame(() => selectAllDocumentLines());
        return;
      }

      if (multiSelection && isCrossLineSelection(multiSelection)) {
        const nextText = applyMultiLineColor(content, parsedLines, multiSelection, hex);
        onChange(nextText, { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        return;
      }

      if (!activeParsedLine) return;
      const { s, e, runs: liveRuns } = getLiveActiveSelection();
      if (s === e) return;
      const nextRuns = applyRunColor(liveRuns, s, e, hex);
      const { prefix, suffix } = splitParsedLineParts(activeParsedLine);
      onChange(
        replaceLineInContent(
          activeLineIndex,
          prefix + runsToInlineMarkdown(nextRuns) + suffix,
        ),
        { discrete: true },
      );
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      focusLineAt(activeLineIndex, s, e);
    },
    [
      activeLineIndex,
      activeParsedLine,
      blocks,
      content,
      focusLineAt,
      getLiveActiveSelection,
      isAllSelected,
      markTypingPulse,
      multiSelection,
      onChange,
      parseBodyRuns,
      parsedLines,
      readOnly,
      replaceLineInContent,
      selectAllDocumentLines,
      sound,
      soundVolume,
    ],
  );

  // Per-selection multi-font application in the notepad editor
  const runApplyFont = useCallback(
    (fontId: string | null) => {
      if (readOnly) return;
      pendingLocalEchoesRef.current.clear();
      if (isAllSelected) {
        updatePendingTypingStyle(null);
        const rawLines = content.split('\n');
        for (const block of blocks) {
          if (block.type !== 'line') continue;
          const parsed = parsedLines[block.lineIndex];
          if (!parsed || parsed.kind === 'divider' || parsed.kind === 'codeblock') continue;
          const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
          const runs = parseBodyRuns(bodyMd);
          const len = runsToPlainText(runs).length;
          if (len === 0) continue;
          rawLines[block.lineIndex] =
            prefix + runsToInlineMarkdown(applyRunFont(runs, 0, len, fontId)) + suffix;
        }
        onChange(rawLines.join('\n'), { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        window.requestAnimationFrame(() => selectAllDocumentLines());
        return;
      }

      if (multiSelection && isCrossLineSelection(multiSelection)) {
        updatePendingTypingStyle(null);
        const nextText = applyMultiLineFont(content, parsedLines, multiSelection, fontId);
        onChange(nextText, { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        return;
      }

      if (!activeParsedLine) return;
      const { s, e, runs: liveRuns, elFocused } = getLiveActiveSelection();
      if (s === e) {
        const cur = pendingTypingStyleRef.current;
        const baseStyle =
          cur && cur.lineIndex === activeLineIndex && cur.offset === s
            ? cur.style
            : getEffectiveStyleAtOffset(liveRuns, s);
        const nextStyle: TypingStyle = { ...baseStyle };
        if (fontId) {
          nextStyle.font = fontId;
        } else {
          delete nextStyle.font;
        }
        updatePendingTypingStyle({
          lineIndex: activeLineIndex,
          offset: s,
          style: nextStyle,
        });
        if (!elFocused) {
          const targetEl = lineRefs.current.get(activeLineIndex);
          targetEl?.focus({ preventScroll: true });
          setIsFocused(true);
        }
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        return;
      }
      updatePendingTypingStyle(null);
      const nextRuns = applyRunFont(liveRuns, s, e, fontId);
      const { prefix, suffix } = splitParsedLineParts(activeParsedLine);
      onChange(
        replaceLineInContent(
          activeLineIndex,
          prefix + runsToInlineMarkdown(nextRuns) + suffix,
        ),
        { discrete: true },
      );
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      focusLineAt(activeLineIndex, s, e);
    },
    [
      activeLineIndex,
      activeParsedLine,
      blocks,
      content,
      focusLineAt,
      getLiveActiveSelection,
      isAllSelected,
      markTypingPulse,
      multiSelection,
      onChange,
      parseBodyRuns,
      parsedLines,
      readOnly,
      replaceLineInContent,
      selectAllDocumentLines,
      sound,
      soundVolume,
      updatePendingTypingStyle,
    ],
  );

  // Per-line alignment across single line, cross-line selection, and Select All
  const runApplyAlign = useCallback(
    (align: TextAlignMode) => {
      if (readOnly) return;
      pendingLocalEchoesRef.current.clear();
      if (isAllSelected) {
        const rawLines = content.split('\n');
        for (const block of blocks) {
          if (block.type !== 'line') continue;
          const parsed = parsedLines[block.lineIndex];
          if (!parsed || parsed.kind === 'divider' || parsed.kind === 'codeblock') continue;
          rawLines[block.lineIndex] = applyAlignmentToRawLine(parsed.raw, align);
        }
        onChange(rawLines.join('\n'), { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        window.requestAnimationFrame(() => selectAllDocumentLines());
        return;
      }

      if (multiSelection && isCrossLineSelection(multiSelection)) {
        const nextText = applyMultiLineAlignment(content, parsedLines, multiSelection, align);
        onChange(nextText, { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        return;
      }

      if (
        !activeParsedLine ||
        activeParsedLine.kind === 'divider' ||
        activeParsedLine.kind === 'codeblock'
      ) {
        return;
      }
      const { s, e } = getLiveActiveSelection();
      const nextRaw = applyAlignmentToRawLine(activeParsedLine.raw, align);
      onChange(replaceLineInContent(activeLineIndex, nextRaw), { discrete: true });
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      const maxVis = activePlainText.length;
      focusLineAt(activeLineIndex, Math.min(s, maxVis), Math.min(e, maxVis));
    },
    [
      activeLineIndex,
      activeParsedLine,
      activePlainText.length,
      blocks,
      content,
      focusLineAt,
      getLiveActiveSelection,
      isAllSelected,
      markTypingPulse,
      multiSelection,
      onChange,
      parsedLines,
      readOnly,
      replaceLineInContent,
      selectAllDocumentLines,
      sound,
      soundVolume,
    ],
  );

  const runApplyHeading = useCallback(
    (level: 1 | 2 | 3) => {
      pendingLocalEchoesRef.current.clear();
      if (isAllSelected) {
        const rawLines = content.split('\n');
        for (const block of blocks) {
          if (block.type !== 'line') continue;
          const parsed = parsedLines[block.lineIndex];
          if (!parsed || parsed.kind === 'divider' || parsed.kind === 'codeblock') continue;
          rawLines[block.lineIndex] = applyHeadingToRawLine(parsed.raw, level);
        }
        onChange(rawLines.join('\n'), { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        window.requestAnimationFrame(() => selectAllDocumentLines());
        return;
      }
      if (multiSelection && isCrossLineSelection(multiSelection)) {
        onChange(applyMultiLineHeading(content, parsedLines, multiSelection, level), {
          discrete: true,
        });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        return;
      }
      if (!activeParsedLine) return;
      const nextRaw = applyHeadingToRawLine(activeParsedLine.raw, level);
      onChange(replaceLineInContent(activeLineIndex, nextRaw), { discrete: true });
      playTypingSound(sound, 'char', soundVolume);
      const maxVis = activePlainText.length;
      focusLineAt(
        activeLineIndex,
        Math.min(selectionRange.start, maxVis),
        Math.min(selectionRange.end, maxVis),
      );
    },
    [
      activeLineIndex,
      activeParsedLine,
      activePlainText.length,
      blocks,
      content,
      focusLineAt,
      isAllSelected,
      markTypingPulse,
      multiSelection,
      onChange,
      parsedLines,
      replaceLineInContent,
      selectAllDocumentLines,
      selectionRange.end,
      selectionRange.start,
      sound,
      soundVolume,
    ],
  );

  const runTogglePrefix = useCallback(
    (kind: 'bullet' | 'ordered' | 'task' | 'quote') => {
      pendingLocalEchoesRef.current.clear();
      if (isAllSelected) {
        const rawLines = content.split('\n');
        for (const block of blocks) {
          if (block.type !== 'line') continue;
          const parsed = parsedLines[block.lineIndex];
          if (!parsed || parsed.kind === 'divider' || parsed.kind === 'codeblock') continue;
          rawLines[block.lineIndex] = toggleRawLinePrefix(parsed.raw, kind);
        }
        onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        window.requestAnimationFrame(() => selectAllDocumentLines());
        return;
      }
      if (multiSelection && isCrossLineSelection(multiSelection)) {
        onChange(
          renumberOrderedLists(
            applyMultiLinePrefix(content, parsedLines, multiSelection, kind),
          ),
          { discrete: true },
        );
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        return;
      }
      if (!activeParsedLine) return;
      const nextRaw = toggleRawLinePrefix(activeParsedLine.raw, kind);
      onChange(renumberOrderedLists(replaceLineInContent(activeLineIndex, nextRaw)), {
        discrete: true,
      });
      playTypingSound(sound, 'char', soundVolume);
      const { s, e } = getLiveActiveSelection();
      const maxVis = activePlainText.length;
      focusLineAt(
        activeLineIndex,
        Math.min(s, maxVis),
        Math.min(e, maxVis),
      );
    },
    [
      activeLineIndex,
      activeParsedLine,
      activePlainText.length,
      blocks,
      content,
      focusLineAt,
      getLiveActiveSelection,
      isAllSelected,
      markTypingPulse,
      multiSelection,
      onChange,
      parsedLines,
      replaceLineInContent,
      selectAllDocumentLines,
      sound,
      soundVolume,
    ],
  );

  const runApplyParagraph = useCallback(() => {
    pendingLocalEchoesRef.current.clear();
    if (isAllSelected) {
      const rawLines = content.split('\n');
      for (const block of blocks) {
        if (block.type !== 'line') continue;
        const parsed = parsedLines[block.lineIndex];
        if (!parsed || parsed.kind === 'divider' || parsed.kind === 'codeblock') continue;
        rawLines[block.lineIndex] = clearRawLinePrefix(parsed.raw);
      }
      onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      window.requestAnimationFrame(() => selectAllDocumentLines());
      return;
    }
    if (multiSelection && isCrossLineSelection(multiSelection)) {
      const norm = normalizeMultiLineSelection(multiSelection);
      const rawLines = content.split('\n');
      for (let i = norm.startLine; i <= norm.endLine; i++) {
        const parsed = parsedLines[i];
        if (!parsed || parsed.kind === 'divider' || parsed.kind === 'codeblock') continue;
        rawLines[i] = clearRawLinePrefix(parsed.raw);
      }
      onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      return;
    }
    if (!activeParsedLine) return;
    const nextRaw = clearRawLinePrefix(activeParsedLine.raw);
    onChange(renumberOrderedLists(replaceLineInContent(activeLineIndex, nextRaw)), {
      discrete: true,
    });
    playTypingSound(sound, 'char', soundVolume);
    markTypingPulse();
    const { s, e } = getLiveActiveSelection();
    const maxVis = activePlainText.length;
    focusLineAt(activeLineIndex, Math.min(s, maxVis), Math.min(e, maxVis));
  }, [
    activeLineIndex,
    activeParsedLine,
    activePlainText.length,
    blocks,
    content,
    focusLineAt,
    getLiveActiveSelection,
    isAllSelected,
    markTypingPulse,
    multiSelection,
    onChange,
    parsedLines,
    replaceLineInContent,
    selectAllDocumentLines,
    sound,
    soundVolume,
  ]);

  const runToggleTaskLine = useCallback(() => {
    if (!activeParsedLine || activeParsedLine.kind === 'divider' || activeParsedLine.kind === 'codeblock') {
      return;
    }
    pendingLocalEchoesRef.current.clear();
    const nextRaw = toggleOrConvertTaskLine(activeParsedLine.raw);
    onChange(renumberOrderedLists(replaceLineInContent(activeLineIndex, nextRaw)), {
      discrete: true,
    });
    playTypingSound(sound, 'space', soundVolume);
    markTypingPulse();
    const { s, e } = getLiveActiveSelection();
    const maxVis = activePlainText.length;
    focusLineAt(activeLineIndex, Math.min(s, maxVis), Math.min(e, maxVis));
  }, [
    activeLineIndex,
    activeParsedLine,
    activePlainText.length,
    focusLineAt,
    getLiveActiveSelection,
    markTypingPulse,
    onChange,
    replaceLineInContent,
    sound,
    soundVolume,
  ]);

  const runIndentList = useCallback(
    (delta: 1 | -1) => {
      if (!activeParsedLine) return;
      const updatedRaw =
        delta === 1
          ? indentRawListLine(activeParsedLine.raw)
          : outdentRawListLine(activeParsedLine.raw);
      if (updatedRaw === null) return;
      pendingLocalEchoesRef.current.clear();
      onChange(renumberOrderedLists(replaceLineInContent(activeLineIndex, updatedRaw)), {
        discrete: true,
      });
      playTypingSound(sound, 'space', soundVolume);
      markTypingPulse();
      const { s, e } = getLiveActiveSelection();
      focusLineAt(activeLineIndex, s, e);
    },
    [
      activeLineIndex,
      activeParsedLine,
      focusLineAt,
      getLiveActiveSelection,
      markTypingPulse,
      onChange,
      replaceLineInContent,
      sound,
      soundVolume,
    ],
  );

  const executeEditorShortcut = useCallback(
    (action: EditorShortcutAction) => {
      switch (action) {
        case 'select-all':
          setMultiSelection(null);
          selectAllDocumentLines();
          return;
        case 'inline-bold':
          runInlineToggle('bold');
          return;
        case 'inline-italic':
          runInlineToggle('italic');
          return;
        case 'inline-underline':
          runInlineToggle('underline');
          return;
        case 'inline-strike':
          runInlineToggle('strike');
          return;
        case 'inline-highlight':
          runInlineToggle('highlight');
          return;
        case 'inline-code':
          runInlineToggle('code');
          return;
        case 'inline-wikilink':
          runInlineToggle('wikilink');
          return;
        case 'clear-inline':
          runClearInlineFormat();
          return;
        case 'heading-1':
          runApplyHeading(1);
          return;
        case 'heading-2':
          runApplyHeading(2);
          return;
        case 'heading-3':
          runApplyHeading(3);
          return;
        case 'paragraph':
          runApplyParagraph();
          return;
        case 'ordered-list':
          runTogglePrefix('ordered');
          return;
        case 'bullet-list':
          runTogglePrefix('bullet');
          return;
        case 'task-list':
          runTogglePrefix('task');
          return;
        case 'blockquote':
          runTogglePrefix('quote');
          return;
        case 'toggle-task':
          runToggleTaskLine();
          return;
        case 'indent-list':
          runIndentList(1);
          return;
        case 'outdent-list':
          runIndentList(-1);
          return;
      }
    },
    [
      runApplyHeading,
      runApplyParagraph,
      runClearInlineFormat,
      runIndentList,
      runInlineToggle,
      runTogglePrefix,
      runToggleTaskLine,
      selectAllDocumentLines,
    ],
  );

  const handlePastePlainText = useCallback(
    (lineIndex: number, text: string, el: HTMLDivElement) => {
      if (readOnly) return;
      const normalized = text.replace(/\r\n?/g, '\n');
      if (isAllSelected) {
        setIsAllSelected(false);
        setMultiSelection(null);
        setToolbarPos(null);
        onChange(normalized, { discrete: true });
        playTypingSound(sound, normalized.includes('\n') ? 'enter' : 'char', soundVolume);
        markTypingPulse();
        const pastedLines = normalized.split('\n');
        const targetIdx = pastedLines.length - 1;
        const lastParsed = parseMarkdownLines(pastedLines[targetIdx] ?? '')[0];
        const bodyMd = lastParsed ? splitParsedLineParts(lastParsed).bodyMd : '';
        const endLen = runsToPlainText(parseBodyRuns(bodyMd)).length;
        focusLineAt(targetIdx, endLen, endLen);
        return;
      }

      if (multiSelection && isCrossLineSelection(multiSelection)) {
        const res = replaceMultiLineRange(content, parsedLines, multiSelection, normalized);
        setMultiSelection(null);
        setToolbarPos(null);
        onChange(res.nextContent, { discrete: true });
        playTypingSound(sound, normalized.includes('\n') ? 'enter' : 'char', soundVolume);
        markTypingPulse();
        focusLineAt(res.nextLineIndex, res.nextCaretOffset, res.nextCaretOffset);
        return;
      }

      const parsed = parsedLines[lineIndex];
      if (!parsed) return;
      const { prefix, suffix } = splitParsedLineParts(parsed);
      const currentRuns = domToRuns(el as unknown as DomNodeLike);
      const vis = getVisibleSelectionOffsets(el) ?? {
        start: runsToPlainText(currentRuns).length,
        end: runsToPlainText(currentRuns).length,
      };
      const s = Math.min(vis.start, vis.end);
      const e = Math.max(vis.start, vis.end);

      if (!normalized.includes('\n')) {
        const splicedRuns = replaceVisibleRangeInRuns(currentRuns, s, e, normalized);
        const expanded = expandPlainRunsInlineShortcuts(
          splicedRuns,
          s + normalized.length,
          { latexEnabled },
        );
        const combinedRaw = prefix + runsToInlineMarkdown(expanded.runs) + suffix;
        const nextParsedSingle = parseMarkdownLines(combinedRaw)[0];
        onChange(replaceLineInContent(lineIndex, combinedRaw), { discrete: true });
        playTypingSound(sound, 'char', soundVolume);
        markTypingPulse();
        if (nextParsedSingle && nextParsedSingle.kind !== parsed.kind) {
          const newBody = splitParsedLineParts(nextParsedSingle).bodyMd;
          const len = runsToPlainText(parseBodyRuns(newBody)).length;
          focusLineAt(lineIndex, len, len);
        } else {
          focusLineAt(
            lineIndex,
            expanded.visibleCaretOffset,
            expanded.visibleCaretOffset,
          );
        }
        return;
      }

      const pasteLines = normalized.split('\n');
      const firstSplit = splitRunsAt(currentRuns, s);
      const secondSplit = splitRunsAt(firstSplit.out, e);
      const beforeRuns = secondSplit.out.slice(0, firstSplit.index);
      const afterRuns = secondSplit.out.slice(secondSplit.index);

      const firstLineMd =
        prefix + runsToInlineMarkdown(beforeRuns) + pasteLines[0];
      const middleLines = pasteLines.slice(1, -1);
      const lastLineText = pasteLines[pasteLines.length - 1];
      const lastLineMd = lastLineText + runsToInlineMarkdown(afterRuns) + suffix;

      const rawLines = content.split('\n');
      rawLines.splice(lineIndex, 1, firstLineMd, ...middleLines, lastLineMd);
      onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
      playTypingSound(sound, 'enter', soundVolume);
      markTypingPulse();

      const targetLine = lineIndex + pasteLines.length - 1;
      focusLineAt(targetLine, lastLineText.length, lastLineText.length);
    },
    [
      content,
      focusLineAt,
      isAllSelected,
      latexEnabled,
      markTypingPulse,
      multiSelection,
      onChange,
      parseBodyRuns,
      parsedLines,
      readOnly,
      replaceLineInContent,
      sound,
      soundVolume,
    ],
  );

  const handleLineKeyDown = useCallback(
    (lineIndex: number, e: React.KeyboardEvent<HTMLDivElement>) => {
      if (readOnly) return;
      const parsed = parsedLines[lineIndex];
      if (!parsed) return;
      const el = e.currentTarget;
      const currentRuns = domToRuns(el as unknown as DomNodeLike);
      const plainText = runsToPlainText(currentRuns);
      const vis = getVisibleSelectionOffsets(el) ?? {
        start: plainText.length,
        end: plainText.length,
      };
      const selStart = vis.start;
      const selEnd = vis.end;

      // Ctrl+A / Cmd+A selects all lines across the entire document
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'a'
      ) {
        e.preventDefault();
        e.stopPropagation();
        selectAllDocumentLines();
        return;
      }

      if (
        e.key === 'Escape' &&
        (spellPopover ||
          dividerPopover ||
          activeEmojiMatch ||
          activeLatexCmdMatch ||
          activeHashTagMatch ||
          toolbarPos ||
          isAllSelected)
      ) {
        e.preventDefault();
        e.stopPropagation();
        setSpellPopover(null);
        setDividerPopover(null);
        setToolbarPos(null);
        setIsAllSelected(false);
        if (activeEmojiMatch) {
          setDismissedEmojiStart(activeEmojiMatch.colonStart);
        }
        if (activeLatexCmdMatch) {
          setDismissedLatexCmdStart(activeLatexCmdMatch.start);
        }
        if (activeHashTagMatch) {
          setDismissedHashTagStart(activeHashTagMatch.hashStart);
        }
        return;
      }

      if (
        activeEmojiMatch &&
        activeEmojiMatch.items.length > 0 &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setEmojiActiveIdx((idx) => (idx + 1) % activeEmojiMatch.items.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setEmojiActiveIdx(
            (idx) =>
              (idx - 1 + activeEmojiMatch.items.length) %
              activeEmojiMatch.items.length,
          );
          return;
        }
        if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
          e.preventDefault();
          if (!e.repeat) {
            handlePickEmojiSuggestion(
              activeEmojiMatch.items[emojiActiveIdx] ?? activeEmojiMatch.items[0],
            );
          }
          return;
        }
      }

      if (
        activeLatexCmdMatch &&
        activeLatexCmdMatch.items.length > 0 &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setLatexCmdActiveIdx(
            (idx) => (idx + 1) % activeLatexCmdMatch.items.length,
          );
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setLatexCmdActiveIdx(
            (idx) =>
              (idx - 1 + activeLatexCmdMatch.items.length) %
              activeLatexCmdMatch.items.length,
          );
          return;
        }
        if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
          e.preventDefault();
          if (!e.repeat) {
            handlePickLatexCommand(
              activeLatexCmdMatch.items[latexCmdActiveIdx] ??
                activeLatexCmdMatch.items[0],
            );
          }
          return;
        }
      }

      if (
        activeHashTagMatch &&
        activeHashTagMatch.items.length > 0 &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setHashTagActiveIdx(
            (idx) => (idx + 1) % activeHashTagMatch.items.length,
          );
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setHashTagActiveIdx(
            (idx) =>
              (idx - 1 + activeHashTagMatch.items.length) %
              activeHashTagMatch.items.length,
          );
          return;
        }
        if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
          e.preventDefault();
          if (!e.repeat) {
            const picked =
              activeHashTagMatch.items[hashTagActiveIdx] ??
              activeHashTagMatch.items[0];
            handlePickHashTag(picked.tag);
          }
          return;
        }
      }

      // Writing & formatting shortcuts (bold, italic, underline, strike, highlight, code, headings, lists, quote, tasks)
      const shortcutAction = matchEditorShortcut(e.nativeEvent);
      if (shortcutAction) {
        e.preventDefault();
        if (shortcutAction === 'select-all') {
          e.stopPropagation();
        }
        executeEditorShortcut(shortcutAction);
        return;
      }

      // Enter: split styled runs cleanly & continue task / bullet / ordered / quote lists
      if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        playTypingSound(sound, 'enter', soundVolume);
        markTypingPulse();
        setSpellPopover(null);
        setDividerPopover(null);
        setToolbarPos(null);
        setActiveTypingCaret(null);
        updatePendingTypingStyle(null);

        const rawLines = content.split('\n');
        const { prefix, suffix } = splitParsedLineParts(parsed);

        if (
          (parsed.kind === 'task' ||
            parsed.kind === 'bullet' ||
            parsed.kind === 'ordered' ||
            parsed.kind === 'quote') &&
          plainText.trim() === ''
        ) {
          rawLines[lineIndex] = '';
          onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
          focusLineAt(lineIndex, 0, 0);
          return;
        }

        const firstSplit = splitRunsAt(currentRuns, selStart);
        const secondSplit = splitRunsAt(firstSplit.out, selEnd);
        const beforeMd = runsToInlineMarkdown(
          secondSplit.out.slice(0, firstSplit.index),
        );
        const afterMd = runsToInlineMarkdown(
          secondSplit.out.slice(secondSplit.index),
        );

        let nextLinePrefix = '';
        if (parsed.kind === 'task') {
          nextLinePrefix = prefix.replace(/\[[ xX]?\]/, (b) =>
            b === '[]' ? '[]' : '[ ]',
          );
        } else if (parsed.kind === 'bullet') {
          nextLinePrefix = prefix;
        } else if (parsed.kind === 'ordered') {
          const numMatch = prefix.match(/^(\s*)(\d+)(\.\s+)$/);
          nextLinePrefix = numMatch
            ? `${numMatch[1]}${parseInt(numMatch[2], 10) + 1}${numMatch[3]}`
            : '1. ';
        } else if (parsed.kind === 'quote') {
          nextLinePrefix = prefix;
        }

        rawLines.splice(
          lineIndex,
          1,
          prefix + beforeMd + suffix,
          nextLinePrefix + afterMd + suffix,
        );
        onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
        focusLineAt(lineIndex + 1, 0, 0);
        return;
      }

      // Tab / Shift+Tab indents or outdents lists
      if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (
          parsed.kind === 'bullet' ||
          parsed.kind === 'ordered' ||
          parsed.kind === 'task'
        ) {
          e.preventDefault();
          const rawLines = content.split('\n');
          if (e.shiftKey) {
            if (parsed.raw.startsWith('  ')) {
              rawLines[lineIndex] = parsed.raw.slice(2);
              onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
            }
          } else {
            rawLines[lineIndex] = `  ${parsed.raw}`;
            onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
          }
          playTypingSound(sound, 'space', soundVolume);
          markTypingPulse();
          focusLineAt(lineIndex, selStart, selEnd);
          return;
        }
      }

      // Backspace at offset 0: unwrap heading/list prefix or merge cleanly with previous line
      if (
        e.key === 'Backspace' &&
        !e.shiftKey &&
        selStart === 0 &&
        selEnd === 0
      ) {
        const lineBodyMd = runsToInlineMarkdown(currentRuns);
        const { suffix: curSuffix } = splitParsedLineParts(parsed);
        if (
          parsed.kind === 'heading' ||
          parsed.kind === 'task' ||
          parsed.kind === 'bullet' ||
          parsed.kind === 'ordered' ||
          parsed.kind === 'quote' ||
          parsed.kind === 'divider'
        ) {
          e.preventDefault();
          setDividerPopover(null);
          playTypingSound(sound, 'backspace', soundVolume, { isRepeat: e.repeat });
          markTypingPulse();
          onChange(
            renumberOrderedLists(
              replaceLineInContent(lineIndex, parsed.indent + lineBodyMd + curSuffix),
            ),
            { discrete: true },
          );
          focusLineAt(lineIndex, 0, 0);
          return;
        }

        if (lineIndex > 0) {
          const posInVisible = visibleLineIndices.indexOf(lineIndex);
          if (posInVisible > 0) {
            const prevIdx = visibleLineIndices[posInVisible - 1];
            const prevParsed = parsedLines[prevIdx];
            if (prevIdx === lineIndex - 1 && prevParsed) {
              e.preventDefault();
              playTypingSound(sound, 'backspace', soundVolume, { isRepeat: e.repeat });
              markTypingPulse();
              if (prevParsed.kind === 'divider') {
                setDividerPopover(null);
                const rawLines = content.split('\n');
                rawLines.splice(prevIdx, 1);
                onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
                focusLineAt(prevIdx, 0, 0);
                return;
              }
              const {
                prefix: prevPrefix,
                bodyMd: prevBodyMd,
                suffix: prevSuffix,
              } = splitParsedLineParts(prevParsed);
              const prevRuns = parseBodyRuns(prevBodyMd);
              const prevPlainLen = runsToPlainText(prevRuns).length;
              const mergedMd = runsToInlineMarkdown([...prevRuns, ...currentRuns]);
              const rawLines = content.split('\n');
              rawLines.splice(prevIdx, 2, prevPrefix + mergedMd + prevSuffix);
              onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
              focusLineAt(prevIdx, prevPlainLen, prevPlainLen);
              return;
            } else if (plainText === '') {
              e.preventDefault();
              const rawLines = content.split('\n');
              rawLines.splice(lineIndex, 1);
              onChange(renumberOrderedLists(rawLines.join('\n')), { discrete: true });
              const prevBodyMd = prevParsed
                ? splitParsedLineParts(prevParsed).bodyMd
                : '';
              const prevPlainLen = runsToPlainText(
                parseBodyRuns(prevBodyMd),
              ).length;
              focusLineAt(prevIdx, prevPlainLen, prevPlainLen);
              return;
            }
          }
        }
      }

      // ArrowUp / ArrowDown / ArrowLeft / ArrowRight across line blocks, completely skipping divider lines
      const visibleKinds = visibleLineIndices.map(
        (idx) => parsedLines[idx]?.kind ?? 'paragraph',
      );

      if (e.key === 'ArrowUp' && !e.shiftKey && !e.metaKey && !e.altKey) {
        const elRect = el.getBoundingClientRect();
        const lineHeightPx =
          parseFloat(window.getComputedStyle(el).lineHeight) || 36;
        const domSel = window.getSelection();
        const r =
          domSel && domSel.rangeCount > 0
            ? domSel.getRangeAt(0).getClientRects()[0]
            : null;
        const onFirstVisualLine = !r || r.top - elRect.top < lineHeightPx * 0.8;
        if (onFirstVisualLine) {
          const posInVisible = visibleLineIndices.indexOf(lineIndex);
          if (posInVisible > 0) {
            const targetVisPos = findNextNonDividerVisiblePos(
              visibleKinds,
              posInVisible,
              -1,
            );
            e.preventDefault();
            if (targetVisPos === null) {
              return;
            }
            playTypingSound(sound, 'nav', soundVolume, { isRepeat: e.repeat });
            markTypingPulse();
            const targetIdx = visibleLineIndices[targetVisPos];
            const targetParsed = parsedLines[targetIdx];
            const targetBodyMd = targetParsed
              ? splitParsedLineParts(targetParsed).bodyMd
              : '';
            const targetVisLen = runsToPlainText(
              parseBodyRuns(targetBodyMd),
            ).length;
            focusLineAt(targetIdx, Math.min(selStart, targetVisLen));
            return;
          }
        }
      }

      if (e.key === 'ArrowDown' && !e.shiftKey && !e.metaKey && !e.altKey) {
        const elRect = el.getBoundingClientRect();
        const lineHeightPx =
          parseFloat(window.getComputedStyle(el).lineHeight) || 36;
        const domSel = window.getSelection();
        const r =
          domSel && domSel.rangeCount > 0
            ? domSel.getRangeAt(0).getClientRects()[0]
            : null;
        const onLastVisualLine = !r || elRect.bottom - r.bottom < lineHeightPx * 0.8;
        if (onLastVisualLine) {
          const posInVisible = visibleLineIndices.indexOf(lineIndex);
          if (posInVisible !== -1 && posInVisible < visibleLineIndices.length - 1) {
            const targetVisPos = findNextNonDividerVisiblePos(
              visibleKinds,
              posInVisible,
              1,
            );
            e.preventDefault();
            playTypingSound(sound, 'nav', soundVolume, { isRepeat: e.repeat });
            markTypingPulse();
            if (targetVisPos === null) {
              const nextIdx = parsedLines.length;
              onChange(`${content}\n`, { discrete: true });
              focusLineAt(nextIdx, 0, 0);
              return;
            }
            const targetIdx = visibleLineIndices[targetVisPos];
            const targetParsed = parsedLines[targetIdx];
            const targetBodyMd = targetParsed
              ? splitParsedLineParts(targetParsed).bodyMd
              : '';
            const targetVisLen = runsToPlainText(
              parseBodyRuns(targetBodyMd),
            ).length;
            focusLineAt(targetIdx, Math.min(selStart, targetVisLen));
            return;
          }
        }
      }

      if (
        e.key === 'ArrowRight' &&
        !e.shiftKey &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        selStart === selEnd &&
        selStart >= plainText.length
      ) {
        const posInVisible = visibleLineIndices.indexOf(lineIndex);
        if (posInVisible !== -1 && posInVisible < visibleLineIndices.length - 1) {
          const targetVisPos = findNextNonDividerVisiblePos(
            visibleKinds,
            posInVisible,
            1,
          );
          e.preventDefault();
          playTypingSound(sound, 'nav', soundVolume, { isRepeat: e.repeat });
          markTypingPulse();
          if (targetVisPos === null) {
            const nextIdx = parsedLines.length;
            onChange(`${content}\n`, { discrete: true });
            focusLineAt(nextIdx, 0, 0);
            return;
          }
          const targetIdx = visibleLineIndices[targetVisPos];
          focusLineAt(targetIdx, 0, 0);
          return;
        }
      }

      if (
        e.key === 'ArrowLeft' &&
        !e.shiftKey &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        selStart === 0 &&
        selEnd === 0
      ) {
        const posInVisible = visibleLineIndices.indexOf(lineIndex);
        if (posInVisible > 0) {
          const targetVisPos = findNextNonDividerVisiblePos(
            visibleKinds,
            posInVisible,
            -1,
          );
          e.preventDefault();
          if (targetVisPos === null) {
            return;
          }
          playTypingSound(sound, 'nav', soundVolume, { isRepeat: e.repeat });
          markTypingPulse();
          const targetIdx = visibleLineIndices[targetVisPos];
          const targetParsed = parsedLines[targetIdx];
          const targetBodyMd = targetParsed
            ? splitParsedLineParts(targetParsed).bodyMd
            : '';
          const targetVisLen = runsToPlainText(
            parseBodyRuns(targetBodyMd),
          ).length;
          focusLineAt(targetIdx, targetVisLen, targetVisLen);
          return;
        }
      }

      // Atomic Backspace / Delete across multi-codepoint emoji graphemes, atomic tags/LaTeX, & zero-width spaces
      if (
        (e.key === 'Backspace' || e.key === 'Delete') &&
        !e.shiftKey &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        selStart === selEnd
      ) {
        const dir = e.key === 'Backspace' ? -1 : 1;
        const canStep =
          (dir === -1 && selStart > 0) ||
          (dir === 1 && selStart < plainText.length);
        if (canStep) {
          const atomicRange = findAtomicTokenRangeAtOffset(currentRuns, selStart, dir);
          if (atomicRange) {
            e.preventDefault();
            const { prefix, suffix } = splitParsedLineParts(parsed);
            const nextRuns = replaceVisibleRangeInRuns(
              currentRuns,
              atomicRange.start,
              atomicRange.end,
              '',
            );
            pendingLocalEchoesRef.current.delete(lineIndex);
            onChange(
              replaceLineInContent(
                lineIndex,
                prefix + runsToInlineMarkdown(nextRuns) + suffix,
              ),
              { discrete: true },
            );
            playTypingSound(sound, 'backspace', soundVolume, { isRepeat: e.repeat });
            markTypingPulse();
            focusLineAt(lineIndex, atomicRange.start, atomicRange.start);
            return;
          }
          const step = stepVisibleOffsetByGrapheme(plainText, selStart, dir);
          const domSel = window.getSelection();
          const focusNode = domSel?.focusNode ?? null;
          const focusOffset = domSel?.focusOffset ?? 0;
          const focusText = focusNode?.nodeType === Node.TEXT_NODE ? (focusNode.textContent ?? '') : '';
          const charAdjacentIsZws =
            focusNode?.nodeType === Node.TEXT_NODE &&
            ((dir === -1 && focusOffset > 0 && focusText[focusOffset - 1] === '\u200B') ||
              (dir === 1 && focusOffset < focusText.length && focusText[focusOffset] === '\u200B'));
          if (step.crossedEmoji || charAdjacentIsZws) {
            e.preventDefault();
            const delStart = Math.min(selStart, step.nextOffset);
            const delEnd = Math.max(selStart, step.nextOffset);
            const { prefix, suffix } = splitParsedLineParts(parsed);
            const nextRuns = replaceVisibleRangeInRuns(
              currentRuns,
              delStart,
              delEnd,
              '',
            );
            pendingLocalEchoesRef.current.delete(lineIndex);
            onChange(
              replaceLineInContent(
                lineIndex,
                prefix + runsToInlineMarkdown(nextRuns) + suffix,
              ),
              { discrete: true },
            );
            playTypingSound(sound, 'backspace', soundVolume, { isRepeat: e.repeat });
            markTypingPulse();
            focusLineAt(lineIndex, delStart, delStart);
            return;
          }
        }
      }

      // Grapheme-aware ArrowLeft / ArrowRight across atomic emojis, tags, LaTeX, and element boundaries
      if (
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        const dir: -1 | 1 = e.key === 'ArrowLeft' ? -1 : 1;
        const domSel = window.getSelection();
        const focusNode = domSel?.focusNode ?? null;
        const focusVis =
          domSel && domSel.rangeCount > 0 && domSel.focusNode && el.contains(domSel.focusNode)
            ? getVisibleOffsetForDomPoint(el, domSel.focusNode, domSel.focusOffset)
            : dir === -1
              ? selStart
              : selEnd;
        const anchorVis =
          domSel && domSel.rangeCount > 0 && domSel.anchorNode && el.contains(domSel.anchorNode)
            ? getVisibleOffsetForDomPoint(el, domSel.anchorNode, domSel.anchorOffset)
            : selStart;

        const atomicRange = findAtomicTokenRangeAtOffset(currentRuns, focusVis, dir);
        if (atomicRange) {
          const nextTarget = dir === -1 ? atomicRange.start : atomicRange.end;
          e.preventDefault();
          if (!e.shiftKey && selStart === selEnd) {
            setVisibleSelectionOffsets(el, nextTarget, nextTarget, false);
            setActiveLineIndex(lineIndex);
            setCaretIndex(nextTarget);
            setSelectionRange({ start: nextTarget, end: nextTarget });
          } else {
            const s = Math.min(anchorVis, nextTarget);
            const end = Math.max(anchorVis, nextTarget);
            setVisibleSelectionOffsets(el, s, end, false);
            setActiveLineIndex(lineIndex);
            setCaretIndex(nextTarget);
            setSelectionRange({ start: s, end });
          }
          measureActiveCaretAndSelection();
          playTypingSound(sound, 'nav', soundVolume, { isRepeat: e.repeat });
          markTypingPulse();
          return;
        }

        const step = stepVisibleOffsetByGrapheme(plainText, focusVis, dir);
        const onElementOrZws = Boolean(
          focusNode &&
            (focusNode.nodeType === Node.ELEMENT_NODE ||
              (focusNode.nodeType === Node.TEXT_NODE &&
                (focusNode.textContent ?? '').includes('\u200B'))),
        );

        if (!e.shiftKey && selStart === selEnd && (step.crossedEmoji || onElementOrZws)) {
          e.preventDefault();
          setVisibleSelectionOffsets(el, step.nextOffset, step.nextOffset, false);
          setActiveLineIndex(lineIndex);
          setCaretIndex(step.nextOffset);
          setSelectionRange({ start: step.nextOffset, end: step.nextOffset });
          measureActiveCaretAndSelection();
          playTypingSound(sound, 'nav', soundVolume, { isRepeat: e.repeat });
          markTypingPulse();
          return;
        }

        if (e.shiftKey && step.crossedEmoji) {
          e.preventDefault();
          const s = Math.min(anchorVis, step.nextOffset);
          const end = Math.max(anchorVis, step.nextOffset);
          setVisibleSelectionOffsets(el, s, end, false);
          setActiveLineIndex(lineIndex);
          setCaretIndex(step.nextOffset);
          setSelectionRange({ start: s, end });
          measureActiveCaretAndSelection();
          playTypingSound(sound, 'nav', soundVolume, { isRepeat: e.repeat });
          markTypingPulse();
          return;
        }
      }

      if (
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === 'PageUp' ||
        e.key === 'PageDown'
      ) {
        markTypingPulse();
      }

      const soundKind = classifyKeyEventForSound({
        key: e.key,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
      });
      if (soundKind) {
        playTypingSound(sound, soundKind, soundVolume, { isRepeat: e.repeat });
        markTypingPulse();
      }
    },
    [
      activeEmojiMatch,
      activeHashTagMatch,
      activeLatexCmdMatch,
      caretCoords.fontSizePx,
      content,
      emojiActiveIdx,
      executeEditorShortcut,
      focusLineAt,
      handlePickEmojiSuggestion,
      handlePickHashTag,
      handlePickLatexCommand,
      hashTagActiveIdx,
      isAllSelected,
      latexCmdActiveIdx,
      markTypingPulse,
      measureActiveCaretAndSelection,
      onChange,
      parsedLines,
      replaceLineInContent,
      sound,
      soundVolume,
      spellPopover,
      toolbarPos,
      updatePendingTypingStyle,
      visibleLineIndices,
    ],
  );

  const handleLineKeyDownRef = useRef(handleLineKeyDown);
  handleLineKeyDownRef.current = handleLineKeyDown;
  const handleLineKeyDownStable = useCallback(
    (lineIndex: number, e: React.KeyboardEvent<HTMLDivElement>) => {
      handleLineKeyDownRef.current(lineIndex, e);
    },
    [],
  );

  // When full document (Ctrl+A) OR cross-line mouse selection is active, handle delete/replace/copy/cut/paste/format cleanly across all selected lines
  const hasCrossLineSel = isCrossLineSelection(multiSelection);
  useEffect(() => {
    if (readOnly || (!isAllSelected && !hasCrossLineSel)) return;

    const getSelectedPlainText = () => {
      if (isAllSelected) {
        return parsedLines
          .map((p) =>
            runsToPlainText(
              parseBodyRuns(splitParsedLineParts(p).bodyMd),
            ),
          )
          .join('\n');
      }
      if (multiSelection) {
        return extractMultiLinePlainText(parsedLines, multiSelection);
      }
      return '';
    };

    const applyReplaceSelection = (replacement: string, soundKind: 'backspace' | 'enter' | 'char') => {
      if (isAllSelected) {
        setIsAllSelected(false);
        setToolbarPos(null);
        onChange(replacement, { discrete: true });
        playTypingSound(sound, soundKind, soundVolume);
        markTypingPulse();
        const nextLen = replacement && replacement !== '\n' ? replacement.length : 0;
        focusLineAt(0, nextLen, nextLen);
        return;
      }
      if (multiSelection) {
        const res = replaceMultiLineRange(content, parsedLines, multiSelection, replacement);
        setMultiSelection(null);
        setToolbarPos(null);
        onChange(renumberOrderedLists(res.nextContent), { discrete: true });
        playTypingSound(sound, soundKind, soundVolume);
        markTypingPulse();
        focusLineAt(res.nextLineIndex, res.nextCaretOffset, res.nextCaretOffset);
      }
    };

    const handleMultiLineKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        return;
      }

      const shortcutAction = matchEditorShortcut(e);
      if (shortcutAction) {
        e.preventDefault();
        e.stopPropagation();
        executeEditorShortcut(shortcutAction);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'x') {
          e.preventDefault();
          e.stopPropagation();
          void navigator.clipboard?.writeText?.(getSelectedPlainText());
          applyReplaceSelection('', 'backspace');
          return;
        }
        if (lower === 'c') {
          e.preventDefault();
          e.stopPropagation();
          void navigator.clipboard?.writeText?.(getSelectedPlainText());
          return;
        }
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        e.stopPropagation();
        applyReplaceSelection('', 'backspace');
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        applyReplaceSelection(isAllSelected ? '' : '\n', 'enter');
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsAllSelected(false);
        setMultiSelection(null);
        setToolbarPos(null);
        focusLineAt(activeLineIndex, caretIndex, caretIndex);
        return;
      }

      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowDown'
      ) {
        playTypingSound(sound, 'nav', soundVolume, { isRepeat: e.repeat });
        markTypingPulse();
        if (isAllSelected) {
          setIsAllSelected(false);
          setToolbarPos(null);
          const firstIdx = visibleLineIndices[0] ?? 0;
          const lastIdx = visibleLineIndices[visibleLineIndices.length - 1] ?? 0;
          if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            focusLineAt(firstIdx, 0, 0);
          } else {
            const lastParsed = parsedLines[lastIdx];
            const len = lastParsed
              ? runsToPlainText(
                  parseBodyRuns(splitParsedLineParts(lastParsed).bodyMd),
                ).length
              : 0;
            focusLineAt(lastIdx, len, len);
          }
          return;
        }
        if (multiSelection) {
          e.preventDefault();
          e.stopPropagation();
          const norm = normalizeMultiLineSelection(multiSelection);
          setMultiSelection(null);
          setToolbarPos(null);
          if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            focusLineAt(norm.startLine, norm.startOffset, norm.startOffset);
          } else {
            focusLineAt(norm.endLine, norm.endOffset, norm.endOffset);
          }
          return;
        }
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1) {
        e.preventDefault();
        e.stopPropagation();
        applyReplaceSelection(e.key, (classifyKey(e.key) ?? 'char') as 'char');
      }
    };

    const handleMultiLineCopy = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        return;
      }
      e.clipboardData?.setData('text/plain', getSelectedPlainText());
      e.preventDefault();
    };

    const handleMultiLineCut = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        return;
      }
      e.clipboardData?.setData('text/plain', getSelectedPlainText());
      e.preventDefault();
      applyReplaceSelection('', 'backspace');
    };

    const handleMultiLinePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        return;
      }
      const items = e.clipboardData?.items;
      const pastedFiles: File[] = [];
      if (items) {
        for (const item of Array.from(items)) {
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) pastedFiles.push(file);
          }
        }
      }
      if (pastedFiles.length === 0 && e.clipboardData?.files) {
        for (const file of Array.from(e.clipboardData.files)) {
          if (
            file.type.startsWith('image/') ||
            /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(file.name)
          ) {
            pastedFiles.push(file);
          }
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        setIsAllSelected(false);
        setMultiSelection(null);
        setToolbarPos(null);
        void onUploadImages(pastedFiles, content.length);
        return;
      }
      const plain = e.clipboardData?.getData('text/plain');
      if (plain !== undefined) {
        e.preventDefault();
        e.stopPropagation();
        const normalized = plain.replace(/\r\n?/g, '\n');
        if (isAllSelected) {
          setIsAllSelected(false);
          setToolbarPos(null);
          onChange(normalized, { discrete: true });
          playTypingSound(sound, normalized.includes('\n') ? 'enter' : 'char', soundVolume);
          markTypingPulse();
          const pastedLines = normalized.split('\n');
          const targetIdx = pastedLines.length - 1;
          const lastParsed = parseMarkdownLines(pastedLines[targetIdx] ?? '')[0];
          const bodyMd = lastParsed ? splitParsedLineParts(lastParsed).bodyMd : '';
          const endLen = runsToPlainText(parseBodyRuns(bodyMd)).length;
          focusLineAt(targetIdx, endLen, endLen);
        } else if (multiSelection) {
          const res = replaceMultiLineRange(content, parsedLines, multiSelection, normalized);
          setMultiSelection(null);
          setToolbarPos(null);
          onChange(res.nextContent, { discrete: true });
          playTypingSound(sound, normalized.includes('\n') ? 'enter' : 'char', soundVolume);
          markTypingPulse();
          focusLineAt(res.nextLineIndex, res.nextCaretOffset, res.nextCaretOffset);
        }
      }
    };

    window.addEventListener('keydown', handleMultiLineKeyDown, true);
    document.addEventListener('copy', handleMultiLineCopy, true);
    document.addEventListener('cut', handleMultiLineCut, true);
    document.addEventListener('paste', handleMultiLinePaste, true);
    return () => {
      window.removeEventListener('keydown', handleMultiLineKeyDown, true);
      document.removeEventListener('copy', handleMultiLineCopy, true);
      document.removeEventListener('cut', handleMultiLineCut, true);
      document.removeEventListener('paste', handleMultiLinePaste, true);
    };
  }, [
    activeLineIndex,
    caretIndex,
    content,
    executeEditorShortcut,
    focusLineAt,
    hasCrossLineSel,
    isAllSelected,
    markTypingPulse,
    multiSelection,
    onChange,
    onUploadImages,
    parseBodyRuns,
    parsedLines,
    readOnly,
    sound,
    soundVolume,
    visibleLineIndices,
  ]);

  // Fallback window listener when editor is mounted but focus sits on document.body (outside inputs/dialogs)
  useEffect(() => {
    if (readOnly) return;
    const handleWindowEditorShortcut = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        if (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('[role="dialog"]')
        ) {
          return;
        }
      }
      if (document.querySelector('[role="dialog"]')) return;
      const shortcutAction = matchEditorShortcut(e);
      if (!shortcutAction) return;
      e.preventDefault();
      e.stopPropagation();
      executeEditorShortcut(shortcutAction);
    };
    window.addEventListener('keydown', handleWindowEditorShortcut);
    return () => window.removeEventListener('keydown', handleWindowEditorShortcut);
  }, [executeEditorShortcut, readOnly]);

  const handleSyncLineSelection = useCallback(
    (lineIndex: number, visStart: number, visEnd: number, clicked = false) => {
      if (readOnly) return;
      const moved =
        lineIndex !== activeLineIndexRef.current ||
        visStart !== selectionRangeRef.current.start ||
        visEnd !== selectionRangeRef.current.end;
      if (clicked || moved) {
        markTypingPulse();
      }
      setActiveLineIndex(lineIndex);
      setCaretIndex(visEnd);
      setSelectionRange({ start: visStart, end: visEnd });
      measureActiveCaretAndSelection();

      const curPending = pendingTypingStyleRef.current;
      if (
        clicked ||
        visStart !== visEnd ||
        !curPending ||
        curPending.lineIndex !== lineIndex ||
        curPending.offset !== visEnd
      ) {
        if (curPending) {
          updatePendingTypingStyle(null);
        }
      }

      if (clicked) {
        setActiveTypingCaret(null);
      } else {
        const lineEl = lineRefs.current.get(lineIndex);
        const plain = lineEl
          ? runsToPlainText(domToRuns(lineEl as unknown as DomNodeLike))
          : (() => {
              const parsed = parsedLines[lineIndex];
              const bodyMd = parsed ? splitParsedLineParts(parsed).bodyMd : '';
              return runsToPlainText(parseBodyRuns(bodyMd));
            })();
        setActiveTypingCaret((prev) => {
          if (!prev || prev.lineIndex !== lineIndex) return null;
          const min = Math.min(prev.offset, visEnd);
          const max = Math.max(prev.offset, visEnd);
          const crossed = /[^A-Za-z'’-]/.test(plain.slice(min, max));
          return crossed || visStart !== visEnd ? null : prev;
        });
      }

      if (clicked && visStart === visEnd && (spellcheckEnabled || harperGrammarEnabled)) {
        const parsed = parsedLines[lineIndex];
        if (!parsed) {
          setSpellPopover(null);
          return;
        }
        const { bodyMd } = splitParsedLineParts(parsed);
        const cache = harperCacheRef.current;
        const cached =
          cache.configSig === effectiveHarperConfigSig
            ? cache.entries.get(bodyMd)
            : undefined;
        const rawLineIssues = cached
          ? filterAndSortIssues(
              cached.issues,
              cached.excludedRanges,
              customWordSet,
              ignoredWordSet,
              null,
            )
          : spellcheckEnabled || harperGrammarEnabled
            ? computeSyncLintIssues(parseBodyRuns(bodyMd), {
                customWords: customWordSet,
                ignoredWords: ignoredWordSet,
                activeCaretInLine: null,
                spellcheckEnabled,
                grammarEnabled: harperGrammarEnabled,
                lintConfig: effectiveHarperLintConfig,
              })
            : [];
        const lineIssues = rawLineIssues.filter((issue) => {
          if (ignoredIssueSet.has(issue.id)) return false;
          if (issue.severity === 'spelling' && !spellcheckEnabled) return false;
          if (issue.severity === 'grammar' && !harperGrammarEnabled) return false;
          return true;
        });
        const clickedIssue = lineIssues.find(
          (issue) => visStart >= issue.start && visStart <= issue.end,
        );
        if (clickedIssue) {
          openPopoverForIssue(lineIndex, clickedIssue);
          return;
        }
        setSpellPopover(null);
      } else if (visStart !== visEnd) {
        setSpellPopover(null);
      }
    },
    [
      customWordSet,
      effectiveHarperConfigSig,
      effectiveHarperLintConfig,
      harperGrammarEnabled,
      ignoredIssueSet,
      ignoredWordSet,
      markTypingPulse,
      measureActiveCaretAndSelection,
      openPopoverForIssue,
      parseBodyRuns,
      parsedLines,
      readOnly,
      spellcheckEnabled,
      updatePendingTypingStyle,
    ],
  );

  const handleToggleTask = useCallback(
    (parsed: ParsedLine) => {
      if (readOnly) return;
      const updated = toggleTaskCheckboxAtLine(content, parsed.start, parsed.end);
      if (updated !== null) {
        onChange(updated, { discrete: true });
        playTypingSound(sound, 'space', soundVolume);
        setSpellPopover(null);
      }
    },
    [content, onChange, readOnly, sound, soundVolume],
  );

  const handleToggleFold = useCallback((lineIndex: number) => {
    setCollapsedHeaders((prev) => {
      const next = new Set(prev);
      if (next.has(lineIndex)) {
        next.delete(lineIndex);
      } else {
        next.add(lineIndex);
      }
      return next;
    });
    setToolbarPos(null);
  }, []);

  const handleAcceptSuggestion = (suggestion: HarperSuggestion) => {
    if (readOnly || !spellPopover) return;
    const { lineIndex, issue } = spellPopover;
    const parsed = parsedLines[lineIndex];
    if (!parsed) return;
    const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
    const runs = parseBodyRuns(bodyMd);
    const plain = runsToPlainText(runs);

    let nextRuns: StyledRun[];
    let nextCaret: number;
    if (suggestion.kind === 'insert_after') {
      nextRuns = replaceVisibleRangeInRuns(
        runs,
        issue.end,
        issue.end,
        suggestion.text,
      );
      nextCaret = issue.end + suggestion.text.length;
    } else if (suggestion.kind === 'remove') {
      const beforeEndsSpace = issue.start > 0 && plain[issue.start - 1] === ' ';
      const afterStartsSpace = plain[issue.end] === ' ';
      const removeEnd =
        beforeEndsSpace && afterStartsSpace ? issue.end + 1 : issue.end;
      nextRuns = replaceVisibleRangeInRuns(runs, issue.start, removeEnd, '');
      nextCaret = issue.start;
    } else {
      nextRuns = replaceVisibleRangeInRuns(
        runs,
        issue.start,
        issue.end,
        suggestion.text,
      );
      nextCaret = issue.start + suggestion.text.length;
    }

    setSpellPopover(null);
    setActiveTypingCaret(null);
    pendingLocalEchoesRef.current.delete(lineIndex);
    playTypingSound(sound, 'char', soundVolume);
    onChange(replaceLineInContent(lineIndex, prefix + runsToInlineMarkdown(nextRuns) + suffix), {
      discrete: true,
    });
    focusLineAt(lineIndex, nextCaret, nextCaret);
  };

  const handleAddToDictionary = () => {
    if (readOnly || !spellPopover) return;
    onAddCustomWord(spellPopover.issue.normalized);
    setSpellPopover(null);
  };

  const handleIgnoreWord = () => {
    if (readOnly || !spellPopover) return;
    const { lineIndex, issue } = spellPopover;
    if (issue.severity === 'spelling' && issue.normalized) {
      setIgnoredWords((prev) =>
        prev.includes(issue.normalized) ? prev : [...prev, issue.normalized],
      );
    }
    setIgnoredIssueIds((prev) =>
      prev.includes(issue.id) ? prev : [...prev, issue.id],
    );
    const parsed = parsedLines[lineIndex];
    if (parsed) {
      const { bodyMd } = splitParsedLineParts(parsed);
      const runs = parseBodyRuns(bodyMd);
      void harperEngine.ignoreIssueInContext(runs, issue).then(() => {
        harperCacheRef.current.entries.clear();
        setHarperResultNonce((n) => n + 1);
      });
    }
    setSpellPopover(null);
  };

  const handleCommitLatex = useCallback(
    (rawTex: string, displayMode: boolean) => {
      if (readOnly || !latexComposer) return;
      const { lineIndex, start, end, isEditing } = latexComposer;
      const trimmed = rawTex.trim();
      setLatexComposer(null);
      const parsed = parsedLines[lineIndex];
      if (!parsed) return;
      const { prefix, bodyMd, suffix } = splitParsedLineParts(parsed);
      const runs = parseBodyRuns(bodyMd);
      if (!trimmed) {
        if (isEditing) {
          const nextRuns = replaceVisibleRangeInRuns(runs, start, end, '');
          pendingLocalEchoesRef.current.delete(lineIndex);
          onChange(
            renumberOrderedLists(
              replaceLineInContent(lineIndex, prefix + runsToInlineMarkdown(nextRuns) + suffix),
            ),
            { discrete: true },
          );
        }
        focusLineAt(lineIndex, start, start);
        return;
      }
      const firstSplit = splitRunsAt(runs, start);
      const secondSplit = splitRunsAt(firstSplit.out, end);
      const before = secondSplit.out.slice(0, firstSplit.index);
      const after = secondSplit.out.slice(secondSplit.index);
      const afterPlain = runsToPlainText(after);
      const needsSpace = !isEditing && !afterPlain.startsWith(' ');
      const latexRun: StyledRun = {
        text: trimmed,
        latex: true,
        ...(displayMode ? { latexDisplay: true } : {}),
      };
      const inserted: StyledRun[] = needsSpace
        ? [latexRun, { text: ' ' }]
        : [latexRun];
      const nextRuns = [...before, ...inserted, ...after];
      const nextCaret = start + trimmed.length + (needsSpace ? 1 : 0);
      pendingLocalEchoesRef.current.delete(lineIndex);
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      onChange(
        renumberOrderedLists(
          replaceLineInContent(lineIndex, prefix + runsToInlineMarkdown(nextRuns) + suffix),
        ),
        { discrete: true },
      );
      focusLineAt(lineIndex, nextCaret, nextCaret);
    },
    [
      focusLineAt,
      latexComposer,
      markTypingPulse,
      onChange,
      parseBodyRuns,
      parsedLines,
      readOnly,
      replaceLineInContent,
      sound,
      soundVolume,
    ],
  );

  const handleToolbarTag = useCallback(() => {
    if (readOnly || !activeParsedLine) return;
    const { s, e, runs: liveRuns } = getLiveActiveSelection();
    const plainSlice = runsToPlainText(liveRuns).slice(s, e);
    const clean = normalizeTagText(plainSlice);
    if (s < e && clean) {
      const { prefix, suffix } = splitParsedLineParts(activeParsedLine);
      const firstSplit = splitRunsAt(liveRuns, s);
      const secondSplit = splitRunsAt(firstSplit.out, e);
      const before = secondSplit.out.slice(0, firstSplit.index);
      const after = secondSplit.out.slice(secondSplit.index);
      const selectedRuns = secondSplit.out.slice(firstSplit.index, secondSplit.index);
      const isAlreadyTag =
        selectedRuns.length > 0 && selectedRuns.every((run) => Boolean(run.tag));
      const nextRuns = isAlreadyTag
        ? [...before, { text: plainSlice }, ...after]
        : [...before, { text: clean, tag: true }, ...after];
      const nextCaret = s + (isAlreadyTag ? plainSlice.length : clean.length);
      pendingLocalEchoesRef.current.delete(activeLineIndex);
      onChange(
        renumberOrderedLists(
          replaceLineInContent(activeLineIndex, prefix + runsToInlineMarkdown(nextRuns) + suffix),
        ),
        { discrete: true },
      );
      playTypingSound(sound, 'char', soundVolume);
      markTypingPulse();
      focusLineAt(activeLineIndex, nextCaret, nextCaret);
      return;
    }
    focusLineAt(activeLineIndex, s, e);
  }, [
    activeLineIndex,
    activeParsedLine,
    focusLineAt,
    getLiveActiveSelection,
    markTypingPulse,
    onChange,
    readOnly,
    replaceLineInContent,
    sound,
    soundVolume,
  ]);

  const handleToolbarLatex = useCallback(() => {
    if (readOnly || !activeParsedLine || !latexEnabled) return;
    const { s, e, runs: liveRuns } = getLiveActiveSelection();
    const plainSlice = runsToPlainText(liveRuns).slice(s, e).trim();
    const parsedSlots = plainSlice ? parseLatexToSlotEditorState(plainSlice) : null;
    const defaultTmpl = !plainSlice ? getLatexSlotTemplate('frac') : null;
    const coords = getPopoverCoordsForLineOffset(activeLineIndex, s, 400);
    setToolbarPos(null);
    if (parsedSlots) {
      const tmpl = getLatexSlotTemplate(parsedSlots.templateId);
      setLatexComposer({
        lineIndex: activeLineIndex,
        start: s,
        end: e,
        tex: plainSlice,
        displayMode: false,
        activeGroupIdx: 0,
        mode: 'visual',
        slotTemplateId: parsedSlots.templateId,
        slotValues: parsedSlots.values,
        activeSlotKey: tmpl?.fields[0]?.key ?? null,
        top: coords.top,
        left: coords.left,
      });
    } else if (defaultTmpl) {
      setLatexComposer({
        lineIndex: activeLineIndex,
        start: s,
        end: e,
        tex: defaultTmpl.buildTex({}),
        displayMode: false,
        activeGroupIdx: 0,
        mode: 'visual',
        slotTemplateId: defaultTmpl.id,
        slotValues: {},
        activeSlotKey: defaultTmpl.fields[0]?.key ?? null,
        top: coords.top,
        left: coords.left,
      });
    } else {
      setLatexComposer({
        lineIndex: activeLineIndex,
        start: s,
        end: e,
        tex: plainSlice,
        displayMode: false,
        activeGroupIdx: 0,
        mode: 'raw',
        slotTemplateId: null,
        slotValues: {},
        activeSlotKey: null,
        top: coords.top,
        left: coords.left,
      });
    }
  }, [
    activeLineIndex,
    activeParsedLine,
    getLiveActiveSelection,
    getPopoverCoordsForLineOffset,
    latexEnabled,
    readOnly,
  ]);

  const handleClickLatexSpan = useCallback(
    (
      lineIndex: number,
      targetEl: HTMLElement,
      tex: string,
      displayMode: boolean,
      startOffset: number,
      endOffset: number,
    ) => {
      if (readOnly) return;
      const container = containerRef.current;
      let top = caretCoords.top + caretCoords.lineHeight + 8;
      let left = 0;
      if (container) {
        const containerRect = container.getBoundingClientRect();
        const rect = targetEl.getBoundingClientRect();
        top = rect.bottom - containerRect.top + 8;
        left = Math.max(
          0,
          Math.min(
            rect.left - containerRect.left,
            Math.max(0, containerRect.width - 400),
          ),
        );
      }
      const parsedSlots = parseLatexToSlotEditorState(tex);
      const tmpl = parsedSlots ? getLatexSlotTemplate(parsedSlots.templateId) : null;
      setSpellPopover(null);
      setToolbarPos(null);
      setActiveLineIndex(lineIndex);
      setCaretIndex(endOffset);
      setSelectionRange({ start: endOffset, end: endOffset });
      setLatexComposer({
        lineIndex,
        start: startOffset,
        end: endOffset,
        tex,
        displayMode,
        isEditing: true,
        activeGroupIdx: 0,
        mode: parsedSlots ? 'visual' : 'raw',
        slotTemplateId: parsedSlots ? parsedSlots.templateId : null,
        slotValues: parsedSlots ? parsedSlots.values : {},
        activeSlotKey: tmpl?.fields[0]?.key ?? null,
        top,
        left,
      });
    },
    [caretCoords.lineHeight, caretCoords.top, readOnly],
  );

  const handleClickDivider = useCallback((lineIndex: number, rect: DOMRect) => {
    if (readOnly) return;
    setDividerPopover((prev) => {
      if (prev && prev.lineIndex === lineIndex) {
        return null;
      }
      const approxWidth = Math.min(340, Math.max(240, window.innerWidth - 24));
      const centerX = rect.left + rect.width / 2;
      const minLeft = 12;
      const maxLeft = Math.max(minLeft, window.innerWidth - approxWidth - 12);
      const left = Math.min(Math.max(minLeft, centerX - approxWidth / 2), maxLeft);
      const placeBelow = rect.top < 168;
      return {
        lineIndex,
        left,
        placement: placeBelow ? 'below' : 'above',
        ...(placeBelow
          ? { top: Math.min(window.innerHeight - 168, rect.bottom + 10) }
          : { bottom: Math.max(12, window.innerHeight - rect.top + 10) }),
      };
    });
    setSpellPopover(null);
    setLatexComposer(null);
    setToolbarPos(null);
    setIsAllSelected(false);
  }, [readOnly]);

  const handleSelectDividerStyle = useCallback(
    (nextStyle: DividerStyle) => {
      if (!dividerPopover) return;
      const target = parsedLines[dividerPopover.lineIndex];
      if (!target || target.kind !== 'divider') return;
      const nextRaw = formatDividerLine({
        baseMarker: target.dividerBase ?? '--',
        style: nextStyle,
        color: target.dividerColor,
      });
      onChange(replaceLineInContent(dividerPopover.lineIndex, nextRaw), {
        discrete: true,
      });
    },
    [dividerPopover, onChange, parsedLines, replaceLineInContent],
  );

  const handleSelectDividerColor = useCallback(
    (nextColor: string | undefined) => {
      if (!dividerPopover) return;
      const target = parsedLines[dividerPopover.lineIndex];
      if (!target || target.kind !== 'divider') return;
      const nextRaw = formatDividerLine({
        baseMarker: target.dividerBase ?? '--',
        style: target.dividerStyle ?? 'solid',
        color: nextColor,
      });
      onChange(replaceLineInContent(dividerPopover.lineIndex, nextRaw), {
        discrete: true,
      });
    },
    [dividerPopover, onChange, parsedLines, replaceLineInContent],
  );

  const handleRemoveDivider = useCallback(() => {
    if (!dividerPopover) return;
    const result = removeDividerLineFromLines(
      content.split('\n'),
      dividerPopover.lineIndex,
    );
    if (!result) return;
    setDividerPopover(null);
    playTypingSound(sound, 'backspace', soundVolume);
    markTypingPulse();
    onChange(renumberOrderedLists(result.nextLines.join('\n')), {
      discrete: true,
    });
    focusLineAt(result.focusLineIndex, 0, 0);
  }, [
    content,
    dividerPopover,
    focusLineAt,
    markTypingPulse,
    onChange,
    sound,
    soundVolume,
  ]);

  // Ref-backed stable callbacks for memoized LineBlock so untouched lines never execute stale closures after box/image/other-line edits
  const handleDomInputRef = useRef(handleDomInput);
  handleDomInputRef.current = handleDomInput;
  const handleDomInputStable = useCallback(
    (lineIndex: number, el: HTMLDivElement) => {
      handleDomInputRef.current(lineIndex, el);
    },
    [],
  );

  const handleLineMouseDownRef = useRef(handleLineMouseDown);
  handleLineMouseDownRef.current = handleLineMouseDown;
  const handleLineMouseDownStable = useCallback(
    (lineIndex: number, e: React.MouseEvent<HTMLDivElement>) => {
      handleLineMouseDownRef.current(lineIndex, e);
    },
    [],
  );

  const handlePastePlainTextRef = useRef(handlePastePlainText);
  handlePastePlainTextRef.current = handlePastePlainText;
  const handlePastePlainTextStable = useCallback(
    (lineIndex: number, text: string, el: HTMLDivElement) => {
      handlePastePlainTextRef.current(lineIndex, text, el);
    },
    [],
  );

  const handleSyncLineSelectionRef = useRef(handleSyncLineSelection);
  handleSyncLineSelectionRef.current = handleSyncLineSelection;
  const handleSyncLineSelectionStable = useCallback(
    (lineIndex: number, visStart: number, visEnd: number, clicked?: boolean) => {
      handleSyncLineSelectionRef.current(lineIndex, visStart, visEnd, clicked);
    },
    [],
  );

  const handleToggleTaskRef = useRef(handleToggleTask);
  handleToggleTaskRef.current = handleToggleTask;
  const handleToggleTaskStable = useCallback((parsedLine: ParsedLine) => {
    handleToggleTaskRef.current(parsedLine);
  }, []);

  const handleToggleFoldRef = useRef(handleToggleFold);
  handleToggleFoldRef.current = handleToggleFold;
  const handleToggleFoldStable = useCallback((lineIndex: number) => {
    handleToggleFoldRef.current(lineIndex);
  }, []);

  const measureActiveCaretRef = useRef(measureActiveCaretAndSelection);
  measureActiveCaretRef.current = measureActiveCaretAndSelection;
  const measureActiveCaretStable = useCallback(() => {
    measureActiveCaretRef.current();
  }, []);

  const handleClickLatexSpanRef = useRef(handleClickLatexSpan);
  handleClickLatexSpanRef.current = handleClickLatexSpan;
  const handleClickLatexSpanStable = useCallback(
    (
      lineIndex: number,
      targetEl: HTMLElement,
      tex: string,
      displayMode: boolean,
      startOffset: number,
      endOffset: number,
    ) => {
      handleClickLatexSpanRef.current(
        lineIndex,
        targetEl,
        tex,
        displayMode,
        startOffset,
        endOffset,
      );
    },
    [],
  );

  const handleClickDividerRef = useRef(handleClickDivider);
  handleClickDividerRef.current = handleClickDivider;
  const handleClickDividerStable = useCallback(
    (lineIndex: number, rect: DOMRect) => {
      handleClickDividerRef.current(lineIndex, rect);
    },
    [],
  );

  const handleFocusLineStable = useCallback((idx: number, s: number, e: number) => {
    pendingSelectionRef.current = null;
    markTypingPulse();
    setActiveLineIndex(idx);
    setIsFocused(true);
    setCaretIndex(e);
    setSelectionRange({ start: s, end: e });
    measureActiveCaretRef.current();
  }, [markTypingPulse]);

  const blurLineStateRef = useRef({
    activeLineIndex,
    multiSelection,
    isAllSelected,
  });
  blurLineStateRef.current = {
    activeLineIndex,
    multiSelection,
    isAllSelected,
  };
  const handleBlurLineStable = useCallback(
    (idx: number) => {
      setActiveTypingCaret((prev) =>
        prev && prev.lineIndex === idx ? null : prev,
      );
      if (pendingTypingStyleRef.current?.lineIndex === idx) {
        updatePendingTypingStyle(null);
      }
      const snap = blurLineStateRef.current;
      if (
        snap.activeLineIndex === idx &&
        !isCrossLineSelection(snap.multiSelection) &&
        !snap.isAllSelected &&
        !hasOpenOverlayRef.current
      ) {
        setIsFocused(false);
        setToolbarPos(null);
      }
    },
    [updatePendingTypingStyle],
  );

  const onSearchTagRef = useRef(onSearchTag);
  onSearchTagRef.current = onSearchTag;
  const handleClickTagStable = useCallback((tag: string) => {
    onSearchTagRef.current?.(tag);
  }, []);

  const hasSelection =
    isAllSelected ||
    isCrossLineSelection(multiSelection) ||
    selectionRange.start !== selectionRange.end;

  const selectionFormatting = useMemo(() => {
    if (!hasSelection) return undefined;
    if (isAllSelected) {
      return getSelectionFormattingState(parsedLines, {
        mode: 'all',
        blocks,
        hiddenIndices: foldInfo.hiddenIndices,
      });
    }
    if (multiSelection && isCrossLineSelection(multiSelection)) {
      return getSelectionFormattingState(parsedLines, {
        mode: 'multi',
        multiSelection,
      });
    }
    return getSelectionFormattingState(parsedLines, {
      mode: 'single',
      lineIndex: activeLineIndex,
      start: selectionRange.start,
      end: selectionRange.end,
    });
  }, [
    activeLineIndex,
    blocks,
    foldInfo.hiddenIndices,
    hasSelection,
    isAllSelected,
    multiSelection,
    parsedLines,
    selectionRange.end,
    selectionRange.start,
  ]);

  const multiNorm = useMemo(
    () =>
      multiSelection && isCrossLineSelection(multiSelection)
        ? normalizeMultiLineSelection(multiSelection)
        : null,
    [multiSelection],
  );

  return (
    <motion.div
      key={noteId}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className={`relative w-full min-w-0 flex-1 pb-[36vh] ${dyslexicMode ? 'neuron-dyslexic' : ''}`}
      onDragOver={(e) => {
        if (readOnly) return;
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          setIsDraggingImage(true);
          if (dragWatchdogRef.current !== null) {
            window.clearTimeout(dragWatchdogRef.current);
          }
          dragWatchdogRef.current = window.setTimeout(() => {
            setIsDraggingImage(false);
          }, 450);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDraggingImage(false);
        }
      }}
      onDrop={(e) => {
        if (readOnly) return;
        setIsDraggingImage(false);
        if (dragWatchdogRef.current !== null) {
          window.clearTimeout(dragWatchdogRef.current);
          dragWatchdogRef.current = null;
        }
        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
          const hasImage = Array.from(files).some(
            (f) =>
              f.type.startsWith('image/') ||
              /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(f.name),
          );
          if (hasImage) {
            e.preventDefault();
            const pos = getSafeImageInsertOffset();
            void onUploadImages(files, pos);
          }
        }
      }}
      onPaste={(e) => {
        if (readOnly) return;
        const items = e.clipboardData?.items;
        const pastedFiles: File[] = [];
        if (items) {
          for (const item of Array.from(items)) {
            if (item.kind === 'file' && item.type.startsWith('image/')) {
              const file = item.getAsFile();
              if (file) pastedFiles.push(file);
            }
          }
        }
        if (pastedFiles.length === 0 && e.clipboardData?.files) {
          for (const file of Array.from(e.clipboardData.files)) {
            if (
              file.type.startsWith('image/') ||
              /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(file.name)
            ) {
              pastedFiles.push(file);
            }
          }
        }
        if (pastedFiles.length > 0) {
          e.preventDefault();
          if (isAllSelected) {
            setIsAllSelected(false);
            setToolbarPos(null);
          }
          const pos = getSafeImageInsertOffset();
          void onUploadImages(pastedFiles, pos);
          return;
        }
        if (isAllSelected) {
          const plain = e.clipboardData?.getData('text/plain');
          if (plain !== undefined) {
            e.preventDefault();
            e.stopPropagation();
            const normalized = plain.replace(/\r\n?/g, '\n');
            setIsAllSelected(false);
            setToolbarPos(null);
            onChange(normalized);
            const pastedLines = normalized.split('\n');
            const targetIdx = pastedLines.length - 1;
            const lastParsed = parseMarkdownLines(pastedLines[targetIdx] ?? '')[0];
            const bodyMd = lastParsed ? splitParsedLineParts(lastParsed).bodyMd : '';
            const endLen = runsToPlainText(parseBodyRuns(bodyMd)).length;
            focusLineAt(targetIdx, endLen, endLen);
          }
        }
      }}
      onCopy={(e) => {
        if (!isAllSelected) return;
        const allPlain = parsedLines
          .map((p) =>
            runsToPlainText(
              parseBodyRuns(splitParsedLineParts(p).bodyMd),
            ),
          )
          .join('\n');
        e.clipboardData?.setData('text/plain', allPlain);
        e.preventDefault();
      }}
      onMouseDown={(e) => {
        if (readOnly) return;
        // Prevent blur+refocus blink of JewelCrest when clicking empty canvas or non-interactive areas
        const target = e.target as HTMLElement | null;
        if (
          target &&
          !target.closest(
            'button, input, textarea, img, [data-line-editor], [contenteditable="true"], [data-box-cell-line], [role="dialog"], [role="listbox"], [role="toolbar"]',
          )
        ) {
          e.preventDefault();
          if (isAllSelected || multiSelection) {
            setIsAllSelected(false);
            setMultiSelection(null);
            setToolbarPos(null);
          }
        }
      }}
      onClick={() => {
        if (readOnly) return;
        if (Date.now() - justFinishedCrossDragRef.current < 260) {
          return;
        }
        const lastVisible = visibleLineIndices[visibleLineIndices.length - 1] ?? 0;
        const lastParsed = parsedLines[lastVisible];
        if (lastParsed?.kind === 'divider') {
          const nextIdx = parsedLines.length;
          onChange(`${content}\n`, { discrete: true });
          focusLineAt(nextIdx, 0, 0);
          return;
        }
        const bodyMd = lastParsed ? splitParsedLineParts(lastParsed).bodyMd : '';
        const visLen = runsToPlainText(parseBodyRuns(bodyMd)).length;
        focusLineAt(lastVisible, visLen, visLen);
      }}
    >
      {/* Hidden image upload input triggered by `/image` */}
      <input
        ref={hiddenImageInputRef}
        type="file"
        accept="image/*"
        multiple
        data-testid="editor-image-input"
        className="hidden"
        aria-label="Choose images to insert"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            const pos = getSafeImageInsertOffset();
            void onUploadImages(e.target.files, pos);
          }
          e.target.value = '';
        }}
      />

      <AnimatePresence>
        {isDraggingImage && (
          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.985 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed inset-6 z-40 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed backdrop-blur-[2px]"
            style={{
              borderColor: 'var(--neuron-accent)',
              backgroundColor: 'color-mix(in srgb, var(--neuron-bg) 82%, transparent)',
            }}
          >
            <ImagePlus
              className="h-8 w-8"
              style={{ color: 'var(--neuron-accent)' }}
              aria-hidden="true"
            />
            <span className="text-sm font-medium text-[var(--neuron-text)]">
              drop image into note
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Block Document Canvas */}
      <div
        ref={containerRef}
        data-all-selected={isAllSelected ? 'true' : 'false'}
        data-active-formats={formatTypingStyleAttribute(
          pendingTypingStyle && pendingTypingStyle.lineIndex === activeLineIndex
            ? pendingTypingStyle.style
            : null,
        )}
        className="relative flex w-full min-w-0 flex-col"
        style={{ fontFamily: 'var(--neuron-font)' }}
      >
        {/* Single Persistent JewelCrest — glides seamlessly across lines, scales with UI & text size */}
        {!readOnly && (
          <div
            aria-hidden="true"
            data-testid="jewel-crest"
            data-typing={isTyping ? 'true' : 'false'}
            data-crest-width={String(caretCoords.crestWidth)}
            data-crest-height={String(caretCoords.height)}
            className="neuron-crest-glide pointer-events-none absolute top-0 left-0 z-20 flex items-center justify-center"
            style={{
              width: `${caretCoords.crestWidth}px`,
              height: `${caretCoords.height}px`,
              opacity:
                isFocused &&
                !hasSelection &&
                !dividerPopover &&
                !latexComposer &&
                activeParsedLine?.kind !== 'divider' &&
                visibleLineIndices.includes(activeLineIndex)
                  ? 1
                  : 0,
              transform: `translate3d(${caretCoords.left}px, ${caretCoords.top}px, 0)`,
            }}
          >
            <JewelCrest
              isTyping={isTyping}
              isFocused={
                isFocused &&
                !hasSelection &&
                !dividerPopover &&
                !latexComposer &&
                activeParsedLine?.kind !== 'divider' &&
                visibleLineIndices.includes(activeLineIndex)
              }
              widthPx={caretCoords.crestWidth}
              pulseNonce={crestPulseNonce}
            />
          </div>
        )}

        {blocks.map((block) => {
          const anchorLine =
            block.type === 'box' || block.type === 'pixel' || block.type === 'album'
              ? block.startLineIndex
              : block.lineIndex;
          if (foldInfo.hiddenIndices.has(anchorLine)) {
            return null;
          }

          if (block.type === 'image') {
            const resolved = imageMap.get(block.imageId);
            const singleItem: ResolvedAlbumItem[] = [
              {
                imageId: block.imageId,
                alt: block.alt,
                image: resolved,
              },
            ];
            return (
              <InlineImageBlock
                key={block.id}
                items={singleItem}
                readOnly={readOnly}
                onInspect={(idx) =>
                  setLightboxTarget({
                    anchorLineIndex: block.lineIndex,
                    anchorImageId: block.imageId,
                    initialIndex: idx,
                    fallbackImage: resolved,
                  })
                }
                onRename={onRenameImage}
                onMediaLoad={measureActiveCaretAndSelection}
                onRemove={() => {
                  onRemoveImageFromNote(block.imageId);
                  const fallbackIdx =
                    visibleLineIndices.find((idx) => idx > block.lineIndex) ??
                    visibleLineIndices[0] ??
                    0;
                  focusLineAt(fallbackIdx, 0, 0);
                }}
              />
            );
          }

          if (block.type === 'album') {
            const resolvedItems: ResolvedAlbumItem[] = block.items.map((it) => ({
              imageId: it.imageId,
              alt: it.alt,
              image: imageMap.get(it.imageId),
            }));
            return (
              <InlineImageBlock
                key={block.id}
                items={resolvedItems}
                readOnly={readOnly}
                onInspect={(idx) =>
                  setLightboxTarget({
                    anchorLineIndex: block.startLineIndex,
                    anchorImageId:
                      block.items[idx]?.imageId ?? block.items[0]?.imageId ?? '',
                    initialIndex: idx,
                    fallbackImage:
                      resolvedItems[idx]?.image ?? resolvedItems[0]?.image,
                  })
                }
                onRename={onRenameImage}
                onMediaLoad={measureActiveCaretAndSelection}
                onRemove={() => {
                  const rawLines = content.split('\n');
                  rawLines.splice(
                    block.startLineIndex,
                    block.endLineIndex - block.startLineIndex + 1,
                  );
                  const nextText = renumberOrderedLists(
                    rawLines.length > 0 ? rawLines.join('\n') : '',
                  );
                  onChange(nextText, { discrete: true });
                  const focusIdx = Math.max(0, block.startLineIndex - 1);
                  focusLineAt(focusIdx, 0, 0);
                }}
              />
            );
          }

          if (block.type === 'pixel') {
            return (
              <PixelCanvasBlock
                key={block.id}
                blockId={block.id}
                data={block.pixelData}
                palette={palette}
                readOnly={readOnly}
                onChangeData={(nextData) => {
                  const serialized = serializePixelCanvas(nextData);
                  const nextContent =
                    content.slice(0, block.start) +
                    serialized +
                    content.slice(block.end);
                  onChange(nextContent, { discrete: true });
                }}
                onDeleteBlock={() => {
                  const rawLines = content.split('\n');
                  rawLines.splice(
                    block.startLineIndex,
                    block.endLineIndex - block.startLineIndex + 1,
                  );
                  const nextText = renumberOrderedLists(
                    rawLines.length > 0 ? rawLines.join('\n') : '',
                  );
                  onChange(nextText, { discrete: true });
                  const focusIdx = Math.max(0, block.startLineIndex - 1);
                  focusLineAt(focusIdx, 0, 0);
                }}
              />
            );
          }

          if (block.type === 'box') {
            return (
              <div key={block.id} data-box-end={block.end} className="w-full min-w-0">
                <TableBoxBlock
                  blockId={block.id}
                  rows={block.rows}
                  colWidths={block.colWidths}
                  blurredCols={block.blurredCols}
                  sound={sound}
                  soundVolume={soundVolume}
                  palette={palette}
                  availableFonts={availableFonts}
                  emojiVendor={emojiVendor}
                  latexEnabled={latexEnabled}
                  readOnly={readOnly}
                  onChangeRows={(nextRows, nextMeta, opts) => {
                    const serialized = serializeBoxRows(nextRows, nextMeta);
                    const nextContent =
                      content.slice(0, block.start) +
                      serialized +
                      content.slice(block.end);
                    onChange(
                      nextContent,
                      opts?.discrete
                        ? { discrete: true }
                        : { coalesceKey: `box-type-${block.id}` },
                    );
                  }}
                  onDeleteBox={() => {
                    const rawLines = content.split('\n');
                    rawLines.splice(
                      block.startLineIndex,
                      block.endLineIndex - block.startLineIndex + 1,
                    );
                    const nextText = renumberOrderedLists(
                      rawLines.length > 0 ? rawLines.join('\n') : '',
                    );
                    onChange(nextText, { discrete: true });
                    const focusIdx = Math.max(0, block.startLineIndex - 1);
                    focusLineAt(focusIdx, 0, 0);
                  }}
                  onExitBelow={() => {
                    const rawLines = content.split('\n');
                    const targetIdx = block.endLineIndex + 1;
                    if (targetIdx < rawLines.length) {
                      focusLineAt(targetIdx, 0, 0);
                      return;
                    }
                    rawLines.push('');
                    onChange(renumberOrderedLists(rawLines.join('\n')), {
                      discrete: true,
                    });
                    focusLineAt(targetIdx, 0, 0);
                  }}
                />
              </div>
            );
          }

          const parsed = parsedLines[block.lineIndex];
          if (!parsed) return null;
          const { bodyMd: bodyText } = splitParsedLineParts(parsed);
          const isLineActive = activeLineIndex === block.lineIndex;
          const inMultiSelection = Boolean(
            multiNorm &&
              block.lineIndex >= multiNorm.startLine &&
              block.lineIndex <= multiNorm.endLine,
          );

          return (
            <LineBlock
              key={block.id}
              block={block}
              parsed={parsed}
              bodyText={bodyText}
              isPrimaryTestId={primaryTestIdLineIndex === block.lineIndex}
              isActiveLine={isLineActive}
              inMultiSelection={inMultiSelection}
              isCollapsed={collapsedHeaders.has(block.lineIndex)}
              hiddenUnderHeaderCount={foldInfo.hiddenCounts.get(block.lineIndex) ?? 0}
              readOnly={readOnly}
              dyslexicMode={dyslexicMode}
              emojiVendor={emojiVendor}
              latexEnabled={latexEnabled}
              uiSize={uiSize}
              textSize={textSize}
              lineSpacing={lineSpacing}
              textWidth={textWidth}
              lineGapPx={activeLineSpacing.lineGapPx}
              lineIssues={lineIssuesMap.get(block.lineIndex) ?? EMPTY_ISSUES}
              layoutSignature={layoutSignature}
              resolveEmoji={resolveEmoji}
              resolveFont={resolveFont}
              pendingSelectionRef={pendingSelectionRef}
              consumeLocalEcho={consumeLocalEcho}
              registerEditable={registerEditable}
              onFocusLine={handleFocusLineStable}
              onBlurLine={handleBlurLineStable}
              onDomInput={handleDomInputStable}
              onLineKeyDown={handleLineKeyDownStable}
              onLineMouseDown={handleLineMouseDownStable}
              onPastePlainText={handlePastePlainTextStable}
              onSyncLineSelection={handleSyncLineSelectionStable}
              onToggleTask={handleToggleTaskStable}
              onToggleFold={handleToggleFoldStable}
              onMeasureActive={measureActiveCaretStable}
              onClickTag={handleClickTagStable}
              onClickLatex={handleClickLatexSpanStable}
              isDividerSelected={dividerPopover?.lineIndex === block.lineIndex}
              onClickDivider={handleClickDividerStable}
            />
          );
        })}

        {/* If document ends with an image, box, or divider, provide a quiet invisible click target below */}
        {(() => {
          if (readOnly) return null;
          const lastBlock = blocks[blocks.length - 1];
          if (!lastBlock) return null;
          const endsWithDivider =
            lastBlock.type === 'line' &&
            parsedLines[lastBlock.lineIndex]?.kind === 'divider';
          if (lastBlock.type === 'line' && !endsWithDivider) return null;
          return (
            <button
              type="button"
              aria-label="Continue writing below"
              onClick={(e) => {
                e.stopPropagation();
                const nextContent = `${content}\n`;
                onChange(nextContent, { discrete: true });
                const nextIdx = content.split('\n').length;
                focusLineAt(nextIdx, 0, 0);
              }}
              className="mt-2 h-8 w-full cursor-text bg-transparent text-left opacity-0"
            />
          );
        })()}

        {/* Emoji shortcode autocomplete popover (:rocket, :brain, etc.) */}
        <AnimatePresence>
          {!readOnly && activeEmojiMatch && (
            <motion.div
              ref={emojiPopoverRef}
              role="listbox"
              aria-label="Emoji suggestions"
              data-testid="emoji-autocomplete"
              initial={{ opacity: 0, y: -4, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -3, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.5 }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => e.stopPropagation()}
              className="absolute z-30 w-56 rounded-lg border p-1.5 shadow-xl"
              style={{
                top: caretCoords.top + caretCoords.lineHeight + 8,
                left: Math.max(
                  0,
                  Math.min(
                    caretCoords.left,
                    Math.max(0, (containerRef.current?.clientWidth ?? 600) - 230),
                  ),
                ),
                backgroundColor: 'var(--neuron-surface)',
                borderColor: 'var(--neuron-border)',
              }}
            >
              {activeEmojiMatch.items.map((item, idx) => {
                const isSelectedOption = idx === emojiActiveIdx;
                return (
                  <button
                    key={item.slug}
                    type="button"
                    role="option"
                    aria-selected={isSelectedOption}
                    onClick={() => handlePickEmojiSuggestion(item)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-white/5"
                    style={{
                      backgroundColor: isSelectedOption
                        ? 'color-mix(in srgb, var(--neuron-accent) 12%, transparent)'
                        : undefined,
                      color: isSelectedOption
                        ? 'var(--neuron-accent)'
                        : 'var(--neuron-text)',
                    }}
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <EmojiGlyph
                        emoji={item.emoji}
                        vendor={emojiVendor}
                        className="text-base"
                      />
                      <span>:{item.slug}:</span>
                    </span>
                    {isSelectedOption && (
                      <span
                        className="text-[10px] opacity-60"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        tab
                      </span>
                    )}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* LaTeX /command autocomplete popover (/times, /frac, /alpha, etc.) */}
        <AnimatePresence>
          {!readOnly && activeLatexCmdMatch && (
            <motion.div
              ref={latexAutocompleteRef}
              role="listbox"
              aria-label="LaTeX command suggestions"
              data-testid="latex-command-autocomplete"
              initial={{ opacity: 0, y: -4, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -3, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.5 }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => e.stopPropagation()}
              className="absolute z-30 w-72 rounded-xl border p-1.5 shadow-2xl backdrop-blur-md"
              style={{
                top: caretCoords.top + caretCoords.lineHeight + 8,
                left: Math.max(
                  0,
                  Math.min(
                    caretCoords.left,
                    Math.max(0, (containerRef.current?.clientWidth ?? 600) - 288),
                  ),
                ),
                backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 95%, #0a0a0c 5%)',
                borderColor: 'var(--neuron-border)',
              }}
            >
              {activeLatexCmdMatch.items.map((entry, idx) => {
                const isSelectedOption = idx === latexCmdActiveIdx;
                return (
                  <button
                    key={entry.command + entry.tex}
                    type="button"
                    role="option"
                    aria-selected={isSelectedOption}
                    onClick={() => handlePickLatexCommand(entry)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-white/5"
                    style={{
                      backgroundColor: isSelectedOption
                        ? 'color-mix(in srgb, var(--neuron-accent) 14%, transparent)'
                        : undefined,
                      color: isSelectedOption
                        ? 'var(--neuron-accent)'
                        : 'var(--neuron-text)',
                    }}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <span
                        className="inline-flex h-5 min-w-6 items-center justify-center rounded border px-1 font-serif text-xs"
                        style={{
                          borderColor: 'var(--neuron-border)',
                          backgroundColor:
                            'color-mix(in srgb, var(--neuron-bg) 45%, transparent)',
                        }}
                      >
                        {entry.label}
                      </span>
                      <span className="font-mono font-medium">
                        {activeLatexCmdMatch.prefix}
                        {entry.command}
                      </span>
                      <span
                        className="truncate text-[11px] opacity-70"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        {entry.title}
                      </span>
                    </span>
                    {isSelectedOption && (
                      <span
                        className="shrink-0 text-[10px] opacity-60"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        {entry.templateId ? 'boxes' : 'tab'}
                      </span>
                    )}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Shadowy inline #tag ghost completion preview */}
        {(() => {
          if (readOnly || !activeHashTagMatch) return null;
          const highlighted =
            activeHashTagMatch.items[hashTagActiveIdx] ??
            activeHashTagMatch.items[0];
          if (!highlighted || highlighted.isNew) return null;
          const cleanTyped = normalizeTagText(activeHashTagMatch.query);
          if (highlighted.tag.toLowerCase() === cleanTyped.toLowerCase()) {
            return null;
          }
          const previewText = highlighted.ghostSuffix
            ? highlighted.ghostSuffix
            : `→ #${highlighted.tag}`;
          const isFuzzyHint = !highlighted.ghostSuffix;
          return (
            <span
              aria-hidden="true"
              data-testid="tag-ghost-preview"
              className="pointer-events-none absolute z-20 inline-flex items-center select-none whitespace-pre"
              style={{
                top: caretCoords.textTop,
                left: isFuzzyHint ? caretCoords.textLeft + 6 : caretCoords.textLeft,
                height: caretCoords.edgeHeight,
                fontSize: caretCoords.fontSizePx,
                fontWeight: caretCoords.fontWeight,
                fontFamily: 'var(--neuron-font)',
                color: 'var(--neuron-muted)',
                opacity: 0.36,
                fontStyle: isFuzzyHint ? 'italic' : 'normal',
              }}
            >
              {previewText}
            </span>
          );
        })()}

        {/* Inline #tag autocomplete popover (spaces allowed) */}
        <AnimatePresence>
          {!readOnly && activeHashTagMatch && (
            <motion.div
              ref={tagAutocompleteRef}
              role="listbox"
              aria-label="Tag suggestions"
              data-testid="tag-autocomplete"
              initial={{ opacity: 0, y: -4, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -3, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.5 }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => e.stopPropagation()}
              className="absolute z-30 w-64 rounded-xl border p-1.5 shadow-2xl backdrop-blur-md"
              style={{
                top: caretCoords.top + caretCoords.lineHeight + 8,
                left: Math.max(
                  0,
                  Math.min(
                    caretCoords.left,
                    Math.max(0, (containerRef.current?.clientWidth ?? 600) - 256),
                  ),
                ),
                backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 95%, #0a0a0c 5%)',
                borderColor: 'var(--neuron-border)',
              }}
            >
              {activeHashTagMatch.items.map((item, idx) => {
                const isSelectedOption = idx === hashTagActiveIdx;
                return (
                  <button
                    key={`${item.tag}-${item.isNew ? 'new' : 'existing'}`}
                    type="button"
                    role="option"
                    aria-selected={isSelectedOption}
                    onMouseEnter={() => setHashTagActiveIdx(idx)}
                    onClick={() => handlePickHashTag(item.tag)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors"
                    style={{
                      backgroundColor: isSelectedOption
                        ? 'color-mix(in srgb, var(--neuron-accent) 14%, transparent)'
                        : undefined,
                      color: 'var(--neuron-text)',
                    }}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium">
                      <span
                        aria-hidden="true"
                        className="shrink-0 font-semibold"
                        style={{
                          color: 'var(--neuron-accent)',
                          opacity: isSelectedOption ? 0.95 : 0.7,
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

        {/* Animated Harper Spellcheck & Grammar Popover */}
        <AnimatePresence>
          {!readOnly && spellPopover && (
            <HarperLintPopover
              popoverRef={popoverRef}
              state={spellPopover}
              onAcceptSuggestion={handleAcceptSuggestion}
              onAddToDictionary={handleAddToDictionary}
              onIgnoreInNote={handleIgnoreWord}
              onDisableRule={
                onDisableHarperRule
                  ? (ruleKey) => {
                      onDisableHarperRule(ruleKey);
                      setSpellPopover(null);
                    }
                  : undefined
              }
            />
          )}
        </AnimatePresence>

        {/* Interactive Visual Calculator Box & Raw LaTeX Popover */}
        <AnimatePresence>
          {!readOnly && latexComposer && (
            <LatexComposerPopover
              popoverRef={latexPopoverRef}
              inputRef={latexInputRef}
              state={latexComposer}
              onChangeState={setLatexComposer}
              onCommit={handleCommitLatex}
              onCancel={() => {
                const { lineIndex, start } = latexComposer;
                setLatexComposer(null);
                focusLineAt(lineIndex, start, start);
              }}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Floating Selection Formatting Toolbar */}
      <AnimatePresence>
        {!readOnly && hasSelection && toolbarPos && (
          <SelectionToolbar
            position={toolbarPos}
            palette={palette}
            formatting={selectionFormatting}
            onHeading={runApplyHeading}
            onBold={() => runInlineToggle('bold')}
            onItalic={() => runInlineToggle('italic')}
            onUnderline={() => runInlineToggle('underline')}
            onStrike={() => runInlineToggle('strike')}
            onHighlight={() => runInlineToggle('highlight')}
            onWikilink={() => runInlineToggle('wikilink')}
            onClearFormat={runClearInlineFormat}
            onTag={handleToolbarTag}
            onLatex={latexEnabled ? handleToolbarLatex : undefined}
            onQuote={() => runTogglePrefix('quote')}
            onBullet={() => runTogglePrefix('bullet')}
            onOrdered={() => runTogglePrefix('ordered')}
            onTask={() => runTogglePrefix('task')}
            availableFonts={availableFonts}
            onApplyFont={runApplyFont}
            onAlign={runApplyAlign}
            onApplyColor={runApplyColor}
          />
        )}
      </AnimatePresence>

      {/* Interactive Divider Design & Palette Color Popover */}
      <AnimatePresence>
        {!readOnly &&
          dividerPopover &&
          parsedLines[dividerPopover.lineIndex]?.kind === 'divider' && (
            <DividerStylePopover
              popoverRef={dividerPopoverRef}
              popover={dividerPopover}
              currentStyle={
                parsedLines[dividerPopover.lineIndex]?.dividerStyle ?? 'solid'
              }
              currentColor={parsedLines[dividerPopover.lineIndex]?.dividerColor}
              palette={palette}
              onSelectStyle={handleSelectDividerStyle}
              onSelectColor={handleSelectDividerColor}
              onRemove={handleRemoveDivider}
            />
          )}
      </AnimatePresence>

      {/* Lightbox & drawing / album editor for note images */}
      <ImageLightbox
        image={activeLightboxAlbumImages[0] ?? null}
        albumImages={activeLightboxAlbumImages}
        initialIndex={lightboxTarget?.initialIndex ?? 0}
        palette={palette}
        onSaveImage={
          readOnly
            ? undefined
            : (updated) => {
                onUpdateImage?.(updated);
              }
        }
        onRenameImage={readOnly ? undefined : onRenameImage}
        onAddImages={
          !readOnly && onUploadImageFiles && activeLightboxBlock
            ? async (files) => {
                const added = await onUploadImageFiles(files);
                if (added.length === 0) return;
                const existingItems =
                  activeLightboxBlock.type === 'image'
                    ? [
                        {
                          imageId: activeLightboxBlock.imageId,
                          alt: activeLightboxBlock.alt,
                        },
                      ]
                    : activeLightboxBlock.items;
                const nextItems = [
                  ...existingItems,
                  ...added.map((img) => ({ imageId: img.id, alt: img.name })),
                ];
                const serialized = serializeAlbumMarkdown(nextItems);
                const nextContent =
                  content.slice(0, activeLightboxBlock.start) +
                  serialized +
                  content.slice(activeLightboxBlock.end);
                onChange(nextContent, { discrete: true });
              }
            : undefined
        }
        onReorderAlbum={
          !readOnly && activeLightboxBlock && activeLightboxBlock.type === 'album'
            ? (fromIndex, toIndex) => {
                const nextItems = [...activeLightboxBlock.items];
                if (
                  fromIndex < 0 ||
                  toIndex < 0 ||
                  fromIndex >= nextItems.length ||
                  toIndex >= nextItems.length ||
                  fromIndex === toIndex
                ) {
                  return;
                }
                const [moved] = nextItems.splice(fromIndex, 1);
                nextItems.splice(toIndex, 0, moved);
                const serialized = serializeAlbumMarkdown(nextItems);
                const nextContent =
                  content.slice(0, activeLightboxBlock.start) +
                  serialized +
                  content.slice(activeLightboxBlock.end);
                onChange(nextContent, { discrete: true });
              }
            : undefined
        }
        onRemoveFromAlbum={
          !readOnly && activeLightboxBlock && activeLightboxBlock.type === 'album'
            ? (imageId) => {
                const nextItems = activeLightboxBlock.items.filter(
                  (it) => it.imageId !== imageId,
                );
                const serialized = serializeAlbumMarkdown(nextItems);
                const nextContent =
                  content.slice(0, activeLightboxBlock.start) +
                  serialized +
                  content.slice(activeLightboxBlock.end);
                onChange(nextContent, { discrete: true });
              }
            : undefined
        }
        onClose={() => setLightboxTarget(null)}
      />
    </motion.div>
  );
}
