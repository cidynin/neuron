import type { HarperDialectId } from '../types/neuron';
import {
  OFFLINE_GRAMMAR_RULE_DEFS,
  analyzeOfflineGrammar,
} from './grammarRules';
import {
  findMisspellings,
  getKnownTypoReplacement,
  getSpellingSuggestions,
  normalizeWordToken,
} from './spellcheck';
import type { StyledRun } from './wysiwygMarkdown';

export type HarperSuggestionKind = 'replace' | 'remove' | 'insert_after';

export interface HarperSuggestion {
  kind: HarperSuggestionKind;
  text: string;
  label: string;
}

export interface NeuronLintIssue {
  id: string;
  start: number;
  end: number;
  word: string;
  normalized: string;
  kind: string;
  kindPretty: string;
  message: string;
  severity: 'spelling' | 'grammar';
  ruleKey?: string;
  suggestions: HarperSuggestion[];
}

export interface HarperRuleInfo {
  key: string;
  enabled: boolean;
  defaultEnabled: boolean;
  description: string;
  category: 'spelling' | 'grammar' | 'style' | 'punctuation' | 'other';
  builtInGrammar?: boolean;
}

export interface HarperDialectOption {
  id: HarperDialectId;
  label: string;
  shortLabel: string;
}

export const HARPER_DIALECT_OPTIONS: HarperDialectOption[] = [
  { id: 'american', label: 'American', shortLabel: 'US' },
  { id: 'british', label: 'British', shortLabel: 'UK' },
  { id: 'canadian', label: 'Canadian', shortLabel: 'CA' },
  { id: 'australian', label: 'Australian', shortLabel: 'AU' },
  { id: 'indian', label: 'Indian', shortLabel: 'IN' },
];

const IGNORED_LINTS_STORAGE_KEY = 'neuron.harperIgnoredLints.v1';

export function mapDialectIdToHarper(
  dialectId: HarperDialectId,
  DialectEnum: {
    American: number;
    British: number;
    Australian: number;
    Canadian: number;
    Indian: number;
  },
): number {
  switch (dialectId) {
    case 'british':
      return DialectEnum.British;
    case 'canadian':
      return DialectEnum.Canadian;
    case 'australian':
      return DialectEnum.Australian;
    case 'indian':
      return DialectEnum.Indian;
    case 'american':
    default:
      return DialectEnum.American;
  }
}

export function classifyLintSeverity(kind: string): 'spelling' | 'grammar' {
  const lower = kind.toLowerCase();
  if (lower === 'spelling' || lower === 'typo') {
    return 'spelling';
  }
  return 'grammar';
}

export function classifyRuleCategory(
  key: string,
  description: string,
): HarperRuleInfo['category'] {
  const k = key.toLowerCase();
  const d = description.toLowerCase();
  if (k === 'spellcheck' || k === 'typo' || k.includes('misspell')) {
    return 'spelling';
  }
  if (
    k.includes('comma') ||
    k.includes('punct') ||
    k.includes('quote') ||
    k.includes('hyphen') ||
    k.includes('apostrophe') ||
    k.includes('ellipsis') ||
    k.includes('dash') ||
    k.includes('period') ||
    k.includes('spaces')
  ) {
    return 'punctuation';
  }
  if (
    k.includes('redundan') ||
    k.includes('wordy') ||
    k.includes('readab') ||
    k.includes('phrase') ||
    k.includes('cliche') ||
    k.includes('passive') ||
    k.includes('double') ||
    k.includes('boring')
  ) {
    return 'style';
  }
  if (
    k.includes('agree') ||
    k.includes('verb') ||
    k.includes('tense') ||
    k.includes('article') ||
    k === 'ana' ||
    k.includes('pronoun') ||
    k.includes('plural') ||
    k.includes('modal') ||
    k.includes('capital') ||
    k.includes('repeat') ||
    k.includes('didpast') ||
    k.includes('subjunctive') ||
    k.includes('confusable') ||
    k.includes('quantifier') ||
    k.includes('inflection') ||
    k.includes('thereto') ||
    k.includes('theirto') ||
    k.includes('thenthan') ||
    k.includes('contraction') ||
    d.includes('verb') ||
    d.includes('agree') ||
    d.includes('grammatical') ||
    d.includes('pronoun') ||
    d.includes('plural') ||
    d.includes('singular') ||
    d.includes('apostrophe') ||
    d.includes('tense')
  ) {
    return 'grammar';
  }
  return 'other';
}

