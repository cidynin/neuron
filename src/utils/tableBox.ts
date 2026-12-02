import {
  parsePixelCanvasLines,
  type PixelCanvasData,
} from './pixelCanvas';

export const DEFAULT_BOX_COL_WIDTH = 176;
export const MIN_BOX_COL_WIDTH = 96;
export const MAX_BOX_COL_WIDTH = 640;
export const BOX_META_LINE_REGEX = /^<!--\s*neuron-box:\s*(\{.*\})\s*-->$/;

export interface BoxSerializeOptions {
  colWidths?: number[];
  blurredCols?: number[];
}

export type DocumentBlock =
  | {
      type: 'line';
      id: string;
      lineIndex: number;
      raw: string;
      start: number;
      end: number;
    }
  | {
      type: 'image';
      id: string;
      lineIndex: number;
      imageId: string;
      alt: string;
      raw: string;
      start: number;
      end: number;
    }
  | {
      type: 'album';
      id: string;
      startLineIndex: number;
      endLineIndex: number;
      start: number;
      end: number;
      items: { imageId: string; alt: string }[];
    }
  | {
      type: 'box';
      id: string;
      startLineIndex: number;
      endLineIndex: number;
      start: number;
      end: number;
      rows: string[][];
      colWidths?: number[];
      blurredCols?: number[];
    }
  | {
      type: 'pixel';
      id: string;
      startLineIndex: number;
      endLineIndex: number;
      start: number;
      end: number;
      pixelData: PixelCanvasData;
    };

const IMAGE_LINE_REGEX = /^!\[([^\]\n]*)\]\(neuron-img:\/\/([a-zA-Z0-9_-]+)\)$/;

export function clampBoxColWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_BOX_COL_WIDTH;
  return Math.round(Math.min(MAX_BOX_COL_WIDTH, Math.max(MIN_BOX_COL_WIDTH, width)));
}

export function normalizeBoxColWidths(
  widths: number[] | undefined,
  colCount: number,
): number[] {
  const safeCount = Math.max(1, colCount);
  return Array.from({ length: safeCount }, (_, idx) => {
    const raw = widths?.[idx];
    return typeof raw === 'number' ? clampBoxColWidth(raw) : DEFAULT_BOX_COL_WIDTH;
  });
}

