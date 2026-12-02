import type { Note } from '../types/neuron';
import type { ImageAnnotationStroke } from './imageEditor';
import { getNoteTitle, isNoteTrashed } from './notes';

export const IMAGE_URI_PREFIX = 'neuron-img://';

export interface StoredImage {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  originalDataUrl?: string;
  strokes?: ImageAnnotationStroke[];
  redoStrokes?: ImageAnnotationStroke[];
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: number;
}

export interface ImageReference {
  id: string;
  alt: string;
  start: number;
  end: number;
}

export interface GalleryUsage {
  noteId: string;
  noteTitle: string;
  trashed: boolean;
  count: number;
}

export interface GalleryEntry {
  image: StoredImage;
  usages: GalleryUsage[];
  totalCount: number;
}

export interface GalleryAlbumEntry {
  id: string;
  imageIds: string[];
  images: StoredImage[];
  usages: GalleryUsage[];
  totalCount: number;
}

const IMAGE_MARKDOWN_REGEX = /!\[([^\]\n]*)\]\(neuron-img:\/\/([a-zA-Z0-9_-]+)\)/g;
const IMAGE_LINE_EXACT_REGEX = /^!\[([^\]\n]*)\]\(neuron-img:\/\/([a-zA-Z0-9_-]+)\)$/;

export function sanitizeImageAlt(name: string): string {
  const cleaned = name
    .replace(/[\r\n[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'image';
}

export function formatImageMarkdown(name: string, imageId: string): string {
  return `![${sanitizeImageAlt(name)}](${IMAGE_URI_PREFIX}${imageId})`;
}

export function serializeAlbumMarkdown(
  items: { imageId: string; alt: string }[],
): string {
  if (items.length === 0) return '';
  if (items.length === 1) {
    return formatImageMarkdown(items[0].alt, items[0].imageId);
  }
  return [
    ':::album',
    ...items.map((item) => formatImageMarkdown(item.alt, item.imageId)),
    ':::',
  ].join('\n');
}

export function extractImageReferences(content: string): ImageReference[] {
  if (!content) return [];
  const refs: ImageReference[] = [];
  IMAGE_MARKDOWN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = IMAGE_MARKDOWN_REGEX.exec(content)) !== null) {
    refs.push({
      alt: match[1] || 'image',
      id: match[2],
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return refs;
}

export function extractAlbumBlocksFromContent(
  content: string,
): { startLineIndex: number; endLineIndex: number; items: { imageId: string; alt: string }[] }[] {
  if (!content) return [];
  const lines = content.split('\n');
  const albums: { startLineIndex: number; endLineIndex: number; items: { imageId: string; alt: string }[] }[] = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].trim() === ':::album') {
      const items: { imageId: string; alt: string }[] = [];
      let j = i + 1;
      let closed = false;
      while (j < lines.length) {
        const trimmed = lines[j].trim();
        if (trimmed === ':::') {
          closed = true;
          break;
        }
        const m = trimmed.match(IMAGE_LINE_EXACT_REGEX);
        if (m) {
          items.push({ alt: m[1] || 'image', imageId: m[2] });
        } else if (trimmed !== '') {
          break;
        }
        j += 1;
      }
      if (closed && items.length > 0) {
        albums.push({ startLineIndex: i, endLineIndex: j, items });
        i = j + 1;
        continue;
      }
    }
    i += 1;
  }
  return albums;
}

export function insertImageMarkdownAtCaret(
  content: string,
  caret: number,
  name: string,
  imageId: string,
): { text: string; caret: number } {
  const safeCaret = Math.max(0, Math.min(caret, content.length));
  const token = formatImageMarkdown(name, imageId);
  const before = content.slice(0, safeCaret);
  const after = content.slice(safeCaret);

  const needsLeadingNewline = before.length > 0 && !before.endsWith('\n');
  const needsTrailingNewline = after.length === 0 || !after.startsWith('\n');

  const prefix = needsLeadingNewline ? '\n' : '';
  const suffix = needsTrailingNewline ? '\n' : '';
  const nextText = `${before}${prefix}${token}${suffix}${after}`;
  // Position caret at column 0 of the line immediately following the image
  const nextCaret = before.length + prefix.length + token.length + 1;

  return {
    text: nextText,
    caret: nextCaret,
  };
}

export function removeImageReferenceFromContent(
  content: string,
  imageId: string,
): string {
  // First cleanly update any :::album ... ::: blocks containing imageId
  const lines = content.split('\n');
  const outLines: string[] = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].trim() === ':::album') {
      const items: { imageId: string; alt: string }[] = [];
      let j = i + 1;
      let closed = false;
      while (j < lines.length) {
        const trimmed = lines[j].trim();
        if (trimmed === ':::') {
          closed = true;
          break;
        }
        const m = trimmed.match(IMAGE_LINE_EXACT_REGEX);
        if (m) {
          items.push({ alt: m[1] || 'image', imageId: m[2] });
        } else if (trimmed !== '') {
          break;
        }
        j += 1;
      }
      if (closed && items.length > 0) {
        const remaining = items.filter((item) => item.imageId !== imageId);
        if (remaining.length >= 2) {
          outLines.push(':::album');
          for (const rem of remaining) {
            outLines.push(formatImageMarkdown(rem.alt, rem.imageId));
          }
          outLines.push(':::');
        } else if (remaining.length === 1) {
          outLines.push(formatImageMarkdown(remaining[0].alt, remaining[0].imageId));
        }
        i = j + 1;
        continue;
      }
    }
    outLines.push(lines[i]);
    i += 1;
  }

  let next = outLines.join('\n');
  const escapedId = imageId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const lineRegex = new RegExp(
    `(?:^|\\n)!\\[[^\\]\\n]*\\]\\(neuron-img://${escapedId}\\)(?=\\n|$)`,
    'g',
  );
  next = next.replace(lineRegex, '');

  const inlineRegex = new RegExp(
    `!\\[[^\\]\\n]*\\]\\(neuron-img://${escapedId}\\)`,
    'g',
  );
  next = next.replace(inlineRegex, '');
  next = next.replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n');
  return next;
}