export function formatSuggestionLabel(
  kind: HarperSuggestionKind,
  text: string,
  problemText?: string,
): string {
  if (kind === 'remove') {
    return text.trim() ? `remove "${text}"` : 'remove';
  }
  if (kind === 'insert_after') {
    if (problemText && /^[,.;:!?]$/.test(text)) {
      return `${problemText}${text}`;
    }
    return `insert "${text}"`;
  }
  return text === '' ? 'remove' : text;
}

export function applyHarperSuggestionToText(
  plainText: string,
  issue: Pick<NeuronLintIssue, 'start' | 'end'>,
  suggestion: Pick<HarperSuggestion, 'kind' | 'text'>,
): { nextText: string; nextCaret: number; insertedLength: number } {
  const start = Math.max(0, Math.min(issue.start, plainText.length));
  const end = Math.max(start, Math.min(issue.end, plainText.length));

  if (suggestion.kind === 'insert_after') {
    const nextText =
      plainText.slice(0, end) + suggestion.text + plainText.slice(end);
    return {
      nextText,
      nextCaret: end + suggestion.text.length,
      insertedLength: suggestion.text.length,
    };
  }

  if (suggestion.kind === 'remove') {
    const before = plainText.slice(0, start);
    let after = plainText.slice(end);
    if (before.endsWith(' ') && after.startsWith(' ')) {
      after = after.slice(1);
    }
    return {
      nextText: before + after,
      nextCaret: before.length,
      insertedLength: 0,
    };
  }

  const nextText =
    plainText.slice(0, start) + suggestion.text + plainText.slice(end);
  return {
    nextText,
    nextCaret: start + suggestion.text.length,
    insertedLength: suggestion.text.length,
  };
}

export interface MaskedPlainLine {
  maskedText: string;
  plainText: string;
  excludedRanges: Array<[number, number]>;
}

/**
 * Prepares a line's plain text for Harper linting by replacing non-prose spans
 * (inline code, tags, LaTeX, URLs, image tokens) with same-length neutral numeric
 * or space placeholders so character offsets match DOM visible offsets 1:1.
 */
export function buildMaskedLineText(runs: StyledRun[]): MaskedPlainLine {
  const plainText = runs.map((r) => r.text).join('');
  if (!plainText) {
    return { maskedText: '', plainText: '', excludedRanges: [] };
  }

  const excludedRanges: Array<[number, number]> = [];
  let cursor = 0;
  for (const r of runs) {
    const end = cursor + r.text.length;
    if ((r.code || r.tag || r.latex) && end > cursor) {
      excludedRanges.push([cursor, end]);
    }
    cursor = end;
  }

  const extraSkipPatterns = [
    /https?:\/\/[^\s)>\]]+/gi,
    /!\[[^\]\n]*\]\(neuron-img:\/\/[a-zA-Z0-9_-]+\)/g,
  ];
  for (const re of extraSkipPatterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(plainText)) !== null) {
      excludedRanges.push([m.index, m.index + m[0].length]);
    }
  }

  const hashTagSkipRe = /(^|[\s(])(#[A-Za-z][A-Za-z0-9_/-]*)/g;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = hashTagSkipRe.exec(plainText)) !== null) {
    const start = tagMatch.index + tagMatch[1].length;
    const end = tagMatch.index + tagMatch[0].length;
    excludedRanges.push([start, end]);
  }

  if (excludedRanges.length === 0) {
    return { maskedText: plainText, plainText, excludedRanges };
  }

  const chars = plainText.split('');
  for (const [start, end] of excludedRanges) {
    for (let i = start; i < end; i++) {
      chars[i] = chars[i] === ' ' ? ' ' : '1';
    }
  }

  return {
    maskedText: chars.join(''),
    plainText,
    excludedRanges,
  };
}

