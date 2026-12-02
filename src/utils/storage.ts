import type {
  ColorPalette,
  EmojiVendorOption,
  FontOption,
  HarperDialectId,
  NeuronPreferences,
  Note,
} from '../types/neuron';
import type { NoteRevisionMap } from './history';
import {
  isValidLineSpacing,
  isValidPixelCanvasSize,
  isValidScrollbarStyle,
  isValidTextSize,
  isValidTextWidth,
  isValidUiSize,
} from '../data/sizing';
import { FONT_OPTIONS, PALETTES } from '../data/palettes';
import { isValidPageDesign, isValidPageDesignSize } from './pageDesign';
import {
  createNote,
  getActiveNotes,
  purgeExpiredTrash,
} from './notes';

const STORAGE_NOTES_KEY = 'neuron.notes.v1';
const STORAGE_ACTIVE_ID_KEY = 'neuron.activeNoteId.v1';
const STORAGE_PREFS_KEY = 'neuron.preferences.v1';
const STORAGE_CUSTOM_PALETTES_KEY = 'neuron.customPalettes.v1';
const STORAGE_CUSTOM_FONTS_KEY = 'neuron.customFonts.v1';
const STORAGE_CUSTOM_DICT_KEY = 'neuron.customDictionary.v1';
const STORAGE_CUSTOM_EMOJI_VENDORS_KEY = 'neuron.customEmojiVendors.v1';
const STORAGE_NOTE_REVISIONS_KEY = 'neuron.noteRevisions.v1';
const STORAGE_ONBOARDING_DONE_KEY = 'neuron.onboardingDone.v1';

const REMOVED_EMOJI_VENDORS = new Set(['facebook', 'joypixels', 'openmoji']);

const LEGACY_TEMPLATE_CONTENTS = new Set([
  'the quick\nbrown fox\njumps over the\nlazy dog',
  'evening sketches\n\nleave space between sentences so thoughts can breathe.\nclick the star at top left to switch fonts, sounds, or palettes.',
  'reading list\n\nthe elements of typographic style — robert bringhurst\nin praise of shadows — junichiro tanizaki',
]);

export const DEFAULT_PREFERENCES: NeuronPreferences = {
  font: 'sans',
  sound: 'thock',
  soundVolume: 'default',
  palette: 'noir',
  uiSize: 'medium',
  textSize: 'medium',
  lineSpacing: 'default',
  textWidth: 'default',
  scrollbarStyle: 'thin',
  pageDesign: 'none',
  pageDesignSize: 'medium',
  timeFormat: '12h',
  showBrandWord: true,
  showSearchButton: true,
  showLockButton: true,
  showHistoryButton: true,
  showReaderButton: true,
  showNoteIntro: true,
  readerMode: false,
  boxShortcutEnabled: true,
  pixelShortcutEnabled: true,
  latexEnabled: true,
  pixelCanvasSize: 32,
  autocorrectEnabled: true,
  dyslexicMode: false,
  spellcheckEnabled: true,
  harperGrammarEnabled: true,
  harperDialect: 'american',
  harperLintConfig: {},
  emojiVendor: 'noto-emoji',
  uiEmojisEnabled: false,
  userName: '',
  insights: {
    wordCount: true,
    characterCount: false,
    readingCount: false,
    readingTime: false,
    date: false,
    dateTime: true,
  },
};

export function createSeedNotes(now = Date.now()): {
  notes: Note[];
  activeNoteId: string;
} {
  const frontPageNote: Note = {
    id: 'note-1',
    content: '',
    createdAt: now,
    updatedAt: now,
    pinned: false,
  };

  return {
    notes: [frontPageNote],
    activeNoteId: frontPageNote.id,
  };
}

export function stripUntouchedLegacyTemplates(notes: Note[]): Note[] {
  return notes.filter((note) => {
    if (
      note.id.startsWith('note-seed-') &&
      LEGACY_TEMPLATE_CONTENTS.has(note.content)
    ) {
      return false;
    }
    return true;
  });
}