export function buildGalleryEntries(
  images: StoredImage[],
  notes: Note[],
): GalleryEntry[] {
  const usageMap = new Map<string, GalleryUsage[]>();

  for (const note of notes) {
    const refs = extractImageReferences(note.content);
    if (refs.length === 0) continue;

    const countsForNote = new Map<string, number>();
    for (const ref of refs) {
      countsForNote.set(ref.id, (countsForNote.get(ref.id) ?? 0) + 1);
    }

    const noteTitle = getNoteTitle(note.content, note.title);
    const trashed = isNoteTrashed(note);

    for (const [imageId, count] of countsForNote.entries()) {
      const list = usageMap.get(imageId) ?? [];
      list.push({
        noteId: note.id,
        noteTitle,
        trashed,
        count,
      });
      usageMap.set(imageId, list);
    }
  }

  return [...images]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((image) => {
      const usages = (usageMap.get(image.id) ?? []).sort((a, b) => {
        if (a.trashed !== b.trashed) return a.trashed ? 1 : -1;
        return a.noteTitle.localeCompare(b.noteTitle);
      });
      const totalCount = usages.reduce((sum, u) => sum + u.count, 0);
      return {
        image,
        usages,
        totalCount,
      };
    });
}

export function buildGalleryAlbumsAndPhotos(
  images: StoredImage[],
  notes: Note[],
): {
  albums: GalleryAlbumEntry[];
  standaloneEntries: GalleryEntry[];
} {
  const imageById = new Map(images.map((img) => [img.id, img]));
  const albumMap = new Map<
    string,
    { imageIds: string[]; usages: GalleryUsage[]; latestTimestamp: number }
  >();
  const standaloneUsageMap = new Map<string, GalleryUsage[]>();

  for (const note of notes) {
    const noteTitle = getNoteTitle(note.content, note.title);
    const trashed = isNoteTrashed(note);

    // 1. Collect albums in this note and track line indices belonging to albums
    const albumBlocks = extractAlbumBlocksFromContent(note.content);
    const albumLineIndices = new Set<number>();
    const albumCountInNote = new Map<string, { imageIds: string[]; count: number }>();

    for (const ab of albumBlocks) {
      for (let li = ab.startLineIndex; li <= ab.endLineIndex; li++) {
        albumLineIndices.add(li);
      }
      const ids = ab.items.map((it) => it.imageId);
      const resolvedIds = ids.filter((id) => imageById.has(id));
      if (resolvedIds.length >= 2) {
        const key = resolvedIds.join('|');
        const prev = albumCountInNote.get(key);
        albumCountInNote.set(key, {
          imageIds: resolvedIds,
          count: (prev?.count ?? 0) + 1,
        });
      }
    }

    for (const [key, info] of albumCountInNote.entries()) {
      const existing = albumMap.get(key) ?? {
        imageIds: info.imageIds,
        usages: [],
        latestTimestamp: 0,
      };
      existing.usages.push({
        noteId: note.id,
        noteTitle,
        trashed,
        count: info.count,
      });
      existing.latestTimestamp = Math.max(existing.latestTimestamp, note.updatedAt);
      albumMap.set(key, existing);
    }

    // 2. Collect standalone image references (lines NOT inside :::album blocks)
    const lines = note.content.split('\n');
    const standaloneCounts = new Map<string, number>();
    lines.forEach((line, idx) => {
      if (albumLineIndices.has(idx)) return;
      const refs = extractImageReferences(line);
      for (const ref of refs) {
        standaloneCounts.set(ref.id, (standaloneCounts.get(ref.id) ?? 0) + 1);
      }
    });

    for (const [imageId, count] of standaloneCounts.entries()) {
      const list = standaloneUsageMap.get(imageId) ?? [];
      list.push({
        noteId: note.id,
        noteTitle,
        trashed,
        count,
      });
      standaloneUsageMap.set(imageId, list);
    }
  }

  const albums: GalleryAlbumEntry[] = Array.from(albumMap.entries())
    .map(([key, info]) => {
      const resolved = info.imageIds
        .map((id) => imageById.get(id))
        .filter((img): img is StoredImage => Boolean(img));
      const sortedUsages = [...info.usages].sort((a, b) => {
        if (a.trashed !== b.trashed) return a.trashed ? 1 : -1;
        return a.noteTitle.localeCompare(b.noteTitle);
      });
      return {
        id: key,
        imageIds: info.imageIds,
        images: resolved,
        usages: sortedUsages,
        totalCount: sortedUsages.reduce((s, u) => s + u.count, 0),
        _ts: info.latestTimestamp,
      };
    })
    .filter((a) => a.images.length >= 2 && a.usages.some((u) => !u.trashed))
    .sort((a, b) => b._ts - a._ts)
    .map(({ _ts: _ignored, ...rest }) => rest);

  const standaloneEntries: GalleryEntry[] = [...images]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((image) => {
      const usages = (standaloneUsageMap.get(image.id) ?? []).sort((a, b) => {
        if (a.trashed !== b.trashed) return a.trashed ? 1 : -1;
        return a.noteTitle.localeCompare(b.noteTitle);
      });
      const totalCount = usages.reduce((sum, u) => sum + u.count, 0);
      return {
        image,
        usages,
        totalCount,
      };
    })
    .filter((entry) => entry.usages.some((u) => !u.trashed));

  return { albums, standaloneEntries };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