function overlapsExcludedRange(
  start: number,
  end: number,
  excludedRanges: Array<[number, number]>,
  ruleKey?: string,
): boolean {
  for (const [exStart, exEnd] of excludedRanges) {
    if (start < exEnd && end > exStart) return true;
    if (
      ruleKey &&
      (ruleKey === 'AnA' || ruleKey === 'Spaces' || ruleKey === 'SentenceCapitalization') &&
      start <= exEnd + 1 &&
      end >= exStart - 1
    ) {
      return true;
    }
  }
  return false;
}

export function buildEffectiveHarperLintConfig(
  defaultConfig: Record<string, boolean | null>,
  grammarEnabled: boolean,
  userOverrides: Record<string, boolean>,
): Record<string, boolean | null> {
  const effective: Record<string, boolean | null> = {};
  const offlineKeys = new Set(OFFLINE_GRAMMAR_RULE_DEFS.map((r) => r.key));
  const keys = new Set([
    ...Object.keys(defaultConfig),
    ...Object.keys(userOverrides),
  ]);

  for (const key of keys) {
    if (key === 'SpellCheck') {
      effective[key] =
        typeof userOverrides[key] === 'boolean'
          ? userOverrides[key]
          : (defaultConfig[key] ?? true);
      continue;
    }
    // Only send Harper native keys to Harper's WASM config
    if (offlineKeys.has(key) && !(key in defaultConfig)) {
      continue;
    }
    if (!grammarEnabled) {
      effective[key] = false;
      continue;
    }
    if (typeof userOverrides[key] === 'boolean') {
      effective[key] = userOverrides[key];
    } else {
      effective[key] = defaultConfig[key] ?? null;
    }
  }
  return effective;
}

export function filterAndSortIssues(
  issues: NeuronLintIssue[],
  excludedRanges: Array<[number, number]>,
  customWords: Set<string>,
  ignoredWords: Set<string>,
  activeCaretInLine: number | null,
): NeuronLintIssue[] {
  const sorted = [...issues]
    .filter((issue) => {
      if (issue.end <= issue.start) return false;
      if (
        overlapsExcludedRange(
          issue.start,
          issue.end,
          excludedRanges,
          issue.ruleKey,
        )
      ) {
        return false;
      }
      if (
        (issue.severity === 'spelling' ||
          issue.ruleKey === 'SplitWords' ||
          issue.ruleKey === 'CompoundNouns') &&
        (customWords.has(issue.normalized) || ignoredWords.has(issue.normalized))
      ) {
        return false;
      }
      if (
        activeCaretInLine !== null &&
        activeCaretInLine >= issue.start &&
        activeCaretInLine <= issue.end
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.start !== b.start) return a.start - b.start;
      // Prefer grammar rule / richer suggestion set when spans start at same offset
      const aGrammar = a.severity === 'grammar' ? 0 : 1;
      const bGrammar = b.severity === 'grammar' ? 0 : 1;
      if (aGrammar !== bGrammar) return aGrammar - bGrammar;
      if (b.suggestions.length !== a.suggestions.length) {
        return b.suggestions.length - a.suggestions.length;
      }
      return a.end - b.end;
    });

  // Deduplicate overlapping spans while preserving best suggestion quality
  const deduped: NeuronLintIssue[] = [];
  for (const issue of sorted) {
    const prev = deduped[deduped.length - 1];
    if (prev && issue.start < prev.end) {
      // If prev was a generic spelling hit on e.g. "dont" and new issue is grammar contraction with fix, upgrade
      if (
        prev.severity === 'spelling' &&
        issue.severity === 'grammar' &&
        issue.suggestions.length > 0 &&
        prev.start === issue.start &&
        prev.end === issue.end
      ) {
        deduped[deduped.length - 1] = issue;
      }
      continue;
    }
    deduped.push(issue);
  }
  return deduped;
}

/**
 * Synchronous spell + built-in grammar check used both immediately while Harper WASM initializes
 * and whenever cached WASM results are pending.
 */
