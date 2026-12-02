import type { UiSize } from '../types/neuron';

export interface CrestGeometryInput {
  fontSizePx: number;
  lineHeightPx: number;
  edgeHeightPx: number;
  textLeft: number;
  textTop: number;
  lineLeft: number;
  containerWidth: number;
  uiSize: UiSize;
  dyslexicMode: boolean;
  caretIndex: number;
  linePlainLength: number;
}

export interface CrestGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function getUiCrestScale(uiSize: UiSize): number {
  if (uiSize === 'small') return 0.9;
  if (uiSize === 'large') return 1.12;
  return 1.0;
}

function roundToQuarterPx(value: number): number {
  return Math.round(value * 4) / 4;
}

function roundToTenthPx(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Computes optically aligned, size-responsive JewelCrest geometry so the crest:
 * - scales proportionally with both `textSize` / heading scale (`fontSizePx`) and `uiSize`,
 * - aligns vertically centered to the glyph box rather than clipping downward,
 * - stays clear of glyph stems at line starts, mid-word seams, and line ends.
 */
export function computeCrestGeometry(input: CrestGeometryInput): CrestGeometry {
  const fontSize = Math.max(10, input.fontSizePx || 24);
  const lineHeight = Math.max(fontSize, input.lineHeightPx || fontSize * 1.34);
  const edgeHeight = Math.max(fontSize * 0.9, input.edgeHeightPx || lineHeight);
  const uiScale = getUiCrestScale(input.uiSize);

  const width = Math.min(
    4.0,
    Math.max(1.5, roundToTenthPx(fontSize * 0.058 * uiScale)),
  );
  const height = Math.max(
    14,
    Math.round(fontSize * (input.dyslexicMode ? 1.0 : 1.04)),
  );

  // Center crest vertically around the measured glyph/line box without clamping negative offsets to 0.
  const vPad = (edgeHeight - height) / 2;
  const top = Math.round((input.textTop + vPad) * 20) / 20;

  const relX = input.textLeft - input.lineLeft;
  const isAtVisualStart = input.caretIndex <= 0 || relX <= 0.75;
  const isAtLineEnd =
    input.linePlainLength > 0 &&
    input.caretIndex >= input.linePlainLength &&
    !isAtVisualStart;

  const opticalGap = Math.max(1.0, roundToTenthPx(width * 0.35));

  let rawLeft: number;
  if (isAtVisualStart) {
    // Sit cleanly before the first character on the line so it never cuts into the initial stem.
    rawLeft = input.textLeft - width - roundToTenthPx(opticalGap * 0.55);
  } else if (isAtLineEnd) {
    // Sit cleanly ahead of the final glyph's bounding box so typing never eats into the last letter.
    rawLeft = input.textLeft + opticalGap;
  } else {
    // Bias slightly left of the next glyph's origin so the crest threads the sidebearing gap
    // without stepping onto vertical stems like 'l', 'i', 't', or 'H'.
    rawLeft = input.textLeft - width * 0.72;
  }

  const maxLeft =
    input.containerWidth > width ? Math.max(0, input.containerWidth - width) : rawLeft;
  const minLeft = input.lineLeft - width - 3;
  const left = Math.round(Math.min(maxLeft, Math.max(minLeft, rawLeft)) * 20) / 20;

  return { left, top, width, height };
}