export function normalizeBlurredCols(
  blurredCols: number[] | undefined,
  colCount: number,
): number[] {
  if (!Array.isArray(blurredCols) || blurredCols.length === 0) return [];
  const seen = new Set<number>();
  for (const idx of blurredCols) {
    if (Number.isInteger(idx) && idx >= 0 && idx < colCount) {
      seen.add(idx);
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

function splitPipeRow(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|') || trimmed.length < 2) {
    return null;
  }
  const inner = trimmed.slice(1, -1);
  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '\\' && inner[i + 1] === '|') {
      current += '|';
      i += 1;
      continue;
    }
    if (ch === '|') {
      cells.push(decodeCell(current));
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(decodeCell(current));
  return cells;
}

function isSeparatorPipeRow(line: string): boolean {
  const cells = splitPipeRow(line);
  if (!cells || cells.length === 0) return false;
  return cells.every((c) => /^:?-{3,}:?$/.test(c.trim()));
}

function encodeCell(val: string): string {
  return val.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

function decodeCell(raw: string): string {
  // Strip at most one padding space on each side added by serializeBoxRows (` ${encoded} `),
  // preserving all user-typed spaces (leading, trailing, multiple, and space-only).
  let s = raw;
  if (s.startsWith(' ')) s = s.slice(1);
  if (s.endsWith(' ')) s = s.slice(0, -1);
  return s.replace(/<br\s*\/?>/gi, '\n');
}

export function createDefaultBoxRows(rows = 2, cols = 2): string[][] {
  const safeRows = Math.max(1, rows);
  const safeCols = Math.max(1, cols);
  return Array.from({ length: safeRows }, () =>
    Array.from({ length: safeCols }, () => ''),
  );
}

export function serializeBoxRows(
  rows: string[][],
  options?: BoxSerializeOptions,
): string {
  const safeRows = rows;
  const colCount = Math.max(
    1,
    ...safeRows.map((r) => r.length),
  );
  const normalizeRow = (row: string[]) =>
    Array.from({ length: colCount }, (_, cIdx) => {
      const encoded = encodeCell(row[cIdx] ?? '');
      return ` ${encoded} `;
    });

  const first = normalizeRow(safeRows[0] ?? []);
  const lines: string[] = [`|${first.join('|')}|`];
  const sep = Array.from({ length: colCount }, () => ' --- ');
  lines.push(`|${sep.join('|')}|`);

  for (let r = 1; r < safeRows.length; r++) {
    const cells = normalizeRow(safeRows[r]);
    lines.push(`|${cells.join('|')}|`);
  }

  const normalizedWidths = normalizeBoxColWidths(options?.colWidths, colCount);
  const hasCustomWidths = normalizedWidths.some((w) => w !== DEFAULT_BOX_COL_WIDTH);
  const normalizedBlurred = normalizeBlurredCols(options?.blurredCols, colCount);

  if (hasCustomWidths || normalizedBlurred.length > 0) {
    const payload: { w?: number[]; b?: number[] } = {};
    if (hasCustomWidths) payload.w = normalizedWidths;
    if (normalizedBlurred.length > 0) payload.b = normalizedBlurred;
    lines.push(`<!-- neuron-box: ${JSON.stringify(payload)} -->`);
  }

  return lines.join('\n');
}

export function parseDocumentBlocks(content: string): DocumentBlock[] {
  const lines = content.split('\n');
  const blocks: DocumentBlock[] = [];
  let offset = 0;

  // Precompute character start/end of every raw line
  const lineRanges: { raw: string; start: number; end: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const start = offset;
    const end = start + raw.length;
    lineRanges.push({ raw, start, end });
    offset = end + 1;
  }

  let i = 0;
  while (i < lineRanges.length) {
    const cur = lineRanges[i];

    // Check GFM Table / Box: row0 + separator + optional rows + optional neuron-box meta line
    if (
      i + 1 < lineRanges.length &&
      splitPipeRow(cur.raw) !== null &&
      isSeparatorPipeRow(lineRanges[i + 1].raw)
    ) {
      const headerRow = splitPipeRow(cur.raw)!;
      const rows: string[][] = [headerRow];
      let j = i + 2;
      while (
        j < lineRanges.length &&
        splitPipeRow(lineRanges[j].raw) !== null &&
        !isSeparatorPipeRow(lineRanges[j].raw)
      ) {
        rows.push(splitPipeRow(lineRanges[j].raw)!);
        j += 1;
      }

      const colCount = Math.max(1, ...rows.map((r) => r.length));
      const normalized = rows.map((r) =>
        Array.from({ length: colCount }, (_, c) => r[c] ?? ''),
      );

      let colWidths: number[] | undefined;
      let blurredCols: number[] | undefined;
      if (j < lineRanges.length) {
        const metaMatch = lineRanges[j].raw.trim().match(BOX_META_LINE_REGEX);
        if (metaMatch) {
          try {
            const parsedMeta = JSON.parse(metaMatch[1]) as {
              w?: unknown;
              b?: unknown;
            };
            if (Array.isArray(parsedMeta.w)) {
              const widths = normalizeBoxColWidths(
                parsedMeta.w.map((v) =>
                  typeof v === 'number' ? v : DEFAULT_BOX_COL_WIDTH,
                ),
                colCount,
              );
              if (widths.some((w) => w !== DEFAULT_BOX_COL_WIDTH)) {
                colWidths = widths;
              }
            }
            if (Array.isArray(parsedMeta.b)) {
              const blurred = normalizeBlurredCols(
                parsedMeta.b.filter((v): v is number => typeof v === 'number'),
                colCount,
              );
              if (blurred.length > 0) {
                blurredCols = blurred;
              }
            }
          } catch {
            // Ignore malformed metadata JSON while still consuming the metadata line cleanly
          }
          j += 1;
        }
      }

      blocks.push({
        type: 'box',
        id: `box-${i}`,
        startLineIndex: i,
        endLineIndex: j - 1,
        start: cur.start,
        end: lineRanges[j - 1].end,
        rows: normalized,
        ...(colWidths ? { colWidths } : {}),
        ...(blurredCols ? { blurredCols } : {}),
      });
      i = j;
      continue;
    }

    // Check Pixel Canvas Block: :::pixel 32 ... :::
    const pixelParsed = parsePixelCanvasLines(lines, i);
    if (pixelParsed) {
      blocks.push({
        type: 'pixel',
        id: `pixel-${i}`,
        startLineIndex: i,
        endLineIndex: pixelParsed.endLineIndex,
        start: cur.start,
        end: lineRanges[pixelParsed.endLineIndex].end,
        pixelData: pixelParsed.data,
      });
      i = pixelParsed.endLineIndex + 1;
      continue;
    }

    // Check Album Block: :::album ... :::
    if (cur.raw.trim() === ':::album') {
      const items: { imageId: string; alt: string }[] = [];
      let j = i + 1;
      let closed = false;
      while (j < lineRanges.length) {
        const trimmed = lineRanges[j].raw.trim();
        if (trimmed === ':::') {
          closed = true;
          break;
        }
        const m = trimmed.match(IMAGE_LINE_REGEX);
        if (m) {
          items.push({ alt: m[1] || 'image', imageId: m[2] });
        } else if (trimmed !== '') {
          break;
        }
        j += 1;
      }
      if (closed && items.length > 0) {
        blocks.push({
          type: 'album',
          id: `album-${i}`,
          startLineIndex: i,
          endLineIndex: j,
          start: cur.start,
          end: lineRanges[j].end,
          items,
        });
        i = j + 1;
        continue;
      }
    }

    // Check Inline Image line
    const imgMatch = cur.raw.trim().match(IMAGE_LINE_REGEX);
    if (imgMatch) {
      blocks.push({
        type: 'image',
        id: `imgblock-${i}-${imgMatch[2]}`,
        lineIndex: i,
        alt: imgMatch[1] || 'image',
        imageId: imgMatch[2],
        raw: cur.raw,
        start: cur.start,
        end: cur.end,
      });
      i += 1;
      continue;
    }

    blocks.push({
      type: 'line',
      id: `line-${i}`,
      lineIndex: i,
      raw: cur.raw,
      start: cur.start,
      end: cur.end,
    });
    i += 1;
  }

  return blocks;
}

export function addBoxRow(rows: string[][]): string[][] {
  const cols = Math.max(1, rows[0]?.length ?? 2);
  return [...rows, Array.from({ length: cols }, () => '')];
}

export function addBoxColumn(rows: string[][]): string[][] {
  if (rows.length === 0) return createDefaultBoxRows(2, 2);
  return rows.map((row) => [...row, '']);
}

export function moveBoxRow(
  rows: string[][],
  fromIndex: number,
  toIndex: number,
): string[][] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= rows.length ||
    toIndex >= rows.length
  ) {
    return rows;
  }
  const next = rows.map((r) => [...r]);
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function moveBoxColumn(
  rows: string[][],
  fromCol: number,
  toCol: number,
): string[][] {
  if (rows.length === 0 || fromCol === toCol) return rows;
  const colCount = rows[0].length;
  if (fromCol < 0 || toCol < 0 || fromCol >= colCount || toCol >= colCount) {
    return rows;
  }
  return rows.map((row) => {
    const next = [...row];
    const [moved] = next.splice(fromCol, 1);
    next.splice(toCol, 0, moved);
    return next;
  });
}

export function removeBoxRow(rows: string[][], rowIndex: number): string[][] {
  if (rows.length <= 1) return rows;
  return rows.filter((_, idx) => idx !== rowIndex);
}

export function removeBoxColumn(rows: string[][], colIndex: number): string[][] {
  if (rows.length === 0 || rows[0].length <= 1) return rows;
  return rows.map((row) => row.filter((_, idx) => idx !== colIndex));
}

export function resizeBoxColumnWidths(
  widths: number[] | undefined,
  colCount: number,
  colIndex: number,
  nextWidth: number,
): number[] {
  const normalized = normalizeBoxColWidths(widths, colCount);
  if (colIndex < 0 || colIndex >= normalized.length) return normalized;
  normalized[colIndex] = clampBoxColWidth(nextWidth);
  return normalized;
}

export function toggleBoxColumnBlur(
  blurredCols: number[] | undefined,
  colCount: number,
  colIndex: number,
): number[] {
  const current = new Set(normalizeBlurredCols(blurredCols, colCount));
  if (colIndex >= 0 && colIndex < colCount) {
    if (current.has(colIndex)) {
      current.delete(colIndex);
    } else {
      current.add(colIndex);
    }
  }
  return Array.from(current).sort((a, b) => a - b);
}

export function moveBoxColumnMeta(
  meta: BoxSerializeOptions | undefined,
  colCount: number,
  fromCol: number,
  toCol: number,
): BoxSerializeOptions {
  const widths = normalizeBoxColWidths(meta?.colWidths, colCount);
  const blurredSet = new Set(normalizeBlurredCols(meta?.blurredCols, colCount));
  if (
    fromCol === toCol ||
    fromCol < 0 ||
    toCol < 0 ||
    fromCol >= colCount ||
    toCol >= colCount
  ) {
    return { colWidths: widths, blurredCols: Array.from(blurredSet) };
  }

  const [movedW] = widths.splice(fromCol, 1);
  widths.splice(toCol, 0, movedW);

  const blurFlags = Array.from({ length: colCount }, (_, idx) => blurredSet.has(idx));
  const [movedB] = blurFlags.splice(fromCol, 1);
  blurFlags.splice(toCol, 0, movedB);

  return {
    colWidths: widths,
    blurredCols: blurFlags
      .map((flag, idx) => (flag ? idx : -1))
      .filter((idx) => idx >= 0),
  };
}

export function addBoxColumnMeta(
  meta: BoxSerializeOptions | undefined,
  prevColCount: number,
): BoxSerializeOptions {
  const widths = [...normalizeBoxColWidths(meta?.colWidths, prevColCount), DEFAULT_BOX_COL_WIDTH];
  const blurredCols = normalizeBlurredCols(meta?.blurredCols, prevColCount + 1);
  return { colWidths: widths, blurredCols };
}

export function removeBoxColumnMeta(
  meta: BoxSerializeOptions | undefined,
  colCount: number,
  colIndex: number,
): BoxSerializeOptions {
  if (colCount <= 1) {
    return {
      colWidths: normalizeBoxColWidths(meta?.colWidths, colCount),
      blurredCols: normalizeBlurredCols(meta?.blurredCols, colCount),
    };
  }
  const widths = normalizeBoxColWidths(meta?.colWidths, colCount).filter(
    (_, idx) => idx !== colIndex,
  );
  const blurredCols = normalizeBlurredCols(meta?.blurredCols, colCount)
    .filter((idx) => idx !== colIndex)
    .map((idx) => (idx > colIndex ? idx - 1 : idx));
  return { colWidths: widths, blurredCols };
}