export function computeSyncLintIssues(
  runs: StyledRun[],
  options: {
    customWords: Set<string>;
    ignoredWords: Set<string>;
    activeCaretInLine: number | null;
    spellcheckEnabled?: boolean;
    grammarEnabled?: boolean;
    lintConfig?: Record<string, boolean>;
  },
): NeuronLintIssue[] {
  const { maskedText, plainText, excludedRanges } = buildMaskedLineText(runs);
  if (!plainText) return [];

  const combined: NeuronLintIssue[] = [];

  if (options.grammarEnabled !== false) {
    combined.push(
      ...analyzeOfflineGrammar(
        maskedText,
        plainText,
        options.lintConfig ?? {},
        true,
      ),
    );
  }

  if (options.spellcheckEnabled !== false) {
    const rawSpell = findMisspellings(
      plainText,
      options.customWords,
      options.ignoredWords,
      options.activeCaretInLine,
    );
    for (const item of rawSpell) {
      const suggestions = getSpellingSuggestions(item.word, options.customWords, 5).map(
        (s): HarperSuggestion => ({
          kind: 'replace',
          text: s,
          label: s,
        }),
      );
      combined.push({
        id: `fallback-${item.start}-${item.end}-${item.normalized}`,
        start: item.start,
        end: item.end,
        word: item.word,
        normalized: item.normalized,
        kind: 'Spelling',
        kindPretty: 'Spelling',
        message: `Possible spelling mistake: "${item.word}".`,
        severity: 'spelling',
        ruleKey: 'SpellCheck',
        suggestions,
      });
    }
  }

  return filterAndSortIssues(
    combined,
    excludedRanges,
    options.customWords,
    options.ignoredWords,
    options.activeCaretInLine,
  );
}

/**
 * Backwards-compatible alias for synchronous fallback spell issues.
 */
export function computeFallbackSpellIssues(
  runs: StyledRun[],
  customWords: Set<string>,
  ignoredWords: Set<string>,
  activeCaretInLine: number | null,
): NeuronLintIssue[] {
  return computeSyncLintIssues(runs, {
    customWords,
    ignoredWords,
    activeCaretInLine,
    spellcheckEnabled: true,
    grammarEnabled: false,
  });
}

interface RawHarperLintLike {
  span(): { start: number; end: number };
  get_problem_text(): string;
  lint_kind(): string;
  lint_kind_pretty(): string;
  message(): string;
  suggestions(): Array<{
    kind(): number;
    get_replacement_text(): string;
    free?: () => void;
  }>;
  free?: () => void;
}

interface HarperLinterLike {
  setup(): Promise<void>;
  organizedLints(
    text: string,
    options?: { language?: 'plaintext' | 'markdown' | 'typst'; dedup?: boolean },
  ): Promise<Record<string, RawHarperLintLike[]>>;
  setDialect(dialect: number): Promise<void>;
  getDefaultLintConfig(): Promise<Record<string, boolean | null>>;
  getLintConfig(): Promise<Record<string, boolean | null>>;
  setLintConfig(config: Record<string, boolean | null>): Promise<void>;
  getLintDescriptions(): Promise<Record<string, string>>;
  clearWords(): Promise<void>;
  importWords(words: string[]): Promise<void>;
  ignoreLintHash(hash: bigint): Promise<void>;
  contextHash(source: string, lint: RawHarperLintLike): Promise<bigint>;
  exportIgnoredLints(): Promise<string>;
  importIgnoredLints(json: string): Promise<void>;
  clearIgnoredLints(): Promise<void>;
}

const HARPER_SINGULAR_OF_PLURAL_RE =
  /\b(?:neither|either|each|one|none|any\s+one|every\s+one|anyone|anybody|everyone|everybody|nobody|no\s+one|someone|somebody)\s+of\s+(?:us|them|you)\s+$/i;

