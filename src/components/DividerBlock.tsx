import { useId } from 'react';
import { motion } from 'motion/react';
import { Check, RotateCcw, Trash2 } from 'lucide-react';
import type { ColorPalette } from '../types/neuron';
import {
  DIVIDER_STYLE_OPTIONS,
  getDividerPaletteColors,
  type DividerStyle,
} from '../utils/divider';
import { isLightHexColor } from '../utils/selectionFormatting';

interface DividerPreviewSvgProps {
  styleType: DividerStyle;
  color: string;
  compact?: boolean;
}

export function DividerPatternSvg({
  styleType,
  color,
  compact = false,
}: DividerPreviewSvgProps) {
  const uid = useId().replace(/:/g, '');
  const height = compact ? 14 : 18;
  const midY = height / 2;
  const strokeWidth = compact ? 1.8 : 2.15;

  if (styleType === 'solid') {
    return (
      <svg
        width="100%"
        height={height}
        aria-hidden="true"
        className="block w-full overflow-visible"
      >
        <line
          x1="0"
          y1={midY}
          x2="100%"
          y2={midY}
          stroke={color}
          strokeWidth={compact ? 1.75 : 1.9}
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (styleType === 'dashed') {
    const tileW = compact ? 12 : 20;
    const dashLen = compact ? 6.5 : 10;
    const patternId = `neuron-div-dash-${uid}`;
    return (
      <svg
        width="100%"
        height={height}
        aria-hidden="true"
        className="block w-full overflow-hidden"
      >
        <defs>
          <pattern
            id={patternId}
            width={tileW}
            height={height}
            patternUnits="userSpaceOnUse"
          >
            <line
              x1="1.5"
              y1={midY}
              x2={1.5 + dashLen}
              y2={midY}
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
            />
          </pattern>
        </defs>
        <rect x="0" y="0" width="100%" height={height} fill={`url(#${patternId})`} />
      </svg>
    );
  }

  if (styleType === 'swirly') {
    const tileW = compact ? 20 : 38;
    const half = tileW / 2;
    const amp = compact ? 3.8 : 5.6;
    const ctrl = half * 0.364;
    const yTop = midY - amp;
    const yBot = midY + amp;
    const patternId = `neuron-div-swirl-${uid}`;

    // Extend one half-cycle past both tile borders so stroke joins never clip at seams
    const d = [
      `M ${-half} ${midY}`,
      `C ${-half + ctrl} ${yBot}, ${-ctrl} ${yBot}, 0 ${midY}`,
      `C ${ctrl} ${yTop}, ${half - ctrl} ${yTop}, ${half} ${midY}`,
      `C ${half + ctrl} ${yBot}, ${tileW - ctrl} ${yBot}, ${tileW} ${midY}`,
      `C ${tileW + ctrl} ${yTop}, ${tileW + half - ctrl} ${yTop}, ${tileW + half} ${midY}`,
    ].join(' ');

    return (
      <svg
        width="100%"
        height={height}
        aria-hidden="true"
        className="block w-full overflow-hidden"
      >
        <defs>
          <pattern
            id={patternId}
            width={tileW}
            height={height}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </pattern>
        </defs>
        <rect x="0" y="0" width="100%" height={height} fill={`url(#${patternId})`} />
      </svg>
    );
  }

  // zigzag
  const tileW = compact ? 14 : 22;
  const half = tileW / 2;
  const amp = compact ? 3.4 : 4.4;
  const yTop = midY - amp;
  const yBot = midY + amp;
  const patternId = `neuron-div-zig-${uid}`;
  const d = [
    `M ${-half} ${yTop}`,
    `L 0 ${yBot}`,
    `L ${half} ${yTop}`,
    `L ${tileW} ${yBot}`,
    `L ${tileW + half} ${yTop}`,
  ].join(' ');

  return (
    <svg
      width="100%"
      height={height}
      aria-hidden="true"
      className="block w-full overflow-hidden"
    >
      <defs>
        <pattern
          id={patternId}
          width={tileW}
          height={height}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={d}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </pattern>
      </defs>
      <rect x="0" y="0" width="100%" height={height} fill={`url(#${patternId})`} />
    </svg>
  );
}

interface DividerVisualProps {
  lineIndex: number;
  styleType: DividerStyle;
  color?: string;
  isSelected: boolean;
  readOnly?: boolean;
  onClick: (rect: DOMRect) => void;
}

export function DividerVisual({
  lineIndex,
  styleType,
  color,
  isSelected,
  readOnly = false,
  onClick,
}: DividerVisualProps) {
  const resolvedColor = color ?? 'var(--neuron-muted)';

  if (readOnly) {
    return (
      <div
        data-testid={`editor-divider-${lineIndex}`}
        data-divider-style={styleType}
        data-divider-color={color ?? 'default'}
        className={`relative flex h-7 w-full items-center px-0.5 ${
          color ? 'opacity-90' : 'opacity-65'
        }`}
      >
        <span className="pointer-events-none block w-full">
          <DividerPatternSvg styleType={styleType} color={resolvedColor} />
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      data-divider-trigger={lineIndex}
      data-testid={`editor-divider-${lineIndex}`}
      data-divider-style={styleType}
      data-divider-color={color ?? 'default'}
      aria-label={`Customize divider (${styleType})`}
      aria-expanded={isSelected}
      title="Click to change divider design or palette color"
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e.currentTarget.getBoundingClientRect());
      }}
      className={`group/divider relative flex h-7 w-full cursor-pointer items-center rounded-md px-0.5 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] ${
        isSelected
          ? 'opacity-100'
          : color
            ? 'opacity-90 hover:opacity-100'
            : 'opacity-65 hover:opacity-100'
      }`}
    >
      <span
        className={`pointer-events-none block w-full transition-transform duration-150 ${
          isSelected ? 'scale-y-[1.08]' : 'group-hover/divider:scale-y-[1.06]'
        }`}
      >
        <DividerPatternSvg styleType={styleType} color={resolvedColor} />
      </span>
    </button>
  );
}

