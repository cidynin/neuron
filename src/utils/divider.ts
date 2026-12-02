import type { ColorPalette } from '../types/neuron';

export type DividerStyle = 'solid' | 'dashed' | 'swirly' | 'zigzag';

export interface DividerStyleOption {
  id: DividerStyle;
  label: string;
}

export const DIVIDER_STYLE_OPTIONS: DividerStyleOption[] = [
  { id: 'solid', label: 'solid' },
  { id: 'dashed', label: 'dashed' },
  { id: 'swirly', label: 'swirly' },
  { id: 'zigzag', label: 'zigzag' },
];

export interface DividerConfig {
  baseMarker: string;
  style: DividerStyle;
  color?: string;
}

const DIVIDER_LINE_REGEX =
  /^\s*(---|--|\*\*\*|___)(?:\s+<!--\s*neuron-divider:(solid|dashed|swirly|zigzag)(?::(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}))?\s*-->)?\s*$/;

export function isValidDividerStyle(value: unknown): value is DividerStyle {
  return (
    value === 'solid' ||
    value === 'dashed' ||
    value === 'swirly' ||
    value === 'zigzag'
  );
}

export function normalizeDividerHex(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return (
      '#' +
      cleaned
        .split('')
        .map((c) => c + c)
        .join('')
        .toLowerCase()
    );
  }
  return undefined;
}

function relativeLuminance(hex: string): number | null {
  const norm = normalizeDividerHex(hex);
  if (!norm) return null;
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;
  const toLinear = (v: number) =>
    v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function hexContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  if (lumA === null || lumB === null) return 21;
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface DividerPaletteSwatch {
  hex: string;
  label: string;
}

export function getDividerPaletteColors(palette: ColorPalette): DividerPaletteSwatch[] {
  const seen = new Set<string>();
  const candidates: DividerPaletteSwatch[] = [];

  const pushColor = (hex: string | undefined, label: string) => {
    const norm = normalizeDividerHex(hex);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    candidates.push({ hex: hex!.trim(), label });
  };

  pushColor(palette.accent, 'accent');
  pushColor(palette.text, 'text');
  pushColor(palette.jewel, 'jewel');
  pushColor(palette.star, 'star');
  pushColor(palette.muted, 'muted');
  pushColor(palette.border, 'border');
  pushColor(palette.surface, 'surface');
  palette.swatches.forEach((hex, idx) => {
    pushColor(hex, `swatch ${idx + 1}`);
  });

  const bgNorm = normalizeDividerHex(palette.bg);
  const visible = candidates.filter((item) => {
    const itemNorm = normalizeDividerHex(item.hex);
    if (bgNorm && itemNorm === bgNorm) return false;
    return hexContrastRatio(item.hex, palette.bg) >= 1.5;
  });

  if (visible.length < 2) {
    const bgHex = normalizeDividerHex(palette.bg);
    const textHex = normalizeDividerHex(palette.text);
    if (bgHex && textHex) {
      const mixChannel = (a: number, b: number, t: number) =>
        Math.round(a + (b - a) * t)
          .toString(16)
          .padStart(2, '0');
      const r1 = parseInt(bgHex.slice(1, 3), 16);
      const g1 = parseInt(bgHex.slice(3, 5), 16);
      const b1 = parseInt(bgHex.slice(5, 7), 16);
      const r2 = parseInt(textHex.slice(1, 3), 16);
      const g2 = parseInt(textHex.slice(3, 5), 16);
      const b2 = parseInt(textHex.slice(5, 7), 16);
      const softTint = `#${mixChannel(r1, r2, 0.52)}${mixChannel(g1, g2, 0.52)}${mixChannel(b1, b2, 0.52)}`;
      if (!seen.has(softTint) && hexContrastRatio(softTint, palette.bg) >= 1.5) {
        visible.push({ hex: softTint, label: 'soft tint' });
      }
    }
  }

  return visible.length > 0 ? visible : candidates.slice(0, 3);
}

export function parseDividerLine(raw: string): DividerConfig | null {
  const match = raw.match(DIVIDER_LINE_REGEX);
  if (!match) return null;
  const baseMarker = match[1];
  const style: DividerStyle = isValidDividerStyle(match[2]) ? match[2] : 'solid';
  const color = normalizeDividerHex(match[3]);
  return {
    baseMarker,
    style,
    ...(color ? { color } : {}),
  };
}

export function isDividerLine(raw: string): boolean {
  return DIVIDER_LINE_REGEX.test(raw);
}

export function formatDividerLine(config: DividerConfig): string {
  const baseMarker =
    config.baseMarker === '--' ||
    config.baseMarker === '---' ||
    config.baseMarker === '***' ||
    config.baseMarker === '___'
      ? config.baseMarker
      : '--';
  const style: DividerStyle = isValidDividerStyle(config.style)
    ? config.style
    : 'solid';
  const color = normalizeDividerHex(config.color);

  if (style === 'solid' && !color) {
    return baseMarker;
  }
  return color
    ? `${baseMarker} <!-- neuron-divider:${style}:${color} -->`
    : `${baseMarker} <!-- neuron-divider:${style} -->`;
}

/**
 * Given a sequence of visible line kinds (matching visibleLineIndices) and the
 * active line's position, returns the visible position of the next or previous
 * non-divider line, completely skipping one or more divider lines.
 */
export function findNextNonDividerVisiblePos(
  visibleKinds: ReadonlyArray<string>,
  fromVisiblePos: number,
  direction: 1 | -1,
): number | null {
  let cursor = fromVisiblePos + direction;
  while (cursor >= 0 && cursor < visibleKinds.length) {
    if (visibleKinds[cursor] !== 'divider') {
      return cursor;
    }
    cursor += direction;
  }
  return null;
}

export interface DividerRemovalResult {
  nextLines: string[];
  focusLineIndex: number;
}

export function removeDividerLineFromLines(
  rawLines: ReadonlyArray<string>,
  dividerLineIndex: number,
): DividerRemovalResult | null {
  if (
    dividerLineIndex < 0 ||
    dividerLineIndex >= rawLines.length ||
    !isDividerLine(rawLines[dividerLineIndex] ?? '')
  ) {
    return null;
  }

  if (rawLines.length === 1) {
    return { nextLines: [''], focusLineIndex: 0 };
  }

  const nextLines = [...rawLines];
  nextLines.splice(dividerLineIndex, 1);

  for (let i = dividerLineIndex; i < nextLines.length; i++) {
    if (!isDividerLine(nextLines[i])) {
      return { nextLines, focusLineIndex: i };
    }
  }
  for (let i = Math.min(dividerLineIndex - 1, nextLines.length - 1); i >= 0; i--) {
    if (!isDividerLine(nextLines[i])) {
      return { nextLines, focusLineIndex: i };
    }
  }

  return { nextLines: [''], focusLineIndex: 0 };
}