function isKnownHarperFalsePositive(
  ruleKey: string,
  plainText: string,
  start: number,
  problemText: string,
  suggestions: HarperSuggestion[],
): boolean {
  // Harper `PronounInflectionBe` erroneously flags "Neither of us was happy." -> "were"
  // because it matches "us was" while ignoring the singular distributive head ("Neither of").
  if (
    ruleKey === 'PronounInflectionBe' ||
    ruleKey === 'PronounVerbAgreement'
  ) {
    const wordLower = problemText.toLowerCase();
    const firstFix = suggestions[0]?.text.toLowerCase();
    if (
      (wordLower === 'was' && firstFix === 'were') ||
      (wordLower === 'is' && firstFix === 'are') ||
      (wordLower === 'has' && firstFix === 'have')
    ) {
      const prefix = plainText.slice(Math.max(0, start - 36), start);
      if (HARPER_SINGULAR_OF_PLURAL_RE.test(prefix)) {
        return true;
      }
    }
  }
  return false;
}

export function extractIssuesFromOrganizedLints(
  organized: Record<string, RawHarperLintLike[]>,
  plainText: string,
  options?: {
    customWordSet?: Set<string>;
    ignoredWordSet?: Set<string>;
  },
): NeuronLintIssue[] {
  const issues: NeuronLintIssue[] = [];
  const customWords = options?.customWordSet ?? new Set<string>();
  const ignoredWords = options?.ignoredWordSet ?? new Set<string>();

  for (const [ruleKey, lintList] of Object.entries(organized)) {
    for (const lint of lintList) {
      const span = lint.span();
      const start = Math.max(0, Math.min(span.start, plainText.length));
      const end = Math.max(start, Math.min(span.end, plainText.length));
      const kind = lint.lint_kind();
      const kindPretty = lint.lint_kind_pretty();
      const message = lint.message();
      const problemText = plainText.slice(start, end) || lint.get_problem_text();
      const rawSuggestions = lint.suggestions();
      const suggestions: HarperSuggestion[] = [];

      for (const s of rawSuggestions) {
        const sKindNum = s.kind();
        const kindMapped: HarperSuggestionKind =
          sKindNum === 1 ? 'remove' : sKindNum === 2 ? 'insert_after' : 'replace';
        const replacement = s.get_replacement_text();
        suggestions.push({
          kind: kindMapped,
          text: replacement,
          label: formatSuggestionLabel(kindMapped, replacement, problemText),
        });
        s.free?.();
      }

      lint.free?.();

      if (
        isKnownHarperFalsePositive(
          ruleKey,
          plainText,
          start,
          problemText,
          suggestions,
        )
      ) {
        continue;
      }

      const severity = classifyLintSeverity(kind);
      // Prepend or promote high-confidence local typo replacement if Harper's SplitWords / SpellCheck
      // ranked an archaic or split suggestion first (e.g. "writting" -> "writing", "anywere" -> "anywhere").
      if (severity === 'spelling' || ruleKey === 'SplitWords') {
        const known = getKnownTypoReplacement(
          problemText,
          customWords,
          ignoredWords,
        );
        if (known) {
          const filtered = suggestions.filter(
            (s) => s.text.toLowerCase() !== known.toLowerCase(),
          );
          suggestions.length = 0;
          suggestions.push(
            {
              kind: 'replace',
              text: known,
              label: known,
            },
            ...filtered,
          );
        }
      }

      issues.push({
        id: `${ruleKey}-${start}-${end}-${problemText}`,
        start,
        end,
        word: problemText,
        normalized: normalizeWordToken(problemText),
        kind,
        kindPretty,
        message,
        severity,
        ruleKey,
        suggestions,
      });
    }
  }

  return issues;
}

