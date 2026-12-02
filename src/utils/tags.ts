import type { Note } from '../types/neuron';
import { isNoteTrashed } from './notes';
import { BOX_META_LINE_REGEX } from './tableBox';

export interface TagSummary {
  tag: string;
  normalized: string;
  count: number;
  noteIds: string[];
}

export const TAG_MARKDOWN_REGEX = /#\[([^\]\n]+?)\]/g;
// Obsidian-style single-token tag (must start with a letter so #1 or #fff hex are ignored unless wrapped)
export const INLINE_HASH_TAG_REGEX = /(^|[\s(])#([A-Za-z][A-Za-z0-9_/-]*)/g;

export interface InlineHashTagMatch {
  hashStart: number;
  query: string;
  bracketed: boolean;
}

/**
 * Detects an active `#tag` or `#[tag with spaces` query immediately before the caret.
 * Never triggers on line-start `# ` / `## ` Markdown headings.
 */
export function findInlineHashTagMatch(
  beforeCursor: string,
): InlineHashTagMatch | null {
  if (!beforeCursor) return null;

  // Explicit bracketed multi-word tag: `#[my tag`
  const bracketMatch = beforeCursor.match(/(^|[\s(])#\[([^\]\n]{0,60})$/);
  if (bracketMatch) {
    const hashStart = beforeCursor.length - bracketMatch[0].length + bracketMatch[1].length;
    return {
      hashStart,
      query: bracketMatch[2],
      bracketed: true,
    };
  }

  // Natural `#tag` or `#tag with spaces` (first char after `#` must be non-space, non-`#`)
  const naturalMatch = beforeCursor.match(
    /(^|[\s(])#([A-Za-z0-9_][^\n#\]]{0,48})$/,
  );
  if (naturalMatch) {
    const hashStart = beforeCursor.length - naturalMatch[0].length + naturalMatch[1].length;
    const query = naturalMatch[2];
    return {
      hashStart,
      query,
      bracketed: false,
    };
  }

  return null;
}

export function normalizeTagText(raw: string): string {
  return raw
    .replace(/^#+/, '')
    .replace(/[\[\]\r\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatTagMarkdown(raw: string): string {
  const clean = normalizeTagText(raw);
  return clean ? `#[${clean}]` : '';
}

export function extractTagsFromContent(content: string): string[] {
  if (!content) return [];
  const lines = content.split(/\r?\n/);
  const seen = new Map<string, string>();
  let inPixelBlock = false;
  let inCodeFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    if (/^:::pixel\s+(?:16|32|64)$/.test(trimmed)) {
      inPixelBlock = true;
      continue;
    }
    if (inPixelBlock) {
      if (trimmed === ':::') inPixelBlock = false;
      continue;
    }
    if (trimmed === ':::album' || trimmed === ':::' || BOX_META_LINE_REGEX.test(trimmed)) continue;

    // Strip heading marker, inline code, URLs, color markers, and LaTeX blocks
    const withoutHeadingMarker = line.replace(/^#{1,6}\s+/, '');
    const scrubbed = withoutHeadingMarker
      .replace(/\{color:#[0-9a-fA-F]{3,8}\}|\{\/color\}/g, ' ')
      .replace(/https?:\/\/[^\s)>\]]+/gi, ' ')
      .replace(/`[^`\n]+`/g, ' ')
      .replace(/\$\$[^$\n]+?\$\$/g, ' ')
      .replace(/\$(?!\s)([^$\n]*?[^\s$\\])\$|\$[A-Za-z0-9\\]\$/g, ' ');

    const bracketRegex = new RegExp(TAG_MARKDOWN_REGEX.source, 'g');
    let match: RegExpExecArray | null;
    while ((match = bracketRegex.exec(scrubbed)) !== null) {
      const clean = normalizeTagText(match[1]);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, clean);
      }
    }

    const strippedBrackets = scrubbed.replace(TAG_MARKDOWN_REGEX, ' ');
    const inlineRegex = new RegExp(INLINE_HASH_TAG_REGEX.source, 'g');
    while ((match = inlineRegex.exec(strippedBrackets)) !== null) {
      const clean = normalizeTagText(match[2]);
      if (!clean) continue;
      // Skip 3 or 6 hex color fragments like #fff or #f44b7a
      if (/^[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/.test(clean)) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, clean);
      }
    }
  }

  return Array.from(seen.values());
}

export function getNoteTags(note: Pick<Note, 'content' | 'tags'>): string[] {
  const seen = new Map<string, string>();
  if (Array.isArray(note.tags)) {
    for (const rawTag of note.tags) {
      const clean = normalizeTagText(rawTag);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, clean);
      }
    }
  }
  for (const inlineTag of extractTagsFromContent(note.content)) {
    const key = inlineTag.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, inlineTag);
    }
  }
  return Array.from(seen.values());
}

export function collectAllTagsWithCounts(
  notes: Note[],
  unlockedNoteIds?: Set<string>,
): TagSummary[] {
  const map = new Map<
    string,
    { tag: string; normalized: string; noteIds: Set<string> }
  >();

  for (const note of notes) {
    if (isNoteTrashed(note)) continue;
    const isLocked =
      Boolean(note.passwordHash && note.passwordSalt) &&
      !(unlockedNoteIds?.has(note.id) ?? false);
    if (isLocked) continue;

    const noteTags = getNoteTags(note);
    for (const tag of noteTags) {
      const normalized = tag.toLowerCase();
      const existing = map.get(normalized);
      if (existing) {
        existing.noteIds.add(note.id);
      } else {
        map.set(normalized, {
          tag,
          normalized,
          noteIds: new Set([note.id]),
        });
      }
    }
  }

  return Array.from(map.values())
    .map((entry) => ({
      tag: entry.tag,
      normalized: entry.normalized,
      count: entry.noteIds.size,
      noteIds: Array.from(entry.noteIds),
    }))
    .sort((a, b) => {
      if (a.count !== b.count) return b.count - a.count;
      return a.tag.localeCompare(b.tag);
    });
}

export function parseTagSearchQuery(query: string): string | null {
  const trimmed = query.trim();
  if (!trimmed.startsWith('#')) return null;
  const wrapped = trimmed.match(/^#\[([^\]\n]*)\]?$/);
  if (wrapped) {
    return normalizeTagText(wrapped[1]).toLowerCase();
  }
  return normalizeTagText(trimmed.slice(1)).toLowerCase();
}

export type TagMatchKind = 'exact' | 'prefix' | 'substring' | 'fuzzy' | 'new';

export interface RankedTagSuggestion {
  tag: string;
  isNew: boolean;
  matchKind: TagMatchKind;
  /** Remaining suffix when the tag starts with the typed query (case-insensitive). */
  ghostSuffix: string;
}

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function scoreExistingTag(
  qLower: string,
  qRawLen: number,
  tag: string,
): {
  score: number;
  strong: boolean;
  matchKind: Exclude<TagMatchKind, 'new'>;
  ghostSuffix: string;
} | null {
  const tLower = tag.toLowerCase();

  if (tLower === qLower) {
    return {
      score: 10000,
      strong: true,
      matchKind: 'exact',
      ghostSuffix: '',
    };
  }

  if (tLower.startsWith(qLower)) {
    return {
      score: 5000 - Math.min(500, tLower.length - qLower.length),
      strong: true,
      matchKind: 'prefix',
      ghostSuffix: tag.slice(qRawLen),
    };
  }

  const subIdx = tLower.indexOf(qLower);
  if (subIdx !== -1) {
    const atWordBoundary = subIdx > 0 && /[\s/_-]/.test(tLower[subIdx - 1]);
    if (atWordBoundary || qLower.length >= 2) {
      return {
        score: (atWordBoundary ? 3400 : 2400) - subIdx * 4 - (tLower.length - qLower.length),
        strong: atWordBoundary || qLower.length >= 2,
        matchKind: 'substring',
        ghostSuffix: '',
      };
    }
    // Single-char mid-word hit (e.g. `#s` matching `this is cool`): include in list, don't override `#s`
    return {
      score: 600 - subIdx * 4 - tLower.length,
      strong: false,
      matchKind: 'substring',
      ghostSuffix: '',
    };
  }

  // Fuzzy / nearest-spelling matching for queries >= 2 characters
  if (qLower.length < 2) return null;

  let bestScore = -1;

  // 1. Full tag comparison
  const fullDist = damerauLevenshtein(qLower, tLower);
  const maxFullLen = Math.max(qLower.length, tLower.length);
  const fullSim = 1 - fullDist / maxFullLen;
  const maxFullDist = qLower.length <= 4 ? 1 : qLower.length <= 8 ? 2 : 3;
  if (fullDist <= maxFullDist && fullSim >= 0.55) {
    bestScore = Math.max(bestScore, 2000 + Math.round(fullSim * 900) - fullDist * 140);
  }

  // 2. Prefix slice comparison (e.g. `#thsi` matching `"this"` at start of `"this is cool"`)
  if (qLower.length >= 3 && tLower.length >= qLower.length) {
    for (const sliceLen of [qLower.length - 1, qLower.length, qLower.length + 1]) {
      if (sliceLen < 2 || sliceLen > tLower.length) continue;
      const prefixSlice = tLower.slice(0, sliceLen);
      const pDist = damerauLevenshtein(qLower, prefixSlice);
      const pSim = 1 - pDist / Math.max(qLower.length, prefixSlice.length);
      const pMaxDist = qLower.length <= 5 ? 1 : 2;
      if (pDist <= pMaxDist && pSim >= 0.65) {
        bestScore = Math.max(
          bestScore,
          1900 + Math.round(pSim * 800) - pDist * 140 - (tLower.length - sliceLen),
        );
      }
    }
  }

  // 3. Individual word comparison inside multi-word tags (e.g. `#coool` -> `"this is cool"`)
  if (qLower.length >= 3) {
    const words = tLower.split(/[\s/_-]+/).filter((w) => w.length >= 2);
    for (const word of words) {
      const wDist = damerauLevenshtein(qLower, word);
      const wSim = 1 - wDist / Math.max(qLower.length, word.length);
      const wMaxDist = qLower.length <= 5 ? 1 : 2;
      if (wDist <= wMaxDist && wSim >= 0.62) {
        bestScore = Math.max(bestScore, 1500 + Math.round(wSim * 700) - wDist * 140);
      }
    }
  }

  if (bestScore < 0) return null;
  return {
    score: bestScore,
    strong: true,
    matchKind: 'fuzzy',
    ghostSuffix: '',
  };
}

export function rankTagSuggestions(
  query: string,
  existingTags: string[],
  options?: { excludeTags?: string[]; maxResults?: number },
): RankedTagSuggestion[] {
  const maxResults = options?.maxResults ?? 6;
  const excludeSet = new Set(
    (options?.excludeTags ?? []).map((t) => normalizeTagText(t).toLowerCase()),
  );
  const candidates = existingTags.filter(
    (t) => !excludeSet.has(normalizeTagText(t).toLowerCase()),
  );

  const cleanQuery = normalizeTagText(query);
  const qLower = cleanQuery.toLowerCase();

  if (!qLower) {
    return candidates.slice(0, maxResults).map((tag) => ({
      tag,
      isNew: false,
      matchKind: 'prefix' as const,
      ghostSuffix: tag,
    }));
  }

  const scored: Array<{
    tag: string;
    score: number;
    strong: boolean;
    matchKind: Exclude<TagMatchKind, 'new'>;
    ghostSuffix: string;
  }> = [];

  for (const tag of candidates) {
    const hit = scoreExistingTag(qLower, cleanQuery.length, tag);
    if (hit) {
      scored.push({ tag, ...hit });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.tag.localeCompare(b.tag));

  const exactMatch = scored.find((s) => s.matchKind === 'exact');
  if (exactMatch) {
    return scored.slice(0, maxResults).map((s) => ({
      tag: s.tag,
      isNew: false,
      matchKind: s.matchKind,
      ghostSuffix: s.ghostSuffix,
    }));
  }

  const hasStrongMatch = scored.some((s) => s.strong);
  const newItem: RankedTagSuggestion = {
    tag: cleanQuery,
    isNew: true,
    matchKind: 'new',
    ghostSuffix: '',
  };

  if (hasStrongMatch) {
    const existingLimit = Math.max(1, maxResults - 1);
    return [
      ...scored.slice(0, existingLimit).map((s) => ({
        tag: s.tag,
        isNew: false,
        matchKind: s.matchKind,
        ghostSuffix: s.ghostSuffix,
      })),
      newItem,
    ];
  }

  const existingLimit = Math.max(0, maxResults - 1);
  return [
    newItem,
    ...scored.slice(0, existingLimit).map((s) => ({
      tag: s.tag,
      isNew: false,
      matchKind: s.matchKind,
      ghostSuffix: s.ghostSuffix,
    })),
  ];
}