export function loadInitialWorkspace(): {
  notes: Note[];
  activeNoteId: string;
  preferences: NeuronPreferences;
  customPalettes: ColorPalette[];
  customFonts: FontOption[];
  customDictionary: string[];
  customEmojiVendors: EmojiVendorOption[];
} {
  const isBlankQuery =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('blank') === '1';

  let preferences: NeuronPreferences = {
    ...DEFAULT_PREFERENCES,
    insights: { ...DEFAULT_PREFERENCES.insights },
  };
  try {
    const rawPrefs = localStorage.getItem(STORAGE_PREFS_KEY);
    if (rawPrefs) {
      const parsed = JSON.parse(rawPrefs) as Partial<NeuronPreferences> & {
        latexShortcutEnabled?: boolean;
      };
      const validDialects = new Set<HarperDialectId>([
        'american',
        'british',
        'canadian',
        'australian',
        'indian',
      ]);
      const parsedLintConfig: Record<string, boolean> = {};
      if (parsed.harperLintConfig && typeof parsed.harperLintConfig === 'object') {
        for (const [k, v] of Object.entries(parsed.harperLintConfig)) {
          if (typeof v === 'boolean') parsedLintConfig[k] = v;
        }
      }
      preferences = {
        font:
          parsed.font && parsed.font !== 'code' && parsed.font !== 'plex-serif'
            ? parsed.font
            : DEFAULT_PREFERENCES.font,
        sound:
          typeof parsed.sound === 'string' && parsed.sound.trim().length > 0
            ? parsed.sound
            : DEFAULT_PREFERENCES.sound,
        soundVolume:
          parsed.soundVolume === 'low' ||
          parsed.soundVolume === 'default' ||
          parsed.soundVolume === 'loud'
            ? parsed.soundVolume
            : DEFAULT_PREFERENCES.soundVolume,
        palette:
          parsed.palette && parsed.palette !== 'cerulean-blossom'
            ? parsed.palette
            : DEFAULT_PREFERENCES.palette,
        uiSize: isValidUiSize(parsed.uiSize)
          ? parsed.uiSize
          : DEFAULT_PREFERENCES.uiSize,
        textSize: isValidTextSize(parsed.textSize)
          ? parsed.textSize
          : DEFAULT_PREFERENCES.textSize,
        lineSpacing: isValidLineSpacing(parsed.lineSpacing)
          ? parsed.lineSpacing
          : DEFAULT_PREFERENCES.lineSpacing,
        textWidth: isValidTextWidth(parsed.textWidth)
          ? parsed.textWidth
          : DEFAULT_PREFERENCES.textWidth,
        scrollbarStyle: isValidScrollbarStyle(parsed.scrollbarStyle)
          ? parsed.scrollbarStyle
          : DEFAULT_PREFERENCES.scrollbarStyle,
        pageDesign: isValidPageDesign(parsed.pageDesign)
          ? parsed.pageDesign
          : DEFAULT_PREFERENCES.pageDesign,
        pageDesignSize: isValidPageDesignSize(parsed.pageDesignSize)
          ? parsed.pageDesignSize
          : DEFAULT_PREFERENCES.pageDesignSize,
        timeFormat:
          parsed.timeFormat === '24h' || parsed.timeFormat === '12h'
            ? parsed.timeFormat
            : DEFAULT_PREFERENCES.timeFormat,
        showBrandWord:
          typeof parsed.showBrandWord === 'boolean'
            ? parsed.showBrandWord
            : DEFAULT_PREFERENCES.showBrandWord,
        showSearchButton:
          typeof parsed.showSearchButton === 'boolean'
            ? parsed.showSearchButton
            : DEFAULT_PREFERENCES.showSearchButton,
        showLockButton:
          typeof parsed.showLockButton === 'boolean'
            ? parsed.showLockButton
            : DEFAULT_PREFERENCES.showLockButton,
        showHistoryButton:
          typeof parsed.showHistoryButton === 'boolean'
            ? parsed.showHistoryButton
            : DEFAULT_PREFERENCES.showHistoryButton,
        showReaderButton:
          typeof parsed.showReaderButton === 'boolean'
            ? parsed.showReaderButton
            : DEFAULT_PREFERENCES.showReaderButton,
        showNoteIntro:
          typeof parsed.showNoteIntro === 'boolean'
            ? parsed.showNoteIntro
            : DEFAULT_PREFERENCES.showNoteIntro,
        readerMode:
          typeof parsed.readerMode === 'boolean'
            ? parsed.readerMode
            : DEFAULT_PREFERENCES.readerMode,
        boxShortcutEnabled:
          typeof parsed.boxShortcutEnabled === 'boolean'
            ? parsed.boxShortcutEnabled
            : DEFAULT_PREFERENCES.boxShortcutEnabled,
        pixelShortcutEnabled:
          typeof parsed.pixelShortcutEnabled === 'boolean'
            ? parsed.pixelShortcutEnabled
            : DEFAULT_PREFERENCES.pixelShortcutEnabled,
        latexEnabled:
          typeof parsed.latexEnabled === 'boolean'
            ? parsed.latexEnabled
            : typeof parsed.latexShortcutEnabled === 'boolean'
              ? parsed.latexShortcutEnabled
              : DEFAULT_PREFERENCES.latexEnabled,
        pixelCanvasSize: isValidPixelCanvasSize(parsed.pixelCanvasSize)
          ? parsed.pixelCanvasSize
          : DEFAULT_PREFERENCES.pixelCanvasSize,
        autocorrectEnabled:
          typeof parsed.autocorrectEnabled === 'boolean'
            ? parsed.autocorrectEnabled
            : DEFAULT_PREFERENCES.autocorrectEnabled,
        dyslexicMode:
          typeof parsed.dyslexicMode === 'boolean'
            ? parsed.dyslexicMode
            : DEFAULT_PREFERENCES.dyslexicMode,
        spellcheckEnabled:
          typeof parsed.spellcheckEnabled === 'boolean'
            ? parsed.spellcheckEnabled
            : DEFAULT_PREFERENCES.spellcheckEnabled,
        harperGrammarEnabled:
          typeof parsed.harperGrammarEnabled === 'boolean'
            ? parsed.harperGrammarEnabled
            : DEFAULT_PREFERENCES.harperGrammarEnabled,
        harperDialect:
          parsed.harperDialect && validDialects.has(parsed.harperDialect)
            ? parsed.harperDialect
            : DEFAULT_PREFERENCES.harperDialect,
        harperLintConfig: parsedLintConfig,
        emojiVendor:
          parsed.emojiVendor && !REMOVED_EMOJI_VENDORS.has(parsed.emojiVendor)
            ? parsed.emojiVendor
            : DEFAULT_PREFERENCES.emojiVendor,
        uiEmojisEnabled:
          typeof parsed.uiEmojisEnabled === 'boolean'
            ? parsed.uiEmojisEnabled
            : DEFAULT_PREFERENCES.uiEmojisEnabled,
        userName:
          typeof parsed.userName === 'string'
            ? parsed.userName.slice(0, 64)
            : DEFAULT_PREFERENCES.userName,
        insights: {
          wordCount:
            typeof parsed.insights?.wordCount === 'boolean'
              ? parsed.insights.wordCount
              : DEFAULT_PREFERENCES.insights.wordCount,
          characterCount:
            typeof parsed.insights?.characterCount === 'boolean'
              ? parsed.insights.characterCount
              : DEFAULT_PREFERENCES.insights.characterCount,
          readingCount:
            typeof parsed.insights?.readingCount === 'boolean'
              ? parsed.insights.readingCount
              : DEFAULT_PREFERENCES.insights.readingCount,
          readingTime:
            typeof parsed.insights?.readingTime === 'boolean'
              ? parsed.insights.readingTime
              : DEFAULT_PREFERENCES.insights.readingTime,
          date:
            typeof parsed.insights?.date === 'boolean'
              ? parsed.insights.date
              : DEFAULT_PREFERENCES.insights.date,
          dateTime:
            typeof parsed.insights?.dateTime === 'boolean'
              ? parsed.insights.dateTime
              : DEFAULT_PREFERENCES.insights.dateTime,
        },
      };
    }
  } catch {
    // Ignore storage read errors
  }

  let customPalettes: ColorPalette[] = [];
  const builtInPaletteByName = new Map(
    PALETTES.map((p) => [p.name.toLowerCase(), p.id]),
  );
  try {
    const rawCustom = localStorage.getItem(STORAGE_CUSTOM_PALETTES_KEY);
    if (rawCustom) {
      const parsed = JSON.parse(rawCustom) as ColorPalette[];
      if (Array.isArray(parsed)) {
        customPalettes = parsed.filter((p) => {
          const builtInId = builtInPaletteByName.get(p.name.toLowerCase());
          if (builtInId) {
            if (preferences.palette === p.id) {
              preferences.palette = builtInId;
            }
            return false;
          }
          return true;
        });
      }
    }
  } catch {
    // Ignore storage read errors
  }

  let customFonts: FontOption[] = [];
  const builtInFontByFamily = new Map(
    FONT_OPTIONS.map((f) => [f.familyLabel.toLowerCase(), f.id]),
  );
  try {
    const rawFonts = localStorage.getItem(STORAGE_CUSTOM_FONTS_KEY);
    if (rawFonts) {
      const parsed = JSON.parse(rawFonts) as FontOption[];
      if (Array.isArray(parsed)) {
        customFonts = parsed.filter((f) => {
          const builtInId = builtInFontByFamily.get(f.familyLabel.toLowerCase());
          if (builtInId) {
            if (preferences.font === f.id) {
              preferences.font = builtInId;
            }
            return false;
          }
          return true;
        });
      }
    }
  } catch {
    // Ignore storage read errors
  }

  let customDictionary: string[] = [];
  try {
    const rawDict = localStorage.getItem(STORAGE_CUSTOM_DICT_KEY);
    if (rawDict) {
      const parsed = JSON.parse(rawDict) as string[];
      if (Array.isArray(parsed)) {
        customDictionary = parsed.filter((w) => typeof w === 'string' && w.trim().length > 0);
      }
    }
  } catch {
    // Ignore storage read errors
  }

  let customEmojiVendors: EmojiVendorOption[] = [];
  try {
    const rawVendors = localStorage.getItem(STORAGE_CUSTOM_EMOJI_VENDORS_KEY);
    if (rawVendors) {
      const parsed = JSON.parse(rawVendors) as EmojiVendorOption[];
      if (Array.isArray(parsed)) {
        customEmojiVendors = parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  if (isBlankQuery) {
    const blank = createNote('');
    return {
      notes: [blank],
      activeNoteId: blank.id,
      preferences,
      customPalettes,
      customFonts,
      customDictionary,
      customEmojiVendors,
    };
  }

  try {
    const rawNotes = localStorage.getItem(STORAGE_NOTES_KEY);
    const savedActiveId = localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
    if (rawNotes) {
      const parsed = JSON.parse(rawNotes) as Note[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const cleaned = purgeExpiredTrash(stripUntouchedLegacyTemplates(parsed));
        const activeList = getActiveNotes(cleaned);
        const finalNotes =
          activeList.length > 0 ? cleaned : [...createSeedNotes().notes, ...cleaned];
        const finalActivePool = getActiveNotes(finalNotes);
        const active =
          savedActiveId && finalActivePool.some((n) => n.id === savedActiveId)
            ? savedActiveId
            : finalActivePool[0].id;
        return {
          notes: finalNotes,
          activeNoteId: active,
          preferences,
          customPalettes,
          customFonts,
          customDictionary,
          customEmojiVendors,
        };
      }
    }
  } catch {
    // Fallback to clean blank note
  }

  const seeded = createSeedNotes();
  return {
    ...seeded,
    preferences,
    customPalettes,
    customFonts,
    customDictionary,
    customEmojiVendors,
  };
}

export function saveNotes(notes: Note[]): void {
  try {
    localStorage.setItem(STORAGE_NOTES_KEY, JSON.stringify(notes));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveActiveNoteId(id: string): void {
  try {
    localStorage.setItem(STORAGE_ACTIVE_ID_KEY, id);
  } catch {
    // Ignore storage quota errors
  }
}

export function savePreferences(prefs: NeuronPreferences): void {
  try {
    localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveCustomPalettes(palettes: ColorPalette[]): void {
  try {
    localStorage.setItem(STORAGE_CUSTOM_PALETTES_KEY, JSON.stringify(palettes));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveCustomFonts(fonts: FontOption[]): void {
  try {
    localStorage.setItem(STORAGE_CUSTOM_FONTS_KEY, JSON.stringify(fonts));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveCustomDictionary(words: string[]): void {
  try {
    localStorage.setItem(STORAGE_CUSTOM_DICT_KEY, JSON.stringify(words));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveCustomEmojiVendors(vendors: EmojiVendorOption[]): void {
  try {
    localStorage.setItem(
      STORAGE_CUSTOM_EMOJI_VENDORS_KEY,
      JSON.stringify(vendors),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadNoteRevisions(): NoteRevisionMap {
  try {
    const raw = localStorage.getItem(STORAGE_NOTE_REVISIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as NoteRevisionMap;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: NoteRevisionMap = {};
    for (const [noteId, list] of Object.entries(parsed)) {
      if (!Array.isArray(list)) continue;
      clean[noteId] = list.filter(
        (entry) =>
          entry &&
          typeof entry.id === 'string' &&
          typeof entry.content === 'string' &&
          typeof entry.timestamp === 'number',
      );
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveNoteRevisions(revisions: NoteRevisionMap): void {
  try {
    localStorage.setItem(STORAGE_NOTE_REVISIONS_KEY, JSON.stringify(revisions));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOnboardingCompleted(): boolean {
  try {
    return localStorage.getItem(STORAGE_ONBOARDING_DONE_KEY) === '1';
  } catch {
    return true;
  }
}

export function saveOnboardingCompleted(done: boolean): void {
  try {
    if (done) {
      localStorage.setItem(STORAGE_ONBOARDING_DONE_KEY, '1');
    } else {
      localStorage.removeItem(STORAGE_ONBOARDING_DONE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function shouldShowInitialOnboarding(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || params.get('blank') === '1') {
      return false;
    }
  } catch {
    // Ignore URL errors
  }
  return !loadOnboardingCompleted();
}