class HarperBrowserEngine {
  private linterPromise: Promise<HarperLinterLike> | null = null;
  private ready = false;
  private defaultConfig: Record<string, boolean | null> | null = null;
  private descriptions: Record<string, string> | null = null;
  private currentDialect: HarperDialectId = 'american';
  private lastWordsSig = '';
  private lastConfigSig = '';
  private opQueue: Promise<unknown> = Promise.resolve();
  private dialectEnum: {
    American: number;
    British: number;
    Australian: number;
    Canadian: number;
    Indian: number;
  } | null = null;
  private listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const fn of this.listeners) {
      fn();
    }
  }

  isReady(): boolean {
    return this.ready;
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.opQueue.then(fn, fn);
    this.opQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async ensureLinter(): Promise<HarperLinterLike> {
    if (this.linterPromise) return this.linterPromise;

    this.linterPromise = (async () => {
      const [{ WorkerLinter, Dialect }, { binary }] = await Promise.all([
        import('harper.js'),
        import('harper.js/binary'),
      ]);
      this.dialectEnum = Dialect;
      const linter = new WorkerLinter({
        binary,
        dialect: mapDialectIdToHarper(this.currentDialect, Dialect),
      }) as unknown as HarperLinterLike;
      await linter.setup();

      try {
        const savedIgnored = localStorage.getItem(IGNORED_LINTS_STORAGE_KEY);
        if (savedIgnored) {
          await linter.importIgnoredLints(savedIgnored);
        }
      } catch {
        // Ignore storage errors
      }

      const [defaultCfg, desc] = await Promise.all([
        linter.getDefaultLintConfig(),
        linter.getLintDescriptions(),
      ]);
      this.defaultConfig = defaultCfg;
      this.descriptions = desc;
      this.ready = true;
      this.notify();
      return linter;
    })();

    return this.linterPromise;
  }

  private async syncSettingsUnlocked(opts: {
    dialect: HarperDialectId;
    grammarEnabled: boolean;
    lintConfig: Record<string, boolean>;
    customWords: string[];
  }): Promise<HarperLinterLike> {
    this.currentDialect = opts.dialect;
    const linter = await this.ensureLinter();

    if (this.dialectEnum) {
      const targetEnum = mapDialectIdToHarper(opts.dialect, this.dialectEnum);
      const dialectKey = `dialect:${opts.dialect}`;
      if (this.lastConfigSig.split('|')[0] !== dialectKey) {
        await linter.setDialect(targetEnum);
        // Changing dialect inside harper.js resets imported custom words on the WASM linter.
        this.lastWordsSig = '';
      }
    }

    const defaultCfg = this.defaultConfig ?? (await linter.getDefaultLintConfig());
    const effective = buildEffectiveHarperLintConfig(
      defaultCfg,
      opts.grammarEnabled,
      opts.lintConfig,
    );
    const configSig = `dialect:${opts.dialect}|${JSON.stringify(effective)}`;
    if (configSig !== this.lastConfigSig) {
      await linter.setLintConfig(effective);
      this.lastConfigSig = configSig;
    }

    const normalizedWords = Array.from(
      new Set(
        opts.customWords
          .map((w) => w.trim())
          .filter(Boolean)
          .sort(),
      ),
    );
    const wordsSig = normalizedWords.join('\u0001');
    if (wordsSig !== this.lastWordsSig) {
      await linter.clearWords();
      if (normalizedWords.length > 0) {
        await linter.importWords(normalizedWords);
      }
      this.lastWordsSig = wordsSig;
    }

    return linter;
  }

  async syncSettings(opts: {
    dialect: HarperDialectId;
    grammarEnabled: boolean;
    lintConfig: Record<string, boolean>;
    customWords: string[];
  }): Promise<HarperLinterLike> {
    return this.enqueue(() => this.syncSettingsUnlocked(opts));
  }

  async lintLine(
    runs: StyledRun[],
    opts: {
      dialect: HarperDialectId;
      grammarEnabled: boolean;
      lintConfig: Record<string, boolean>;
      customWords: string[];
      customWordSet: Set<string>;
      ignoredWordSet: Set<string>;
      activeCaretInLine: number | null;
    },
  ): Promise<NeuronLintIssue[]> {
    const { maskedText, plainText, excludedRanges } = buildMaskedLineText(runs);
    if (!plainText.trim()) return [];

    const offlineIssues = opts.grammarEnabled
      ? analyzeOfflineGrammar(maskedText, plainText, opts.lintConfig, true)
      : [];

    const wasmIssues = await this.enqueue(async () => {
      const linter = await this.syncSettingsUnlocked({
        dialect: opts.dialect,
        grammarEnabled: opts.grammarEnabled,
        lintConfig: opts.lintConfig,
        customWords: opts.customWords,
      });
      const organized = await linter.organizedLints(maskedText, {
        language: 'plaintext',
        dedup: true,
      });
      return extractIssuesFromOrganizedLints(organized, plainText, {
        customWordSet: opts.customWordSet,
        ignoredWordSet: opts.ignoredWordSet,
      });
    });

    return filterAndSortIssues(
      [...offlineIssues, ...wasmIssues],
      excludedRanges,
      opts.customWordSet,
      opts.ignoredWordSet,
      opts.activeCaretInLine,
    );
  }

  async ignoreIssueInContext(
    runs: StyledRun[],
    issue: NeuronLintIssue,
  ): Promise<void> {
    await this.enqueue(async () => {
      const linter = await this.ensureLinter();
      const { maskedText, plainText } = buildMaskedLineText(runs);
      if (!plainText) return;
      const organized = await linter.organizedLints(maskedText, {
        language: 'plaintext',
        dedup: true,
      });
      for (const [ruleKey, list] of Object.entries(organized)) {
        for (const lint of list) {
          const span = lint.span();
          if (
            (!issue.ruleKey || ruleKey === issue.ruleKey) &&
            span.start === issue.start &&
            span.end === issue.end
          ) {
            const hash = await linter.contextHash(maskedText, lint);
            await linter.ignoreLintHash(hash);
          }
          lint.free?.();
        }
      }
      try {
        const exported = await linter.exportIgnoredLints();
        localStorage.setItem(IGNORED_LINTS_STORAGE_KEY, exported);
      } catch {
        // Ignore storage errors
      }
    });
  }

  async clearIgnoredContexts(): Promise<void> {
    await this.enqueue(async () => {
      const linter = await this.ensureLinter();
      await linter.clearIgnoredLints();
      try {
        localStorage.removeItem(IGNORED_LINTS_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    });
  }

  async getRuleCatalog(
    userOverrides: Record<string, boolean>,
  ): Promise<HarperRuleInfo[]> {
    await this.ensureLinter();
    const defaultCfg = this.defaultConfig ?? {};
    const descMap = this.descriptions ?? {};

    const offlineMap = new Map(
      OFFLINE_GRAMMAR_RULE_DEFS.map((d) => [d.key, d]),
    );
    const keys = Array.from(
      new Set([
        ...OFFLINE_GRAMMAR_RULE_DEFS.map((d) => d.key),
        ...Object.keys(defaultCfg),
        ...Object.keys(descMap),
      ]),
    );

    const priorityRank = (key: string): number => {
      if (offlineMap.has(key)) return 0;
      if (
        key === 'SpellCheck' ||
        key === 'PronounVerbAgreement' ||
        key === 'PronounInflectionBe' ||
        key === 'AnA' ||
        key === 'DidPast' ||
        key === 'ModalOf' ||
        key === 'RepeatedWords' ||
        key === 'TheirToThere' ||
        key === 'ThereIsAgreement' ||
        key === 'AdjectiveDoubleDegree' ||
        key === 'CapitalizePersonalPronouns' ||
        key === 'SentenceCapitalization'
      ) {
        return 1;
      }
      return 2;
    };

    keys.sort((a, b) => {
      const ra = priorityRank(a);
      const rb = priorityRank(b);
      if (ra !== rb) return ra - rb;
      return a.localeCompare(b);
    });

    return keys.map((key) => {
      const offline = offlineMap.get(key);
      const defaultEnabled = offline
        ? offline.defaultEnabled
        : defaultCfg[key] !== false;
      const enabled =
        typeof userOverrides[key] === 'boolean'
          ? userOverrides[key]
          : defaultEnabled;
      const description = offline
        ? offline.description
        : (descMap[key] ?? '');
      return {
        key,
        enabled,
        defaultEnabled,
        description,
        category: offline
          ? offline.category
          : classifyRuleCategory(key, description),
        builtInGrammar: Boolean(offline),
      };
    });
  }
}

export const harperEngine = new HarperBrowserEngine();
