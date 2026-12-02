import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  CheckSquare,
  ChevronDown,
  Hash,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  RemoveFormatting,
  Sigma,
  Strikethrough,
  Type,
  Underline,
} from 'lucide-react';
import type { ColorPalette, FontOption, TextAlignMode } from '../types/neuron';
import { getPaletteThemeColors } from '../utils/obsidianMarkdown';
import {
  isLightHexColor,
  type SelectionFormattingState,
} from '../utils/selectionFormatting';

export interface SelectionToolbarPosition {
  left: number;
  top: number;
  arrowOffset: number;
  placement?: 'above' | 'below';
}

interface SelectionToolbarProps {
  position: SelectionToolbarPosition;
  palette: ColorPalette;
  formatting?: SelectionFormattingState;
  onHeading?: (level: 1 | 2 | 3) => void;
  onBold: () => void;
  onItalic: () => void;
  onUnderline: () => void;
  onStrike?: () => void;
  onHighlight: () => void;
  onWikilink: () => void;
  onClearFormat?: () => void;
  onTag?: () => void;
  onLatex?: () => void;
  onQuote?: () => void;
  onBullet?: () => void;
  onOrdered?: () => void;
  onTask?: () => void;
  availableFonts?: FontOption[];
  onApplyFont?: (fontId: string | null) => void;
  onAlign?: (align: TextAlignMode) => void;
  onApplyColor: (hex: string | null) => void;
}

const ALIGN_OPTIONS: Array<{
  id: TextAlignMode;
  label: string;
  Icon: typeof AlignLeft;
}> = [
  { id: 'left', label: 'Align left', Icon: AlignLeft },
  { id: 'center', label: 'Align center', Icon: AlignCenter },
  { id: 'right', label: 'Align right', Icon: AlignRight },
  { id: 'justify', label: 'Justify text', Icon: AlignJustify },
];