export interface DividerPopoverState {
  lineIndex: number;
  left: number;
  top?: number;
  bottom?: number;
  placement: 'above' | 'below';
}

interface DividerStylePopoverProps {
  popoverRef?: React.RefObject<HTMLDivElement | null>;
  popover: DividerPopoverState;
  currentStyle: DividerStyle;
  currentColor?: string;
  palette: ColorPalette;
  onSelectStyle: (style: DividerStyle) => void;
  onSelectColor: (hex: string | undefined) => void;
  onRemove: () => void;
}

export function DividerStylePopover({
  popoverRef,
  popover,
  currentStyle,
  currentColor,
  palette,
  onSelectStyle,
  onSelectColor,
  onRemove,
}: DividerStylePopoverProps) {
  const themeColors = getDividerPaletteColors(palette);
  const activeColorLower = currentColor?.toLowerCase();

  const preventFocusLoss = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <motion.div
      ref={popoverRef}
      data-testid="divider-style-popover"
      role="dialog"
      aria-label="Divider design and color"
      initial={{ opacity: 0, y: popover.placement === 'below' ? -6 : 6, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: popover.placement === 'below' ? -4 : 4, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.55 }}
      onMouseDown={preventFocusLoss}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-40 flex max-w-[calc(100vw-24px)] flex-col gap-2.5 rounded-xl border p-2.5 shadow-2xl backdrop-blur-md"
      style={{
        left: popover.left,
        ...(popover.placement === 'above'
          ? { bottom: popover.bottom }
          : { top: popover.top }),
        backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 94%, #111114 6%)',
        borderColor: 'var(--neuron-border)',
        color: 'var(--neuron-text)',
      }}
    >
      {/* Design options row */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Divider design">
        {DIVIDER_STYLE_OPTIONS.map((opt) => {
          const active = currentStyle === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-label={`Divider style ${opt.label}`}
              aria-pressed={active}
              data-testid={`divider-style-${opt.id}`}
              onMouseDown={preventFocusLoss}
              onClick={() => onSelectStyle(opt.id)}
              className="flex min-w-[4.5rem] cursor-pointer flex-col items-center gap-1 rounded-lg border px-2.5 py-1.5 transition-all duration-150 hover:bg-white/6 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
              style={{
                borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                backgroundColor: active
                  ? 'color-mix(in srgb, var(--neuron-accent) 14%, transparent)'
                  : 'transparent',
                color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
              }}
            >
              <span className="w-11">
                <DividerPatternSvg
                  styleType={opt.id}
                  color={currentColor ?? (active ? 'var(--neuron-accent)' : 'var(--neuron-text)')}
                  compact
                />
              </span>
              <span className="text-[11px] font-medium tracking-wide lowercase">
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Palette color swatches row */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t pt-2"
        style={{ borderColor: 'var(--neuron-border)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="mr-0.5 text-[11px] tracking-wide"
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
                aria-label={`Divider color ${swatch.label} (${swatch.hex})`}
                aria-pressed={isColorActive}
                data-active={isColorActive ? 'true' : undefined}
                data-testid={`divider-color-${swatch.hex.replace('#', '')}`}
                title={`${palette.name}: ${swatch.label}`}
                onMouseDown={preventFocusLoss}
                onClick={() => onSelectColor(swatch.hex)}
                className="relative inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border transition-all duration-150 hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
                style={{
                  backgroundColor: swatch.hex,
                  borderColor: lightSwatch
                    ? 'rgba(0,0,0,0.22)'
                    : 'rgba(255,255,255,0.24)',
                  boxShadow: isColorActive
                    ? '0 0 0 2px color-mix(in srgb, var(--neuron-surface) 94%, #111114 6%), 0 0 0 3.5px var(--neuron-text)'
                    : undefined,
                }}
              >
                {isColorActive && (
                  <Check
                    aria-hidden="true"
                    className="pointer-events-none h-3 w-3"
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

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Reset divider color to palette default"
            title="Reset to default color"
            data-testid="divider-color-reset"
            onMouseDown={preventFocusLoss}
            onClick={() => onSelectColor(undefined)}
            className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
            style={{
              color: !currentColor ? 'var(--neuron-text)' : 'var(--neuron-muted)',
            }}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>default</span>
          </button>

          <button
            type="button"
            aria-label="Remove divider"
            title="Remove divider"
            data-testid="divider-remove-btn"
            onMouseDown={preventFocusLoss}
            onClick={() => onRemove()}
            className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] transition-colors hover:bg-white/10 hover:text-[var(--neuron-accent)] focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
            style={{
              color: 'var(--neuron-muted)',
            }}
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            <span>remove</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}