export function SelectionToolbar({
  position,
  palette,
  formatting,
  onHeading,
  onBold,
  onItalic,
  onUnderline,
  onStrike,
  onHighlight,
  onWikilink,
  onClearFormat,
  onTag,
  onLatex,
  onQuote,
  onBullet,
  onOrdered,
  onTask,
  availableFonts,
  onApplyFont,
  onAlign,
  onApplyColor,
}: SelectionToolbarProps) {
  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const themeColors = getPaletteThemeColors(palette);

  useEffect(() => {
    if (!fontMenuOpen) return;
    const close = () => setFontMenuOpen(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [fontMenuOpen]);

  const preventFocusLoss = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const iconBtnClass =
    'inline-flex h-7 min-w-[1.75rem] cursor-pointer items-center justify-center rounded px-1.5 text-[12px] font-medium transition-colors duration-150 hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0';

  const getActiveStyle = (isActive: boolean): React.CSSProperties => ({
    color: isActive ? 'var(--neuron-accent)' : 'var(--neuron-text)',
    backgroundColor: isActive
      ? 'color-mix(in srgb, var(--neuron-accent) 16%, transparent)'
      : undefined,
  });

  const isBold = Boolean(formatting?.bold);
  const isItalic = Boolean(formatting?.italic);
  const isUnderline = Boolean(formatting?.underline);
  const isStrike = Boolean(formatting?.strike);
  const isHighlight = Boolean(formatting?.highlight);
  const isWikilink = Boolean(formatting?.wikilink);
  const isTag = Boolean(formatting?.tag);
  const isQuote = Boolean(formatting?.quote);
  const activeColorLower = formatting?.activeColor?.toLowerCase();
  const activeFontId = formatting?.activeFont;
  const activeFontOpt =
    activeFontId && availableFonts
      ? availableFonts.find(
          (f) => f.id.toLowerCase() === activeFontId.toLowerCase(),
        )
      : undefined;
  const activeAlign = formatting?.textAlign;
  const hasBlockSection = Boolean(onQuote || onBullet || onOrdered || onTask);

  return (
    <motion.div
      data-testid="selection-toolbar"
      role="toolbar"
      aria-label="Text formatting toolbar"
      initial={{ opacity: 0, y: 8, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 5, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 460, damping: 30, mass: 0.52 }}
      onMouseDown={preventFocusLoss}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-40 flex max-w-[calc(100vw-24px)] flex-col gap-1.5 rounded-lg border px-2 py-1.5 shadow-2xl backdrop-blur-md"
      style={{
        left: position.left,
        top: position.top,
        backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 92%, #111114 8%)',
        borderColor: 'var(--neuron-border)',
        color: 'var(--neuron-text)',
      }}
    >
      {/* Row 1: Headings, inline formatting, lists & alignment */}
      <div className="flex flex-wrap items-center gap-0.5">
        {onHeading && (
          <>
            {([1, 2, 3] as const).map((lvl) => {
              const isActive = formatting?.headingLevel === lvl;
              return (
                <button
                  key={`h-${lvl}`}
                  type="button"
                  aria-label={`Heading ${lvl}`}
                  aria-pressed={isActive}
                  title={`Heading ${lvl} (Ctrl/⌘+Alt+${lvl})`}
                  data-testid={`toolbar-h${lvl}`}
                  onMouseDown={preventFocusLoss}
                  onClick={() => onHeading(lvl)}
                  className={iconBtnClass}
                  style={getActiveStyle(isActive)}
                >
                  H{lvl}
                </button>
              );
            })}

            <span
              aria-hidden="true"
              className="mx-1 h-4 w-px"
              style={{ backgroundColor: 'var(--neuron-border)' }}
            />
          </>
        )}

        <button
          type="button"
          aria-label="Bold"
          aria-pressed={isBold}
          title="Bold (Ctrl/⌘+B)"
          data-testid="toolbar-bold"
          onMouseDown={preventFocusLoss}
          onClick={onBold}
          className={iconBtnClass}
          style={getActiveStyle(isBold)}
        >
          <Bold className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Italic"
          aria-pressed={isItalic}
          title="Italic (Ctrl/⌘+I)"
          data-testid="toolbar-italic"
          onMouseDown={preventFocusLoss}
          onClick={onItalic}
          className={iconBtnClass}
          style={getActiveStyle(isItalic)}
        >
          <Italic className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Underline"
          aria-pressed={isUnderline}
          title="Underline (Ctrl/⌘+U)"
          data-testid="toolbar-underline"
          onMouseDown={preventFocusLoss}
          onClick={onUnderline}
          className={iconBtnClass}
          style={getActiveStyle(isUnderline)}
        >
          <Underline className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {onStrike && (
          <button
            type="button"
            aria-label="Strikethrough"
            aria-pressed={isStrike}
            title="Strikethrough (Ctrl/⌘+Shift+X)"
            data-testid="toolbar-strike"
            onMouseDown={preventFocusLoss}
            onClick={onStrike}
            className={iconBtnClass}
            style={getActiveStyle(isStrike)}
          >
            <Strikethrough className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          aria-label="Highlight"
          aria-pressed={isHighlight}
          title="Highlight (Ctrl/⌘+Shift+H)"
          data-testid="toolbar-highlight"
          onMouseDown={preventFocusLoss}
          onClick={onHighlight}
          className={iconBtnClass}
          style={getActiveStyle(isHighlight)}
        >
          <Highlighter className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Wikilink"
          aria-pressed={isWikilink}
          title="Wikilink (Ctrl/⌘+Shift+K)"
          data-testid="toolbar-link"
          onMouseDown={preventFocusLoss}
          onClick={onWikilink}
          className={iconBtnClass}
          style={getActiveStyle(isWikilink)}
        >
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {onTag && (
          <button
            type="button"
            aria-label="Tag"
            aria-pressed={isTag}
            title={isTag ? 'Remove tag formatting' : 'Convert selection to tag'}
            data-testid="toolbar-tag"
            onMouseDown={preventFocusLoss}
            onClick={onTag}
            className={iconBtnClass}
            style={getActiveStyle(isTag)}
          >
            <Hash className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        {onLatex && (
          <button
            type="button"
            aria-label="LaTeX math"
            title="Format as LaTeX math"
            data-testid="toolbar-latex"
            onMouseDown={preventFocusLoss}
            onClick={onLatex}
            className={iconBtnClass}
          >
            <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        {onClearFormat && (
          <button
            type="button"
            aria-label="Clear inline formatting"
            title="Clear formatting (Ctrl/⌘+\)"
            data-testid="toolbar-clear-format"
            onMouseDown={preventFocusLoss}
            onClick={onClearFormat}
            className={iconBtnClass}
          >
            <RemoveFormatting className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        {hasBlockSection && (
          <>
            <span
              aria-hidden="true"
              className="mx-1 h-4 w-px"
              style={{ backgroundColor: 'var(--neuron-border)' }}
            />

            {onQuote && (
              <button
                type="button"
                aria-label="Quote"
                aria-pressed={isQuote}
                title="Quote (Ctrl/⌘+Shift+.)"
                data-testid="toolbar-quote"
                onMouseDown={preventFocusLoss}
                onClick={onQuote}
                className={iconBtnClass}
                style={getActiveStyle(isQuote)}
              >
                <Quote className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            {onBullet && (
              <button
                type="button"
                aria-label="Bullet list"
                title="Bullet list (Ctrl/⌘+Shift+8)"
                data-testid="toolbar-bullet"
                onMouseDown={preventFocusLoss}
                onClick={onBullet}
                className={iconBtnClass}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            {onOrdered && (
              <button
                type="button"
                aria-label="Ordered list"
                title="Ordered list (Ctrl/⌘+Shift+7)"
                data-testid="toolbar-ordered"
                onMouseDown={preventFocusLoss}
                onClick={onOrdered}
                className={iconBtnClass}
              >
                <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            {onTask && (
              <button
                type="button"
                aria-label="Task list"
                title="Task list (Ctrl/⌘+Shift+9)"
                data-testid="toolbar-task"
                onMouseDown={preventFocusLoss}
                onClick={onTask}
                className={iconBtnClass}
              >
                <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </>
        )}

        {onAlign && (
          <>
            <span
              aria-hidden="true"
              className="mx-1 h-4 w-px"
              style={{ backgroundColor: 'var(--neuron-border)' }}
            />
            {ALIGN_OPTIONS.map(({ id, label, Icon }) => {
              const isAlignActive = activeAlign === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  aria-pressed={isAlignActive}
                  title={label}
                  data-testid={`toolbar-align-${id}`}
                  onMouseDown={preventFocusLoss}
                  onClick={() => onAlign(id)}
                  className={iconBtnClass}
                  style={getActiveStyle(isAlignActive)}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              );
            })}
          </>
        )}
      </div>

      {/* Row 2: Inline font selector + Theme Palette Swatches */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 border-t pt-2"
        style={{ borderColor: 'var(--neuron-border)' }}
        aria-label="Theme text fonts and colors"
      >
        <div className="flex flex-wrap items-center gap-2">
          {onApplyFont && availableFonts && availableFonts.length > 0 && (
            <div
              className="relative"
              onMouseDown={preventFocusLoss}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Change font for selection"
                aria-expanded={fontMenuOpen}
                data-testid="toolbar-font-trigger"
                onMouseDown={preventFocusLoss}
                onClick={() => setFontMenuOpen((prev) => !prev)}
                className="inline-flex h-6 max-w-[8.5rem] cursor-pointer items-center gap-1 rounded border px-1.5 text-[11px] transition-colors hover:border-[var(--neuron-accent)] focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                style={{
                  borderColor: activeFontOpt
                    ? 'var(--neuron-accent)'
                    : 'var(--neuron-border)',
                  backgroundColor: activeFontOpt
                    ? 'color-mix(in srgb, var(--neuron-accent) 14%, transparent)'
                    : 'var(--neuron-bg)',
                  color: activeFontOpt ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                  fontFamily: activeFontOpt?.cssFamily,
                }}
              >
                <Type className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {activeFontOpt ? activeFontOpt.label : 'font'}
                </span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
              </button>

              {fontMenuOpen && (
                <div
                  data-testid="toolbar-font-menu"
                  role="listbox"
                  aria-label="Select font for highlighted text"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`absolute left-0 z-50 flex max-h-56 w-52 flex-col gap-0.5 overflow-y-auto rounded-lg border p-1.5 shadow-2xl backdrop-blur-md ${
                    position.placement === 'below'
                      ? 'top-full mt-1.5'
                      : 'bottom-full mb-1.5'
                  }`}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 96%, #111114 4%)',
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-text)',
                  }}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={!activeFontId}
                    data-testid="toolbar-font-option-default"
                    onMouseDown={preventFocusLoss}
                    onClick={() => {
                      onApplyFont(null);
                      setFontMenuOpen(false);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between rounded px-2 py-1 text-left text-xs transition-colors hover:bg-white/10"
                    style={{
                      color: !activeFontId ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                    }}
                  >
                    <span>note default</span>
                    {!activeFontId && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                  </button>

                  {availableFonts.map((f) => {
                    const isSelected = activeFontId?.toLowerCase() === f.id.toLowerCase();
                    return (
                      <button
                        key={f.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-testid={`toolbar-font-option-${f.id}`}
                        onMouseDown={preventFocusLoss}
                        onClick={() => {
                          onApplyFont(f.id);
                          setFontMenuOpen(false);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-white/10"
                        style={{
                          fontFamily: f.cssFamily,
                          color: isSelected ? 'var(--neuron-accent)' : 'var(--neuron-text)',
                          backgroundColor: isSelected
                            ? 'color-mix(in srgb, var(--neuron-accent) 14%, transparent)'
                            : undefined,
                        }}
                      >
                        <span className="truncate">{f.familyLabel}</span>
                        {isSelected && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="mr-0.5 text-[10px] tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              color
            </span>
            {themeColors.map((swatch) => {
              const isColorActive =
                Boolean(activeColorLower) &&
                swatch.hex.toLowerCase() === activeColorLower;
              const lightSwatch = isLightHexColor(swatch.hex);
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  aria-label={`Color text ${swatch.label} (${swatch.hex})`}
                  aria-pressed={isColorActive}
                  data-active={isColorActive ? 'true' : undefined}
                  data-testid={`toolbar-color-${swatch.hex.replace('#', '')}`}
                  title={`${palette.name}: ${swatch.label}`}
                  onMouseDown={preventFocusLoss}
                  onClick={() => onApplyColor(swatch.hex)}
                  className="relative inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border transition-all duration-150 hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
                  style={{
                    backgroundColor: swatch.hex,
                    borderColor: lightSwatch
                      ? 'rgba(0,0,0,0.22)'
                      : 'rgba(255,255,255,0.24)',
                    boxShadow: isColorActive
                      ? '0 0 0 2px color-mix(in srgb, var(--neuron-surface) 92%, #111114 8%), 0 0 0 3.5px var(--neuron-text)'
                      : undefined,
                  }}
                >
                  {isColorActive && (
                    <Check
                      aria-hidden="true"
                      data-testid={`toolbar-color-active-check-${swatch.hex.replace('#', '')}`}
                      className="pointer-events-none h-2.5 w-2.5"
                      strokeWidth={3}
                      style={{
                        color: lightSwatch ? '#141418' : '#ffffff',
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          aria-label="Reset text color"
          title="Reset color"
          data-testid="toolbar-color-reset"
          onMouseDown={preventFocusLoss}
          onClick={() => onApplyColor(null)}
          className="inline-flex h-5 cursor-pointer items-center gap-1 rounded px-1.5 text-[10px] transition-colors hover:bg-white/10"
          style={{ color: 'var(--neuron-muted)' }}
        >
          <RemoveFormatting className="h-3 w-3" aria-hidden="true" />
          <span>clear</span>
        </button>
      </div>

      {/* Pointer triangle */}
      {position.placement === 'below' ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-[5px] h-2.5 w-2.5 rotate-45 border-l border-t"
          style={{
            left: position.arrowOffset,
            backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 92%, #111114 8%)',
            borderColor: 'var(--neuron-border)',
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[5px] h-2.5 w-2.5 rotate-45 border-r border-b"
          style={{
            left: position.arrowOffset,
            backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 92%, #111114 8%)',
            borderColor: 'var(--neuron-border)',
          }}
        />
      )}
    </motion.div>
  );
}

