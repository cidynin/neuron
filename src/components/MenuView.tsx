import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  HelpCircle,
  Keyboard,
  Link2,
  Lock,
  LockOpen,
  Pencil,
  Pin,
  RotateCcw,
  Search,
  SmilePlus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { FONT_OPTIONS, PALETTES, SOUND_OPTIONS } from '../data/palettes';
import {
  LINE_SPACING_OPTIONS,
  PIXEL_CANVAS_SIZE_OPTIONS,
  SCROLLBAR_STYLE_OPTIONS,
  TEXT_SIZE_OPTIONS,
  TEXT_WIDTH_OPTIONS,
  UI_SIZE_OPTIONS,
} from '../data/sizing';
import type {
  ColorPalette,
  CustomSoundPack,
  DocumentInsightsPrefs,
  EmojiVendorId,
  EmojiVendorOption,
  FontId,
  FontOption,
  HarperDialectId,
  LineSpacing,
  NeuronPreferences,
  Note,
  PageDesignPattern,
  PageDesignSize,
  PaletteId,
  PixelCanvasSize,
  ScrollbarStyle,
  SoundId,
  SoundVolume,
  TextSize,
  TextWidth,
  TimeFormat,
  UiSize,
} from '../types/neuron';
import { EMOJI_VENDORS } from '../utils/emojiVendor';
import { resolveGoogleFontFromInput } from '../utils/fontLink';
import {
  HARPER_DIALECT_OPTIONS,
  harperEngine,
  type HarperRuleInfo,
} from '../utils/harperEngine';
import { isNoteLocked } from '../utils/noteLock';
import {
  formatRelativeTime,
  getActiveNotes,
  getNoteTitle,
  sortNotes,
} from '../utils/notes';
import {
  PAGE_DESIGN_OPTIONS,
  PAGE_DESIGN_SIZE_OPTIONS,
} from '../utils/pageDesign';
import { resolvePaletteFromInput } from '../utils/paletteLink';
import { readAudioFileAsCustomSound } from '../utils/soundDb';
import { SOUND_VOLUME_OPTIONS, playTypingSound } from '../utils/soundEngine';
import { KEYBOARD_SHORTCUT_GROUPS } from '../utils/shortcuts';
import { EmojiGlyph, EmojiText, UiEmoji } from './EmojiGlyph';
import { NoteEmojiPicker } from './NoteEmojiPicker';
import { SmoothCollapse } from './SmoothCollapse';

interface MenuViewProps {
  notes: Note[];
  activeNoteId: string;
  preferences: NeuronPreferences;
  customPalettes: ColorPalette[];
  customFonts: FontOption[];
  customSounds: CustomSoundPack[];
  activeEmojiVendor: EmojiVendorOption;
  onNewNote: () => void;
  onSelectNote: (noteId: string) => void;
  onRenameNote: (noteId: string, nextTitle: string) => void;
  onTogglePin: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onUpdateNoteIcon: (noteId: string, icon?: string) => void;
  unlockedNoteIds: Set<string>;
  onOpenLibrary: () => void;
  onImportNote: (content: string) => void;
  onExportCurrent: () => void;
  onChangeFont: (font: FontId) => void;
  onAddCustomFont: (font: FontOption) => void;
  onRemoveCustomFont: (fontId: FontId) => void;
  onChangeSound: (sound: SoundId) => void;
  onAddCustomSound: (pack: CustomSoundPack) => void;
  onRemoveCustomSound: (soundId: SoundId) => void;
  onChangeSoundVolume: (volume: SoundVolume) => void;
  onChangePalette: (palette: PaletteId) => void;
  onAddCustomPalette: (palette: ColorPalette) => void;
  onRemoveCustomPalette: (paletteId: PaletteId) => void;
  onChangeUiSize: (uiSize: UiSize) => void;
  onChangeTextSize: (textSize: TextSize) => void;
  onChangeLineSpacing: (lineSpacing: LineSpacing) => void;
  onChangeTextWidth: (textWidth: TextWidth) => void;
  onChangeScrollbarStyle: (style: ScrollbarStyle) => void;
  onChangePageDesign: (design: PageDesignPattern) => void;
  onChangePageDesignSize: (size: PageDesignSize) => void;
  onChangeTimeFormat: (format: TimeFormat) => void;
  onToggleShowBrandWord: () => void;
  onToggleShowSearchButton: () => void;
  onToggleShowLockButton: () => void;
  onToggleShowHistoryButton: () => void;
  onToggleShowReaderButton: () => void;
  onToggleShowNoteIntro: () => void;
  onToggleReaderMode: () => void;
  customDictionary: string[];
  onToggleDyslexicMode: () => void;
  onToggleSpellcheck: () => void;
  onToggleAutocorrect: () => void;
  onToggleHarperGrammar: () => void;
  onChangeHarperDialect: (dialect: HarperDialectId) => void;
  onSetHarperRuleEnabled: (ruleKey: string, enabled: boolean) => void;
  onResetHarperRules: () => void;
  onToggleBoxShortcut: () => void;
  onTogglePixelShortcut: () => void;
  onToggleLatexEnabled: () => void;
  onChangePixelCanvasSize: (size: PixelCanvasSize) => void;
  onToggleInsight: (key: keyof DocumentInsightsPrefs) => void;
  onToggleUiEmojis: () => void;
  onReplayOnboarding: () => void;
  onAddCustomWord: (word: string) => void;
  onRemoveCustomWord: (word: string) => void;
  onChangeEmojiVendor: (vendorId: EmojiVendorId) => void;
  shortcutsSignal?: { nonce: number; mode: 'open' | 'toggle' } | null;
  onCloseMenu: () => void;
}

const INSIGHT_OPTIONS: { key: keyof DocumentInsightsPrefs; label: string }[] = [
  { key: 'wordCount', label: 'word count' },
  { key: 'characterCount', label: 'character count' },
  { key: 'readingCount', label: 'reading count' },
  { key: 'readingTime', label: 'reading time' },
  { key: 'date', label: 'date' },
];

const MAX_SOUND_FILE_BYTES = 15 * 1024 * 1024;

const itemTransition = {
  duration: 0.16,
  ease: [0.22, 1, 0.36, 1] as const,
};

function SectionHeading({ children }: { children: string }) {
  return (
    <h2
      className="text-[11px] font-semibold tracking-[0.12em] uppercase"
      style={{ color: 'var(--neuron-accent)' }}
    >
      {children}
    </h2>
  );
}

export function MenuView({
  notes,
  activeNoteId,
  preferences,
  customPalettes,
  customFonts,
  customSounds,
  activeEmojiVendor,
  onNewNote,
  onSelectNote,
  onRenameNote,
  onTogglePin,
  onDeleteNote,
  onUpdateNoteIcon,
  unlockedNoteIds,
  onOpenLibrary,
  onImportNote,
  onExportCurrent,
  onChangeFont,
  onAddCustomFont,
  onRemoveCustomFont,
  onChangeSound,
  onAddCustomSound,
  onRemoveCustomSound,
  onChangeSoundVolume,
  onChangePalette,
  onAddCustomPalette,
  onRemoveCustomPalette,
  onChangeUiSize,
  onChangeTextSize,
  onChangeLineSpacing,
  onChangeTextWidth,
  onChangeScrollbarStyle,
  onChangePageDesign,
  onChangePageDesignSize,
  onChangeTimeFormat,
  onToggleShowBrandWord,
  onToggleShowSearchButton,
  onToggleShowLockButton,
  onToggleShowHistoryButton,
  onToggleShowReaderButton,
  onToggleShowNoteIntro,
  onToggleReaderMode,
  customDictionary,
  onToggleDyslexicMode,
  onToggleSpellcheck,
  onToggleAutocorrect,
  onToggleHarperGrammar,
  onChangeHarperDialect,
  onSetHarperRuleEnabled,
  onResetHarperRules,
  onToggleBoxShortcut,
  onTogglePixelShortcut,
  onToggleLatexEnabled,
  onChangePixelCanvasSize,
  onToggleInsight,
  onToggleUiEmojis,
  onReplayOnboarding,
  onAddCustomWord,
  onRemoveCustomWord,
  onChangeEmojiVendor,
  shortcutsSignal,
  onCloseMenu,
}: MenuViewProps) {
  const [openDrawer, setOpenDrawer] = useState(false);
  const [pinDeleteNotice, setPinDeleteNotice] = useState<string | null>(null);
  const [editingMemoryNoteId, setEditingMemoryNoteId] = useState<string | null>(null);
  const [editingMemoryTitle, setEditingMemoryTitle] = useState('');
  const [emojiPickerTarget, setEmojiPickerTarget] = useState<{
    noteId: string;
    anchorRect: DOMRect;
  } | null>(null);
  const [showLatexHelp, setShowLatexHelp] = useState(false);
  const [showBlocksHelp, setShowBlocksHelp] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(
    () => shortcutsSignal?.mode === 'open',
  );

  const shortcutsRowRef = useRef<HTMLDivElement | null>(null);
  const lastShortcutsNonceRef = useRef<number | null>(
    shortcutsSignal?.nonce ?? null,
  );

  useEffect(() => {
    if (!shortcutsSignal) return;
    if (lastShortcutsNonceRef.current === shortcutsSignal.nonce) return;
    lastShortcutsNonceRef.current = shortcutsSignal.nonce;
    if (shortcutsSignal.mode === 'open') {
      setShowShortcuts(true);
    } else {
      setShowShortcuts((prev) => !prev);
    }
    window.setTimeout(() => {
      shortcutsRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  }, [shortcutsSignal]);

  const [fontLinkInput, setFontLinkInput] = useState('');
  const [fontError, setFontError] = useState<string | null>(null);
  const [isImportingFont, setIsImportingFont] = useState(false);

  const [paletteLinkInput, setPaletteLinkInput] = useState('');
  const [paletteError, setPaletteError] = useState<string | null>(null);
  const [isImportingPalette, setIsImportingPalette] = useState(false);

  const [soundUploadError, setSoundUploadError] = useState<string | null>(null);
  const [isUploadingSound, setIsUploadingSound] = useState(false);
  const [showSoundLinkPopup, setShowSoundLinkPopup] = useState(false);
  const [showDrawUnavailablePopup, setShowDrawUnavailablePopup] = useState(false);

  const [showHarperRules, setShowHarperRules] = useState(false);
  const [harperRules, setHarperRules] = useState<HarperRuleInfo[]>([]);
  const [harperRulesLoading, setHarperRulesLoading] = useState(false);
  const [harperRuleSearch, setHarperRuleSearch] = useState('');
  const [harperRuleCategory, setHarperRuleCategory] = useState<
    'all' | HarperRuleInfo['category']
  >('all');
  const [visibleHarperRuleCount, setVisibleHarperRuleCount] = useState(160);

  const [dictWordInput, setDictWordInput] = useState('');
  const [aboutPanel, setAboutPanel] = useState<'support' | 'what' | null>(null);
  const [lastAboutPanel, setLastAboutPanel] = useState<'support' | 'what'>('support');

  useEffect(() => {
    if (!showHarperRules) return;
    let cancelled = false;
    setHarperRulesLoading(true);
    void harperEngine
      .getRuleCatalog(preferences.harperLintConfig)
      .then((catalog) => {
        if (!cancelled) {
          setHarperRules(catalog);
          setHarperRulesLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHarperRulesLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showHarperRules, preferences.harperLintConfig]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const soundFileInputRef = useRef<HTMLInputElement | null>(null);
  const activeNotes = sortNotes(getActiveNotes(notes));
  const uiEmojis = preferences.uiEmojisEnabled;

  const allFonts = [...FONT_OPTIONS, ...customFonts];
  const allPalettes = [...PALETTES, ...customPalettes];

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportNote(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSoundFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSoundUploadError(null);
    if (file.size > MAX_SOUND_FILE_BYTES) {
      setSoundUploadError('audio file must be under 15 MB');
      return;
    }
    setIsUploadingSound(true);
    try {
      const pack = await readAudioFileAsCustomSound(file);
      onAddCustomSound(pack);
      playTypingSound(pack.id, 'char', preferences.soundVolume);
    } catch (err) {
      setSoundUploadError(
        err instanceof Error ? err.message : 'could not load audio file',
      );
    } finally {
      setIsUploadingSound(false);
    }
  };

  const applyFontInput = async (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    setFontError(null);
    setIsImportingFont(true);
    try {
      const font = await resolveGoogleFontFromInput(trimmed);
      const existing = allFonts.find(
        (item) => item.familyLabel.toLowerCase() === font.familyLabel.toLowerCase(),
      );
      if (existing) {
        onChangeFont(existing.id);
      } else {
        onAddCustomFont(font);
      }
      setFontLinkInput('');
    } catch (err) {
      setFontError(
        err instanceof Error ? err.message : 'could not load google font',
      );
    } finally {
      setIsImportingFont(false);
    }
  };

  const handleFontLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void applyFontInput(fontLinkInput);
  };

  const applyPaletteInput = async (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    setPaletteError(null);
    setIsImportingPalette(true);
    try {
      const palette = await resolvePaletteFromInput(trimmed);
      onAddCustomPalette(palette);
      setPaletteLinkInput('');
    } catch (err) {
      setPaletteError(
        err instanceof Error ? err.message : 'could not parse palette link',
      );
    } finally {
      setIsImportingPalette(false);
    }
  };

  const handlePaletteLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void applyPaletteInput(paletteLinkInput);
  };

  return (
    <motion.nav
      aria-label="neuron menu"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={itemTransition}
      className="flex flex-1 flex-col justify-between pb-12"
    >
      {/* Primary Navigation: vertical new / memory / brain */}
      <div className="flex flex-col gap-5 pt-2">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 max-w-3xl flex-col items-start gap-2.5">
            <motion.button
              type="button"
              onClick={onNewNote}
              title="New note (Alt+N)"
              data-testid="menu-new-btn"
              whileHover={{ x: 4 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex cursor-pointer items-center gap-2.5 text-left text-[clamp(1.65rem,3vw,2.3rem)] font-bold leading-tight tracking-[-0.025em] text-[var(--neuron-text)] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--neuron-accent)]"
            >
              <UiEmoji emoji="✨" enabled={uiEmojis} vendor={activeEmojiVendor} className="text-[0.8em]" />
              <span>new</span>
            </motion.button>

            <div className="flex w-full flex-col items-start">
              <motion.button
                type="button"
                onClick={() => setOpenDrawer((prev) => !prev)}
                aria-expanded={openDrawer}
                aria-label="Toggle memory notes list"
                data-testid="menu-memory-btn"
                whileHover={{ x: 4 }}
                whileTap={{ scale: 0.98 }}
                className="inline-flex cursor-pointer items-center gap-2 text-left text-[clamp(1.65rem,3vw,2.3rem)] font-bold leading-tight tracking-[-0.025em] transition-colors hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--neuron-accent)]"
                style={{ color: openDrawer ? 'var(--neuron-accent)' : 'var(--neuron-text)' }}
              >
                <UiEmoji emoji="🗂️" enabled={uiEmojis} vendor={activeEmojiVendor} className="self-center text-[0.8em]" />
                <span>memory</span>
                <ChevronDown
                  className={`h-4 w-4 self-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    openDrawer ? 'rotate-180' : ''
                  }`}
                  style={{ color: openDrawer ? 'var(--neuron-accent)' : 'var(--neuron-muted)' }}
                  aria-hidden="true"
                />
              </motion.button>

              <SmoothCollapse open={openDrawer} className="w-full">
                <div className="pt-2.5 pb-1">
                  <div
                    data-testid="open-notes-drawer"
                    className="rounded-lg border p-2"
                    style={{
                      backgroundColor: 'var(--neuron-surface)',
                      borderColor: 'var(--neuron-border)',
                    }}
                  >
                    <div
                      className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b px-1 pb-2"
                      style={{ borderColor: 'var(--neuron-border)' }}
                    >
                      <span
                        className="text-[11px] font-medium tracking-wide"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        {activeNotes.length} {activeNotes.length === 1 ? 'note' : 'notes'}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid="memory-import-btn"
                          onClick={() => fileInputRef.current?.click()}
                          className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                          style={{
                            backgroundColor: 'var(--neuron-bg)',
                            borderColor: 'var(--neuron-border)',
                            color: 'var(--neuron-muted)',
                          }}
                        >
                          <Upload className="h-3 w-3" aria-hidden="true" />
                          <span>import .txt / .md</span>
                        </button>

                        <button
                          type="button"
                          data-testid="memory-export-btn"
                          onClick={onExportCurrent}
                          className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                          style={{
                            backgroundColor: 'var(--neuron-bg)',
                            borderColor: 'var(--neuron-border)',
                            color: 'var(--neuron-muted)',
                          }}
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          <span>export current</span>
                        </button>
                      </div>
                    </div>

                    {pinDeleteNotice && (
                      <div
                        role="status"
                        data-testid="memory-pin-delete-notice"
                        className="mb-2 flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs"
                        style={{
                          borderColor: 'var(--neuron-accent)',
                          backgroundColor: 'color-mix(in srgb, var(--neuron-accent) 12%, transparent)',
                          color: 'var(--neuron-text)',
                        }}
                      >
                        <span>{pinDeleteNotice}</span>
                        <button
                          type="button"
                          aria-label="Dismiss notice"
                          onClick={() => setPinDeleteNotice(null)}
                          className="cursor-pointer opacity-70 hover:opacity-100"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    {activeNotes.length === 0 ? (
                      <p className="px-2.5 py-2 text-xs" style={{ color: 'var(--neuron-muted)' }}>
                        no notes yet.
                      </p>
                    ) : (
                      <ul className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
                        {activeNotes.map((note) => {
                          const isCurrent = note.id === activeNoteId;
                          const hasLock = isNoteLocked(note);
                          const isLockClosed = hasLock && !unlockedNoteIds.has(note.id);
                          const title = getNoteTitle(note.content, note.title);
                          const isEditing = editingMemoryNoteId === note.id;

                          return (
                            <li
                              key={note.id}
                              data-pinned={note.pinned ? 'true' : undefined}
                              className="group flex items-center justify-between gap-2 rounded-md border-l-2 px-2.5 py-1.5 transition-colors hover:bg-[var(--neuron-bg)]"
                              style={{
                                backgroundColor: isCurrent ? 'var(--neuron-bg)' : undefined,
                                borderLeftColor: note.pinned
                                  ? 'var(--neuron-accent)'
                                  : 'transparent',
                              }}
                            >
                              {isEditing ? (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    onRenameNote(note.id, editingMemoryTitle);
                                    setEditingMemoryNoteId(null);
                                    setEditingMemoryTitle('');
                                  }}
                                  className="flex min-w-0 flex-1 items-center gap-1.5"
                                >
                                  <input
                                    type="text"
                                    autoFocus
                                    aria-label="Rename note title"
                                    data-testid={`memory-rename-input-${note.id}`}
                                    value={editingMemoryTitle}
                                    onChange={(e) => setEditingMemoryTitle(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Escape') {
                                        e.stopPropagation();
                                        setEditingMemoryNoteId(null);
                                        setEditingMemoryTitle('');
                                      }
                                    }}
                                    className="min-w-0 flex-1 rounded border bg-transparent px-2 py-0.5 text-sm font-medium text-[var(--neuron-text)] focus:outline-none"
                                    style={{
                                      backgroundColor: 'var(--neuron-surface)',
                                      borderColor: 'var(--neuron-accent)',
                                    }}
                                  />
                                  <button
                                    type="submit"
                                    aria-label="Save note title"
                                    data-testid={`memory-rename-save-${note.id}`}
                                    className="cursor-pointer rounded p-1 hover:opacity-80"
                                    style={{ color: 'var(--neuron-accent)' }}
                                  >
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Cancel rename"
                                    onClick={() => {
                                      setEditingMemoryNoteId(null);
                                      setEditingMemoryTitle('');
                                    }}
                                    className="cursor-pointer rounded p-1 hover:opacity-80"
                                    style={{ color: 'var(--neuron-muted)' }}
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </form>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`drawer-note-${note.id}`}
                                    onClick={() => onSelectNote(note.id)}
                                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-0.5 text-left focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                                  >
                                    <span
                                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                                      style={{
                                        backgroundColor: isCurrent
                                          ? 'var(--neuron-accent)'
                                          : 'transparent',
                                      }}
                                      aria-hidden="true"
                                    />
                                    {note.icon && (
                                      <span
                                        data-testid={`memory-note-icon-${note.id}`}
                                        className="inline-flex shrink-0 items-center text-sm leading-none"
                                      >
                                        <EmojiGlyph emoji={note.icon} vendor={activeEmojiVendor} />
                                      </span>
                                    )}
                                    {note.pinned && (
                                      <Pin
                                        className="h-3 w-3 shrink-0"
                                        fill="currentColor"
                                        style={{ color: 'var(--neuron-accent)' }}
                                        aria-label="Pinned"
                                        data-testid={`memory-pinned-indicator-${note.id}`}
                                      />
                                    )}
                                    {hasLock && (
                                      isLockClosed ? (
                                        <Lock
                                          className="h-3 w-3 shrink-0"
                                          style={{ color: 'var(--neuron-accent)' }}
                                          aria-label="Locked"
                                        />
                                      ) : (
                                        <LockOpen
                                          className="h-3 w-3 shrink-0"
                                          style={{ color: 'var(--neuron-accent)' }}
                                          aria-label="Unlocked while viewing"
                                        />
                                      )
                                    )}
                                    <span
                                      className="truncate text-sm font-medium"
                                      style={{ color: 'var(--neuron-text)' }}
                                    >
                                      <EmojiText text={title} vendor={activeEmojiVendor} />
                                    </span>
                                  </button>

                                  <div className="flex shrink-0 items-center gap-1">
                                    <span
                                      className="mr-1 inline-flex items-center gap-1 text-[11px] tabular-nums"
                                      style={{ color: 'var(--neuron-muted)' }}
                                    >
                                      {note.pinned && (
                                        <>
                                          <span style={{ color: 'var(--neuron-accent)' }}>
                                            pinned
                                          </span>
                                          <span aria-hidden="true">·</span>
                                        </>
                                      )}
                                      {hasLock && (
                                        <>
                                          <span>{isLockClosed ? 'locked' : 'unlocked'}</span>
                                          <span aria-hidden="true">·</span>
                                        </>
                                      )}
                                      <span>{formatRelativeTime(note.updatedAt)}</span>
                                    </span>

                                    <button
                                      type="button"
                                      data-testid={`memory-emoji-btn-${note.id}`}
                                      aria-label={`Assign emoji icon to '${title}'`}
                                      title={note.icon ? 'Change note icon' : 'Add note icon'}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        setEmojiPickerTarget((prev) =>
                                          prev?.noteId === note.id
                                            ? null
                                            : { noteId: note.id, anchorRect: rect },
                                        );
                                      }}
                                      className="cursor-pointer rounded p-1 opacity-55 transition-opacity group-hover:opacity-100 hover:bg-[var(--neuron-surface)] hover:text-[var(--neuron-text)] focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                                      style={{
                                        color: note.icon
                                          ? 'var(--neuron-accent)'
                                          : 'var(--neuron-muted)',
                                      }}
                                    >
                                      <SmilePlus className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>

                                    <button
                                      type="button"
                                      data-testid={`memory-rename-btn-${note.id}`}
                                      aria-label={`Rename '${title}'`}
                                      title="Rename note"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingMemoryNoteId(note.id);
                                        setEditingMemoryTitle(
                                          note.title ?? getNoteTitle(note.content),
                                        );
                                      }}
                                      className="cursor-pointer rounded p-1 opacity-55 transition-opacity group-hover:opacity-100 hover:bg-[var(--neuron-surface)] hover:text-[var(--neuron-text)] focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                                      style={{ color: 'var(--neuron-muted)' }}
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>

                                    <button
                                      type="button"
                                      data-testid={`memory-pin-btn-${note.id}`}
                                      aria-label={note.pinned ? `Unpin '${title}'` : `Pin '${title}'`}
                                      aria-pressed={Boolean(note.pinned)}
                                      title={note.pinned ? 'Unpin note' : 'Pin note'}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (note.pinned) {
                                          setPinDeleteNotice(null);
                                        }
                                        onTogglePin(note.id);
                                      }}
                                      className={`cursor-pointer rounded p-1 transition-all hover:bg-[var(--neuron-surface)] hover:text-[var(--neuron-text)] focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)] ${
                                        note.pinned
                                          ? 'opacity-100'
                                          : 'opacity-55 group-hover:opacity-100'
                                      }`}
                                      style={{
                                        color: note.pinned
                                          ? 'var(--neuron-accent)'
                                          : 'var(--neuron-muted)',
                                        backgroundColor: note.pinned
                                          ? 'color-mix(in srgb, var(--neuron-accent) 14%, transparent)'
                                          : undefined,
                                      }}
                                    >
                                      <Pin
                                        className="h-3.5 w-3.5"
                                        fill={note.pinned ? 'currentColor' : 'none'}
                                        aria-hidden="true"
                                      />
                                    </button>

                                    <button
                                      type="button"
                                      data-testid={`memory-delete-btn-${note.id}`}
                                      aria-label={
                                        note.pinned
                                          ? `Unpin '${title}' before moving to trash`
                                          : `Move '${title}' to trash`
                                      }
                                      aria-disabled={Boolean(note.pinned)}
                                      title={
                                        note.pinned
                                          ? 'Unpin this note before deleting'
                                          : 'Move to trash'
                                      }
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (note.pinned) {
                                          setPinDeleteNotice('unpin this note before deleting');
                                          return;
                                        }
                                        setPinDeleteNotice(null);
                                        onDeleteNote(note.id);
                                      }}
                                      className={`rounded p-1 transition-opacity focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)] ${
                                        note.pinned
                                          ? 'cursor-not-allowed opacity-30'
                                          : 'cursor-pointer opacity-55 group-hover:opacity-100 hover:bg-[var(--neuron-surface)] hover:text-[var(--neuron-accent)]'
                                      }`}
                                      style={{ color: 'var(--neuron-muted)' }}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </div>
                                </>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </SmoothCollapse>
            </div>

            <motion.button
              type="button"
              onClick={onOpenLibrary}
              title="Open brain (Ctrl/⌘+Shift+L)"
              data-testid="menu-brain-btn"
              whileHover={{ x: 4 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex cursor-pointer items-baseline gap-2.5 text-left text-[clamp(1.65rem,3vw,2.3rem)] font-bold leading-tight tracking-[-0.025em] text-[var(--neuron-text)] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--neuron-accent)]"
            >
              <UiEmoji emoji="🧠" enabled={uiEmojis} vendor={activeEmojiVendor} className="self-center text-[0.8em]" />
              <span>brain</span>
              <span
                className="text-xs font-normal tracking-normal tabular-nums"
                style={{ color: 'var(--neuron-muted)' }}
              >
                {activeNotes.length}
              </span>
            </motion.button>
          </div>

          <button
            type="button"
            onClick={onCloseMenu}
            aria-label="Back to editor"
            title="Back to editor (Esc or Ctrl/⌘+M)"
            data-testid="back-to-editor-btn"
            className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-sm transition-colors hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
            style={{ color: 'var(--neuron-muted)' }}
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>back to editor</span>
          </button>
        </div>

        {/* Hidden file input for memory import */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.markdown,text/plain,text/markdown"
          onChange={handleFileImport}
          className="hidden"
          aria-label="Import text or markdown file"
        />
      </div>

      {/* Categorized Settings Sections */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...itemTransition, delay: 0.04 }}
        className="mt-10 flex flex-col gap-9"
      >
        {/* SECTION 1: APPEARANCE */}
        <section
          aria-label="Appearance settings"
          data-testid="settings-section-appearance"
          className="flex flex-col gap-6 border-t pt-6"
          style={{ borderColor: 'var(--neuron-border)' }}
        >
          <SectionHeading>appearance</SectionHeading>

          {/* Palette */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 pt-1 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="🎨" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>palette</span>
            </span>
            <div className="flex flex-1 flex-col gap-3">
              <div
                className="grid grid-cols-3 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3"
                role="group"
                aria-label="Color palette"
              >
                {allPalettes.map((palette) => {
                  const active = preferences.palette === palette.id;
                  return (
                    <div key={palette.id} className="relative">
                      <button
                        type="button"
                        aria-label={`Palette: ${palette.name}`}
                        aria-pressed={active}
                        title={palette.name}
                        onClick={() => onChangePalette(palette.id)}
                        className="neuron-btn-pop group flex w-full min-w-0 cursor-pointer flex-col items-start gap-1.5 rounded-md border p-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
                        style={{
                          backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                          borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                          boxShadow: active
                            ? 'inset 0 0 0 0.5px var(--neuron-accent)'
                            : undefined,
                        }}
                      >
                        <span
                          className="grid h-3.5 w-full min-w-[4rem] sm:w-16 overflow-hidden rounded-[2px] border"
                          style={{
                            borderColor: 'var(--neuron-border)',
                            gridTemplateColumns: `repeat(${palette.swatches.length}, minmax(0, 1fr))`,
                          }}
                        >
                          {palette.swatches.map((hex, idx) => (
                            <span key={idx} style={{ backgroundColor: hex }} />
                          ))}
                        </span>
                        <span
                          className="w-full truncate pr-3 text-[11px] leading-tight whitespace-nowrap"
                          style={{ color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)' }}
                        >
                          {palette.name}
                        </span>
                      </button>

                      {palette.isCustom && (
                        <button
                          type="button"
                          aria-label={`Remove palette ${palette.name}`}
                          onClick={() => onRemoveCustomPalette(palette.id)}
                          className="absolute right-1 bottom-1 cursor-pointer rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
                          style={{ color: 'var(--neuron-muted)' }}
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <form
                  onSubmit={handlePaletteLinkSubmit}
                  className="flex min-w-[15rem] max-w-md flex-1 items-center gap-2 rounded-md border px-3 py-1.5"
                  style={{
                    backgroundColor: 'var(--neuron-surface)',
                    borderColor: 'var(--neuron-border)',
                  }}
                >
                  <Link2
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--neuron-muted)' }}
                    aria-hidden="true"
                  />
                  <label htmlFor="palette-link-input" className="sr-only">
                    Paste palette link
                  </label>
                  <input
                    id="palette-link-input"
                    type="text"
                    value={paletteLinkInput}
                    onChange={(e) => {
                      setPaletteLinkInput(e.target.value);
                      if (paletteError) setPaletteError(null);
                    }}
                    onPaste={(e) => {
                      const pasted = e.clipboardData.getData('text');
                      if (
                        pasted &&
                        (pasted.includes('lospec') ||
                          pasted.includes('coolors') ||
                          pasted.includes('colorhunt'))
                      ) {
                        e.preventDefault();
                        setPaletteLinkInput(pasted);
                        void applyPaletteInput(pasted);
                      }
                    }}
                    placeholder="paste lospec, coolors, or hex link..."
                    className="min-w-0 flex-1 bg-transparent text-xs text-[var(--neuron-text)] placeholder:opacity-55 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isImportingPalette || !paletteLinkInput.trim()}
                    className="cursor-pointer text-xs font-medium transition-opacity disabled:cursor-default disabled:opacity-40 hover:opacity-80 whitespace-nowrap shrink-0"
                    style={{ color: 'var(--neuron-accent)' }}
                  >
                    {isImportingPalette ? 'loading' : 'apply'}
                  </button>
                </form>

                <a
                  href="https://lospec.com/palette-list"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="open-lospec-btn"
                  aria-label="Open Lospec palettes"
                  className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--neuron-surface)',
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-muted)',
                  }}
                >
                  <span>lospec</span>
                  <ExternalLink className="h-3 w-3 opacity-75" aria-hidden="true" />
                </a>

                <a
                  href="https://coolors.co/palettes/trending"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="open-coolors-btn"
                  aria-label="Open Coolors palettes"
                  className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--neuron-surface)',
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-muted)',
                  }}
                >
                  <span>coolors</span>
                  <ExternalLink className="h-3 w-3 opacity-75" aria-hidden="true" />
                </a>
              </div>

              {paletteError && (
                <p className="text-xs" style={{ color: 'var(--neuron-accent)' }} role="alert">
                  {paletteError}
                </p>
              )}
            </div>
          </div>

          {/* Background (renamed from page design) */}
          <div
            className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-8"
            data-testid="settings-page-design"
          >
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 pt-1.5 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="🗒️" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>background</span>
            </span>
            <div className="flex flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Background">
                {PAGE_DESIGN_OPTIONS.map((opt) => {
                  const active = preferences.pageDesign === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      data-testid={`page-design-${opt.id}`}
                      onClick={() => onChangePageDesign(opt.id)}
                      style={{
                        backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                        borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                        color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                      }}
                      className="neuron-btn-pop inline-flex cursor-pointer items-center gap-2 rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                    >
                      {opt.id === 'cross' && (
                        <svg
                          viewBox="0 0 14 14"
                          className="h-3.5 w-3.5 shrink-0 opacity-80"
                          aria-hidden="true"
                        >
                          <path
                            d="M4.5 0v14M9.5 0v14M0 4.5h14M0 9.5h14"
                            stroke="currentColor"
                            strokeWidth="1.2"
                            fill="none"
                          />
                        </svg>
                      )}
                      {opt.id === 'polka' && (
                        <svg
                          viewBox="0 0 14 14"
                          className="h-3.5 w-3.5 shrink-0 opacity-80"
                          aria-hidden="true"
                        >
                          <circle cx="3" cy="3" r="1.2" fill="currentColor" />
                          <circle cx="11" cy="3" r="1.2" fill="currentColor" />
                          <circle cx="7" cy="7" r="1.2" fill="currentColor" />
                          <circle cx="3" cy="11" r="1.2" fill="currentColor" />
                          <circle cx="11" cy="11" r="1.2" fill="currentColor" />
                        </svg>
                      )}
                      {opt.id === 'checkered' && (
                        <svg
                          viewBox="0 0 14 14"
                          className="h-3.5 w-3.5 shrink-0 opacity-80"
                          aria-hidden="true"
                        >
                          <rect x="1" y="1" width="4" height="4" fill="currentColor" />
                          <rect x="9" y="1" width="4" height="4" fill="currentColor" />
                          <rect x="5" y="5" width="4" height="4" fill="currentColor" />
                          <rect x="1" y="9" width="4" height="4" fill="currentColor" />
                          <rect x="9" y="9" width="4" height="4" fill="currentColor" />
                        </svg>
                      )}
                      {opt.id === 'grain' && (
                        <svg
                          viewBox="0 0 14 14"
                          className="h-3.5 w-3.5 shrink-0 opacity-80"
                          aria-hidden="true"
                        >
                          <circle cx="2.5" cy="3" r="0.85" fill="currentColor" />
                          <circle cx="6.2" cy="2.1" r="0.65" fill="currentColor" opacity="0.65" />
                          <circle cx="10.5" cy="3.4" r="0.9" fill="currentColor" />
                          <circle cx="4.3" cy="6.2" r="0.7" fill="currentColor" opacity="0.75" />
                          <circle cx="8.6" cy="6.6" r="0.85" fill="currentColor" />
                          <circle cx="12" cy="7.5" r="0.65" fill="currentColor" opacity="0.7" />
                          <circle cx="2.2" cy="10.2" r="0.75" fill="currentColor" opacity="0.75" />
                          <circle cx="6.4" cy="10.8" r="0.9" fill="currentColor" />
                          <circle cx="10.6" cy="11.4" r="0.7" fill="currentColor" opacity="0.75" />
                          <circle cx="4.1" cy="12.5" r="0.6" fill="currentColor" opacity="0.6" />
                        </svg>
                      )}
                      {opt.id === 'terrazzo' && (
                        <svg
                          viewBox="0 0 14 14"
                          className="h-3.5 w-3.5 shrink-0 opacity-80"
                          aria-hidden="true"
                        >
                          <polygon points="1.5,4 5,1.5 6.2,5.2 2.4,6.4" fill="currentColor" />
                          <polygon points="8.5,2 12.2,2.8 11,6.2 7.8,4.6" fill="currentColor" opacity="0.72" />
                          <polygon points="2.2,9 5.8,8.2 6.8,11.8 3,12.4" fill="currentColor" opacity="0.78" />
                          <polygon points="8.8,8.5 12.6,7.8 11.8,12.2 8.2,11.2" fill="currentColor" />
                        </svg>
                      )}
                      {opt.id === 'honeycomb' && (
                        <svg
                          viewBox="0 0 14 14"
                          className="h-3.5 w-3.5 shrink-0 opacity-80"
                          aria-hidden="true"
                        >
                          <path
                            d="M1 4.5L3.5 1.5H7.5L10 4.5L7.5 7.5H3.5ZM7.5 7.5L10 4.5H13.5M7.5 7.5L10 10.5H13.5M1 10.5L3.5 7.5H7.5L10 10.5L7.5 13.5H3.5Z"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.05"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                      {opt.id === 'topographic' && (
                        <svg
                          viewBox="0 0 14 14"
                          className="h-3.5 w-3.5 shrink-0 opacity-80"
                          aria-hidden="true"
                        >
                          <path
                            d="M1.2 4.4C3.5 2.4 7.8 2 10.8 4C12.8 5.3 13 9.2 10.5 11C7.6 13 3.2 12.2 1.5 9.8"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.05"
                            strokeLinecap="round"
                          />
                          <path
                            d="M4.2 6.2C5.6 4.8 8.2 5.1 9.2 6.6C10.1 8 8.8 9.8 6.6 9.8C4.8 9.8 3.2 7.5 4.2 6.2Z"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.05"
                          />
                        </svg>
                      )}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <SmoothCollapse open={preferences.pageDesign !== 'none'}>
                <div
                  className="flex flex-wrap items-center gap-2 pt-3"
                  role="group"
                  aria-label="Background pattern size"
                >
                  <span
                    className="mr-1 text-[11px] font-medium tracking-wide"
                    style={{ color: 'var(--neuron-muted)' }}
                  >
                    size
                  </span>
                  {PAGE_DESIGN_SIZE_OPTIONS.map((opt) => {
                    const active = preferences.pageDesignSize === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`page-design-size-${opt.id}`}
                        onClick={() => onChangePageDesignSize(opt.id)}
                        style={{
                          backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                          borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                          color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                        }}
                        className="neuron-btn-pop cursor-pointer rounded-md border px-3 py-1 text-xs hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </SmoothCollapse>
            </div>
          </div>

          {/* Interface Size (renamed from ui size) */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="📐" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>interface size</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Interface size">
              {UI_SIZE_OPTIONS.map((opt) => {
                const active = preferences.uiSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`ui-size-${opt.id}`}
                    onClick={() => onChangeUiSize(opt.id)}
                    style={{
                      backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                      borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                      color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                    }}
                    className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 pt-1.5 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="🔤" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>font</span>
            </span>
            <div className="flex flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Font">
                {allFonts.map((font) => {
                  const active = preferences.font === font.id;
                  return (
                    <div key={font.id} className="relative inline-flex items-center">
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangeFont(font.id)}
                        style={{
                          fontFamily: font.cssFamily,
                          backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                          borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                          color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                        }}
                        className={`neuron-btn-pop cursor-pointer rounded-md border py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0 ${
                          font.isCustom ? 'pl-3.5 pr-7' : 'px-3.5'
                        }`}
                      >
                        {font.familyLabel}
                      </button>

                      {font.isCustom && (
                        <button
                          type="button"
                          aria-label={`Remove font ${font.familyLabel}`}
                          onClick={() => onRemoveCustomFont(font.id)}
                          className="absolute right-1.5 cursor-pointer rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
                          style={{ color: 'var(--neuron-muted)' }}
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <form
                  onSubmit={handleFontLinkSubmit}
                  className="flex min-w-[15rem] max-w-md flex-1 items-center gap-2 rounded-md border px-3 py-1.5"
                  style={{
                    backgroundColor: 'var(--neuron-surface)',
                    borderColor: 'var(--neuron-border)',
                  }}
                >
                  <Link2
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--neuron-muted)' }}
                    aria-hidden="true"
                  />
                  <label htmlFor="font-link-input" className="sr-only">
                    Paste Google Fonts link
                  </label>
                  <input
                    id="font-link-input"
                    type="text"
                    value={fontLinkInput}
                    onChange={(e) => {
                      setFontLinkInput(e.target.value);
                      if (fontError) setFontError(null);
                    }}
                    onPaste={(e) => {
                      const pasted = e.clipboardData.getData('text');
                      if (pasted && (pasted.includes('fonts.google') || pasted.includes('fonts.googleapis'))) {
                        e.preventDefault();
                        setFontLinkInput(pasted);
                        void applyFontInput(pasted);
                      }
                    }}
                    placeholder="paste google fonts link or font name..."
                    className="min-w-0 flex-1 bg-transparent text-xs text-[var(--neuron-text)] placeholder:opacity-55 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isImportingFont || !fontLinkInput.trim()}
                    className="cursor-pointer text-xs font-medium transition-opacity disabled:cursor-default disabled:opacity-40 hover:opacity-80 whitespace-nowrap shrink-0"
                    style={{ color: 'var(--neuron-accent)' }}
                  >
                    {isImportingFont ? 'loading' : 'apply'}
                  </button>
                </form>

                <a
                  href="https://fonts.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="open-google-fonts-btn"
                  aria-label="Open Google Fonts"
                  className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--neuron-surface)',
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-muted)',
                  }}
                >
                  <span>google fonts</span>
                  <ExternalLink className="h-3 w-3 opacity-75" aria-hidden="true" />
                </a>
              </div>

              {fontError && (
                <p className="text-xs" style={{ color: 'var(--neuron-accent)' }} role="alert">
                  {fontError}
                </p>
              )}
            </div>
          </div>

          {/* Emoji Vendor Style & UI Emojis */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 pt-2 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="😊" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span className="leading-none">emoji</span>
            </span>
            <div className="flex flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  aria-pressed={preferences.uiEmojisEnabled}
                  onClick={onToggleUiEmojis}
                  data-testid="ui-emojis-toggle"
                  style={{
                    backgroundColor: preferences.uiEmojisEnabled
                      ? 'var(--neuron-surface)'
                      : 'transparent',
                    borderColor: preferences.uiEmojisEnabled
                      ? 'var(--neuron-accent)'
                      : 'var(--neuron-border)',
                    color: preferences.uiEmojisEnabled
                      ? 'var(--neuron-text)'
                      : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop inline-flex cursor-pointer items-center justify-center gap-2.5 rounded-md border px-3.5 py-2 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                >
                  <span className="inline-flex h-5 w-5 items-center justify-center text-[1.28rem] leading-none">
                    <EmojiGlyph emoji="🌈" vendor={activeEmojiVendor} />
                  </span>
                  <span className="leading-none">
                    {preferences.uiEmojisEnabled ? 'ui emojis on' : 'ui emojis off'}
                  </span>
                </button>
              </div>

              <div
                className="flex flex-wrap items-center gap-2.5"
                role="group"
                aria-label="Emoji vendor style"
              >
                {EMOJI_VENDORS.map((vendor) => {
                  const active = preferences.emojiVendor === vendor.id;
                  return (
                    <button
                      key={vendor.id}
                      type="button"
                      aria-pressed={active}
                      data-testid={`emoji-vendor-${vendor.id}`}
                      title={vendor.source}
                      onClick={() => onChangeEmojiVendor(vendor.id)}
                      style={{
                        backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                        borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                        color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                      }}
                      className="neuron-btn-pop inline-flex cursor-pointer items-center justify-center gap-2.5 rounded-md border px-3.5 py-2 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                    >
                      <span className="inline-flex h-5 items-center justify-center gap-1.5 text-[1.22rem] leading-none">
                        <EmojiGlyph emoji="😀" vendor={vendor} />
                        <EmojiGlyph emoji="🧠" vendor={vendor} />
                        <EmojiGlyph emoji="✨" vendor={vendor} />
                      </span>
                      <span className="leading-none">{vendor.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: PAGE */}
        <section
          aria-label="Page settings"
          data-testid="settings-section-page"
          className="flex flex-col gap-6 border-t pt-6"
          style={{ borderColor: 'var(--neuron-border)' }}
        >
          <SectionHeading>page</SectionHeading>

          {/* Title visibility ("show" / "hide") */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="🏷️" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>title</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Header title visibility">
              <button
                type="button"
                aria-pressed={preferences.showBrandWord}
                data-testid="toggle-brand-word"
                onClick={onToggleShowBrandWord}
                style={{
                  backgroundColor: preferences.showBrandWord ? 'var(--neuron-surface)' : 'transparent',
                  borderColor: preferences.showBrandWord ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                  color: preferences.showBrandWord ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                {preferences.showBrandWord ? 'show' : 'hide'}
              </button>
            </div>
          </div>

          {/* Page Toggles (renamed from page buttons) */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="🔘" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>page toggles</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Page toggles">
              <button
                type="button"
                aria-pressed={preferences.showSearchButton}
                data-testid="toggle-search-button"
                onClick={onToggleShowSearchButton}
                style={{
                  backgroundColor: preferences.showSearchButton ? 'var(--neuron-surface)' : 'transparent',
                  borderColor: preferences.showSearchButton ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                  color: preferences.showSearchButton ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                {preferences.showSearchButton ? 'search · show' : 'search · hide'}
              </button>

              <button
                type="button"
                aria-pressed={preferences.showLockButton}
                data-testid="toggle-lock-button"
                onClick={onToggleShowLockButton}
                style={{
                  backgroundColor: preferences.showLockButton ? 'var(--neuron-surface)' : 'transparent',
                  borderColor: preferences.showLockButton ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                  color: preferences.showLockButton ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                {preferences.showLockButton ? 'lock · show' : 'lock · hide'}
              </button>

              <button
                type="button"
                aria-pressed={preferences.showHistoryButton}
                data-testid="toggle-history-button"
                onClick={onToggleShowHistoryButton}
                style={{
                  backgroundColor: preferences.showHistoryButton ? 'var(--neuron-surface)' : 'transparent',
                  borderColor: preferences.showHistoryButton ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                  color: preferences.showHistoryButton ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                {preferences.showHistoryButton ? 'history · show' : 'history · hide'}
              </button>

              <button
                type="button"
                aria-pressed={preferences.showReaderButton}
                data-testid="toggle-reader-button"
                onClick={onToggleShowReaderButton}
                style={{
                  backgroundColor: preferences.showReaderButton ? 'var(--neuron-surface)' : 'transparent',
                  borderColor: preferences.showReaderButton ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                  color: preferences.showReaderButton ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                {preferences.showReaderButton ? 'reader · show' : 'reader · hide'}
              </button>

              <button
                type="button"
                aria-pressed={preferences.readerMode}
                data-testid="toggle-reader-mode"
                onClick={onToggleReaderMode}
                style={{
                  backgroundColor: preferences.readerMode ? 'var(--neuron-surface)' : 'transparent',
                  borderColor: preferences.readerMode ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                  color: preferences.readerMode ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                {preferences.readerMode ? 'reader mode · on' : 'reader mode · off'}
              </button>
            </div>
          </div>

          {/* Intro (renamed from page intro) */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="🪧" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>intro</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Note intro header">
              <button
                type="button"
                aria-pressed={preferences.showNoteIntro}
                data-testid="toggle-note-intro"
                onClick={onToggleShowNoteIntro}
                style={{
                  backgroundColor: preferences.showNoteIntro ? 'var(--neuron-surface)' : 'transparent',
                  borderColor: preferences.showNoteIntro ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                  color: preferences.showNoteIntro ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                {preferences.showNoteIntro ? 'on · icon, title, description & tags' : 'off'}
              </button>
            </div>
          </div>

          {/* Insights */}
          <div
            className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:gap-8"
            data-testid="settings-document-insights"
          >
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="📊" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>insights</span>
            </span>
            <div className="flex flex-1 flex-col">
              <div
                className="flex flex-wrap items-center gap-2.5"
                role="group"
                aria-label="Insights"
              >
                {INSIGHT_OPTIONS.map((opt) => {
                  const active = preferences.insights[opt.key];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={active}
                      data-testid={`insight-toggle-${opt.key}`}
                      onClick={() => onToggleInsight(opt.key)}
                      style={{
                        backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                        borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                        color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                      }}
                      className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <SmoothCollapse open={preferences.insights.date}>
                <div
                  className="flex flex-wrap items-center gap-2 pt-3"
                  role="group"
                  aria-label="Date display options"
                >
                  <span
                    className="mr-1 text-[11px] font-medium tracking-wide"
                    style={{ color: 'var(--neuron-muted)' }}
                  >
                    display
                  </span>
                  <button
                    type="button"
                    aria-pressed={preferences.insights.dateTime}
                    data-testid="insight-toggle-dateTime"
                    onClick={() => onToggleInsight('dateTime')}
                    style={{
                      backgroundColor: preferences.insights.dateTime
                        ? 'var(--neuron-surface)'
                        : 'transparent',
                      borderColor: preferences.insights.dateTime
                        ? 'var(--neuron-accent)'
                        : 'var(--neuron-border)',
                      color: preferences.insights.dateTime
                        ? 'var(--neuron-text)'
                        : 'var(--neuron-muted)',
                    }}
                    className="neuron-btn-pop cursor-pointer rounded-md border px-3 py-1 text-xs hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  >
                    {preferences.insights.dateTime ? 'time · show' : 'time · hide'}
                  </button>

                  {(['12h', '24h'] as const).map((fmt) => {
                    const active = preferences.timeFormat === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        aria-pressed={active}
                        disabled={!preferences.insights.dateTime}
                        data-testid={`time-format-${fmt}`}
                        onClick={() => onChangeTimeFormat(fmt)}
                        style={{
                          backgroundColor: active
                            ? 'var(--neuron-surface)'
                            : 'transparent',
                          borderColor: active
                            ? 'var(--neuron-accent)'
                            : 'var(--neuron-border)',
                          color: active
                            ? 'var(--neuron-text)'
                            : 'var(--neuron-muted)',
                        }}
                        className="neuron-btn-pop cursor-pointer rounded-md border px-3 py-1 text-xs transition-opacity hover:text-[var(--neuron-text)] disabled:cursor-default disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                      >
                        {fmt}
                      </button>
                    );
                  })}
                </div>
              </SmoothCollapse>
            </div>
          </div>
        </section>

        {/* SECTION 3: ACCESSIBILITY */}
        <section
          aria-label="Accessibility settings"
          data-testid="settings-section-accessibility"
          className="flex flex-col gap-6 border-t pt-6"
          style={{ borderColor: 'var(--neuron-border)' }}
        >
          <SectionHeading>accessibility</SectionHeading>

          {/* Dyslexic */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="👁️" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>dyslexic</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Dyslexic reading mode">
              <button
                type="button"
                aria-pressed={preferences.dyslexicMode}
                onClick={onToggleDyslexicMode}
                style={{
                  fontFamily: "'OpenDyslexicRegular', 'Lexend', system-ui, sans-serif",
                  backgroundColor: preferences.dyslexicMode ? 'var(--neuron-surface)' : 'transparent',
                  borderColor: preferences.dyslexicMode ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                  color: preferences.dyslexicMode ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                {preferences.dyslexicMode ? 'on · opendyslexic' : 'off'}
              </button>
            </div>
          </div>

          {/* Scrollbar */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="📜" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>scrollbar</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Scrollbar style">
              {SCROLLBAR_STYLE_OPTIONS.map((opt) => {
                const active = preferences.scrollbarStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`scrollbar-style-${opt.id}`}
                    onClick={() => onChangeScrollbarStyle(opt.id)}
                    style={{
                      backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                      borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                      color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                    }}
                    className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text Size */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="📏" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>text size</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Editor text size">
              {TEXT_SIZE_OPTIONS.map((opt) => {
                const active = preferences.textSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`text-size-${opt.id}`}
                    onClick={() => onChangeTextSize(opt.id)}
                    style={{
                      backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                      borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                      color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                    }}
                    className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Line Spacing */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 text-xs font-medium tracking-wide whitespace-nowrap"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="↕️" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>line spacing</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Line spacing">
              {LINE_SPACING_OPTIONS.map((opt) => {
                const active = preferences.lineSpacing === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`line-spacing-${opt.id}`}
                    onClick={() => onChangeLineSpacing(opt.id)}
                    style={{
                      backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                      borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                      color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                    }}
                    className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text Width */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-baseline sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 text-xs font-medium tracking-wide whitespace-nowrap"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="↔️" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>text width</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Text width">
              {TEXT_WIDTH_OPTIONS.map((opt) => {
                const active = preferences.textWidth === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`text-width-${opt.id}`}
                    onClick={() => onChangeTextWidth(opt.id)}
                    style={{
                      backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                      borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                      color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                    }}
                    className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 4: WRITING & BLOCKS */}
        <section
          aria-label="Writing and blocks settings"
          data-testid="settings-section-writing"
          className="flex flex-col gap-6 border-t pt-6"
          style={{ borderColor: 'var(--neuron-border)' }}
        >
          <SectionHeading>writing & blocks</SectionHeading>

          {/* Spelling & Grammar (renamed from harper) */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 pt-1.5 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="📝" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>spelling & grammar</span>
            </span>
            <div className="flex flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  aria-pressed={preferences.spellcheckEnabled}
                  data-testid="spellcheck-toggle"
                  onClick={onToggleSpellcheck}
                  style={{
                    backgroundColor: preferences.spellcheckEnabled
                      ? 'var(--neuron-surface)'
                      : 'transparent',
                    borderColor: preferences.spellcheckEnabled
                      ? 'var(--neuron-accent)'
                      : 'var(--neuron-border)',
                    color: preferences.spellcheckEnabled
                      ? 'var(--neuron-text)'
                      : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                >
                  {preferences.spellcheckEnabled ? 'spellcheck on' : 'spellcheck off'}
                </button>

                <button
                  type="button"
                  aria-pressed={preferences.harperGrammarEnabled}
                  data-testid="grammar-toggle"
                  onClick={onToggleHarperGrammar}
                  style={{
                    backgroundColor: preferences.harperGrammarEnabled
                      ? 'var(--neuron-surface)'
                      : 'transparent',
                    borderColor: preferences.harperGrammarEnabled
                      ? 'var(--neuron-accent)'
                      : 'var(--neuron-border)',
                    color: preferences.harperGrammarEnabled
                      ? 'var(--neuron-text)'
                      : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                >
                  {preferences.harperGrammarEnabled ? 'grammar on' : 'grammar off'}
                </button>

                <button
                  type="button"
                  aria-pressed={preferences.autocorrectEnabled}
                  data-testid="autocorrect-toggle"
                  onClick={onToggleAutocorrect}
                  style={{
                    backgroundColor: preferences.autocorrectEnabled
                      ? 'var(--neuron-surface)'
                      : 'transparent',
                    borderColor: preferences.autocorrectEnabled
                      ? 'var(--neuron-accent)'
                      : 'var(--neuron-border)',
                    color: preferences.autocorrectEnabled
                      ? 'var(--neuron-text)'
                      : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                >
                  {preferences.autocorrectEnabled ? 'autocorrect on' : 'autocorrect off'}
                </button>

                <button
                  type="button"
                  aria-expanded={showHarperRules}
                  data-testid="toggle-harper-rules-btn"
                  onClick={() => setShowHarperRules((prev) => !prev)}
                  style={{
                    backgroundColor: showHarperRules ? 'var(--neuron-surface)' : 'transparent',
                    borderColor: showHarperRules ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                    color: showHarperRules ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                >
                  <span>{showHarperRules ? 'hide rules' : 'rules'}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      showHarperRules ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {/* English Dialect */}
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="English dialect"
              >
                <span
                  className="mr-1 text-[11px] font-medium tracking-wide"
                  style={{ color: 'var(--neuron-muted)' }}
                >
                  dialect
                </span>
                {HARPER_DIALECT_OPTIONS.map((d) => {
                  const active = preferences.harperDialect === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={active}
                      data-testid={`dialect-option-${d.id}`}
                      onClick={() => onChangeHarperDialect(d.id)}
                      style={{
                        backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                        borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                        color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                      }}
                      className="neuron-btn-pop cursor-pointer rounded-md border px-2.5 py-1 text-xs lowercase hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                    >
                      {d.label.toLowerCase()}
                    </button>
                  );
                })}
              </div>

              {/* Expandable Full Grammar & Style Rule Configurator */}
              <SmoothCollapse open={showHarperRules}>
                <div
                  data-testid="harper-rules-panel"
                  className="rounded-lg border p-3.5"
                  style={{
                    backgroundColor: 'var(--neuron-surface)',
                    borderColor: 'var(--neuron-border)',
                  }}
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div
                      className="flex min-w-[12rem] flex-1 items-center gap-2 rounded-md border px-2.5 py-1"
                      style={{
                        backgroundColor: 'var(--neuron-bg)',
                        borderColor: 'var(--neuron-border)',
                      }}
                    >
                      <Search className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                      <label htmlFor="harper-rule-search" className="sr-only">
                        Search grammar and style rules
                      </label>
                      <input
                        id="harper-rule-search"
                        data-testid="harper-rule-search"
                        type="text"
                        value={harperRuleSearch}
                        onChange={(e) => setHarperRuleSearch(e.target.value)}
                        placeholder="search grammar rules..."
                        className="min-w-0 flex-1 bg-transparent text-xs text-[var(--neuron-text)] placeholder:opacity-50 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      data-testid="reset-harper-rules-btn"
                      onClick={onResetHarperRules}
                      className="cursor-pointer rounded-md border px-2.5 py-1 text-xs transition-colors hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)]"
                      style={{
                        borderColor: 'var(--neuron-border)',
                        color: 'var(--neuron-muted)',
                      }}
                    >
                      reset defaults
                    </button>
                  </div>

                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['all', 'grammar', 'style', 'punctuation', 'spelling', 'other'] as const).map(
                        (cat) => {
                          const active = harperRuleCategory === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => {
                                setHarperRuleCategory(cat);
                                setVisibleHarperRuleCount(160);
                              }}
                              className="cursor-pointer rounded-md border px-2 py-0.5 text-[11px] transition-colors"
                              style={{
                                borderColor: active
                                  ? 'var(--neuron-accent)'
                                  : 'var(--neuron-border)',
                                backgroundColor: active
                                  ? 'color-mix(in srgb, var(--neuron-accent) 14%, transparent)'
                                  : 'transparent',
                                color: active ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                              }}
                            >
                              {cat}
                            </button>
                          );
                        },
                      )}
                    </div>

                    {!preferences.harperGrammarEnabled && (
                      <span
                        data-testid="harper-grammar-off-hint"
                        className="text-[11px]"
                        style={{ color: 'var(--neuron-accent)' }}
                      >
                        grammar off · turn grammar on above to apply rules
                      </span>
                    )}
                  </div>

                  {harperRulesLoading && harperRules.length === 0 ? (
                    <p className="py-4 text-center text-xs" style={{ color: 'var(--neuron-muted)' }}>
                      loading grammar engine rules...
                    </p>
                  ) : (() => {
                    const filteredRules = harperRules.filter((r) => {
                      if (harperRuleCategory !== 'all' && r.category !== harperRuleCategory) {
                        return false;
                      }
                      const q = harperRuleSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        r.key.toLowerCase().includes(q) ||
                        r.description.toLowerCase().includes(q)
                      );
                    });
                    const shownRules = filteredRules.slice(0, visibleHarperRuleCount);
                    const remainingCount = filteredRules.length - shownRules.length;

                    return (
                      <div className="flex max-h-60 flex-col gap-1.5 overflow-y-auto pr-1">
                        {shownRules.map((rule) => (
                          <div
                            key={rule.key}
                            className="flex items-start justify-between gap-3 rounded-md border px-2.5 py-2"
                            style={{
                              borderColor: 'var(--neuron-border)',
                              backgroundColor: 'color-mix(in srgb, var(--neuron-bg) 45%, transparent)',
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-xs font-medium text-[var(--neuron-text)]">
                                  {rule.key}
                                </span>
                                <span
                                  className="text-[10px] opacity-65"
                                  style={{ color: 'var(--neuron-muted)' }}
                                >
                                  {rule.builtInGrammar ? 'built-in grammar' : rule.category}
                                </span>
                              </div>
                              {rule.description && (
                                <p
                                  className="mt-0.5 text-[11px] leading-snug"
                                  style={{ color: 'var(--neuron-muted)' }}
                                >
                                  {rule.description}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              aria-pressed={rule.enabled}
                              aria-label={`Toggle rule ${rule.key}`}
                              data-testid={`harper-rule-toggle-${rule.key}`}
                              onClick={() => onSetHarperRuleEnabled(rule.key, !rule.enabled)}
                              className="shrink-0 cursor-pointer rounded-md border px-2.5 py-0.5 text-[11px] transition-colors"
                              style={{
                                borderColor: rule.enabled
                                  ? 'var(--neuron-accent)'
                                  : 'var(--neuron-border)',
                                color: rule.enabled
                                  ? 'var(--neuron-accent)'
                                  : 'var(--neuron-muted)',
                              }}
                            >
                              {rule.enabled ? 'on' : 'off'}
                            </button>
                          </div>
                        ))}
                        {remainingCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setVisibleHarperRuleCount(filteredRules.length)}
                            className="mt-1 cursor-pointer rounded-md border px-3 py-1.5 text-xs transition-colors hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)]"
                            style={{
                              borderColor: 'var(--neuron-border)',
                              color: 'var(--neuron-muted)',
                            }}
                          >
                            show all ({remainingCount} more)
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </SmoothCollapse>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleaned = dictWordInput.trim().toLowerCase();
                  if (!cleaned) return;
                  onAddCustomWord(cleaned);
                  setDictWordInput('');
                }}
                className="flex max-w-md items-center gap-2 rounded-md border px-3 py-1.5"
                style={{
                  backgroundColor: 'var(--neuron-surface)',
                  borderColor: 'var(--neuron-border)',
                }}
              >
                <label htmlFor="custom-dict-input" className="sr-only">
                  Add word to custom dictionary
                </label>
                <input
                  id="custom-dict-input"
                  type="text"
                  value={dictWordInput}
                  onChange={(e) => setDictWordInput(e.target.value)}
                  placeholder="add custom word to dictionary..."
                  className="min-w-0 flex-1 bg-transparent text-xs text-[var(--neuron-text)] placeholder:opacity-55 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!dictWordInput.trim()}
                  className="cursor-pointer text-xs font-medium transition-opacity disabled:cursor-default disabled:opacity-40 hover:opacity-80 whitespace-nowrap shrink-0"
                  style={{ color: 'var(--neuron-accent)' }}
                >
                  add
                </button>
              </form>

              {customDictionary.length > 0 && (
                <div
                  className="flex flex-wrap items-center gap-2"
                  aria-label="Custom dictionary words"
                >
                  {customDictionary.map((word) => (
                    <button
                      key={word}
                      type="button"
                      aria-label={`Remove custom word ${word}`}
                      onClick={() => onRemoveCustomWord(word)}
                      style={{
                        backgroundColor: 'var(--neuron-surface)',
                        borderColor: 'var(--neuron-border)',
                        color: 'var(--neuron-text)',
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-opacity hover:opacity-80"
                    >
                      <span>{word}</span>
                      <X
                        className="h-3 w-3 opacity-60"
                        style={{ color: 'var(--neuron-muted)' }}
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Inline LaTeX Math Setting with clickable ? help disclosure */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 pt-1.5 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="∑" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>latex</span>
            </span>
            <div className="flex flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  aria-pressed={preferences.latexEnabled}
                  data-testid="latex-toggle"
                  onClick={onToggleLatexEnabled}
                  style={{
                    backgroundColor: preferences.latexEnabled
                      ? 'var(--neuron-surface)'
                      : 'transparent',
                    borderColor: preferences.latexEnabled
                      ? 'var(--neuron-accent)'
                      : 'var(--neuron-border)',
                    color: preferences.latexEnabled
                      ? 'var(--neuron-text)'
                      : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                >
                  {preferences.latexEnabled ? 'latex on' : 'latex off'}
                </button>

                <button
                  type="button"
                  aria-expanded={showLatexHelp}
                  aria-label="How latex works"
                  title="How to use inline math and fractions"
                  data-testid="latex-help-btn"
                  onClick={() => setShowLatexHelp((prev) => !prev)}
                  style={{
                    backgroundColor: showLatexHelp ? 'var(--neuron-surface)' : 'transparent',
                    borderColor: showLatexHelp ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                    color: showLatexHelp ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border text-xs transition-colors hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] shrink-0"
                >
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <SmoothCollapse open={showLatexHelp}>
                <p
                  data-testid="latex-help-text"
                  className="pt-2.5 text-xs leading-relaxed"
                  style={{ color: 'var(--neuron-muted)' }}
                >
                  type <code className="text-[var(--neuron-text)]">/times</code> or{' '}
                  <code className="text-[var(--neuron-text)]">/frac</code>,{' '}
                  <code className="text-[var(--neuron-text)]">2/4</code> for fractions, or{' '}
                  <code className="text-[var(--neuron-text)]">$math$</code>.
                </p>
              </SmoothCollapse>
            </div>
          </div>

          {/* (B) Box & (P) Canvas Shortcuts + Canvas Size + Unavailable (D) Draw + ? Quick Hint */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 pt-1.5 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="🧩" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>blocks</span>
            </span>
            <div className="flex flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Block shortcuts">
                <button
                  type="button"
                  aria-pressed={preferences.boxShortcutEnabled}
                  data-testid="box-shortcut-toggle"
                  onClick={onToggleBoxShortcut}
                  style={{
                    backgroundColor: preferences.boxShortcutEnabled
                      ? 'var(--neuron-surface)'
                      : 'transparent',
                    borderColor: preferences.boxShortcutEnabled
                      ? 'var(--neuron-accent)'
                      : 'var(--neuron-border)',
                    color: preferences.boxShortcutEnabled
                      ? 'var(--neuron-text)'
                      : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                >
                  {preferences.boxShortcutEnabled ? '(B) box on' : '(B) box off'}
                </button>

                <button
                  type="button"
                  aria-pressed={preferences.pixelShortcutEnabled}
                  data-testid="pixel-shortcut-toggle"
                  onClick={onTogglePixelShortcut}
                  style={{
                    backgroundColor: preferences.pixelShortcutEnabled
                      ? 'var(--neuron-surface)'
                      : 'transparent',
                    borderColor: preferences.pixelShortcutEnabled
                      ? 'var(--neuron-accent)'
                      : 'var(--neuron-border)',
                    color: preferences.pixelShortcutEnabled
                      ? 'var(--neuron-text)'
                      : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                >
                  {preferences.pixelShortcutEnabled ? '(P) canvas on' : '(P) canvas off'}
                </button>

                {/* Grayed-out unavailable Drawing Pad button with hover/focus popup */}
                <div
                  className="relative inline-flex items-center"
                  data-testid="disabled-draw-shortcut-box"
                  onMouseEnter={() => setShowDrawUnavailablePopup(true)}
                  onMouseLeave={() => setShowDrawUnavailablePopup(false)}
                  onFocus={() => setShowDrawUnavailablePopup(true)}
                  onBlur={() => setShowDrawUnavailablePopup(false)}
                >
                  <button
                    type="button"
                    aria-disabled="true"
                    data-testid="draw-shortcut-toggle"
                    onClick={(e) => {
                      e.preventDefault();
                      setShowDrawUnavailablePopup(true);
                    }}
                    style={{
                      backgroundColor: 'transparent',
                      borderColor: 'var(--neuron-border)',
                      color: 'var(--neuron-muted)',
                    }}
                    className="cursor-not-allowed rounded-md border px-3.5 py-1.5 text-sm opacity-45 select-none whitespace-nowrap shrink-0"
                  >
                    (D) draw
                  </button>

                  <AnimatePresence>
                    {showDrawUnavailablePopup && (
                      <motion.div
                        role="tooltip"
                        data-testid="draw-unavailable-popup"
                        initial={{ opacity: 0, y: -3, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -2, scale: 0.97 }}
                        transition={{ duration: 0.14 }}
                        className="pointer-events-none absolute top-full left-1/2 z-20 mt-2 -translate-x-1/2 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shadow-lg"
                        style={{
                          backgroundColor: 'var(--neuron-bg)',
                          borderColor: 'var(--neuron-border)',
                          color: 'var(--neuron-text)',
                        }}
                      >
                        feature currently unavailable :(
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <button
                  type="button"
                  aria-expanded={showBlocksHelp}
                  aria-label="How blocks work"
                  title="How to use (B) and (P)"
                  data-testid="blocks-help-btn"
                  onClick={() => setShowBlocksHelp((prev) => !prev)}
                  style={{
                    backgroundColor: showBlocksHelp ? 'var(--neuron-surface)' : 'transparent',
                    borderColor: showBlocksHelp ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                    color: showBlocksHelp ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border text-xs transition-colors hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] shrink-0"
                >
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <SmoothCollapse open={showBlocksHelp}>
                <p
                  data-testid="blocks-help-text"
                  className="pt-2.5 text-xs leading-relaxed"
                  style={{ color: 'var(--neuron-muted)' }}
                >
                  type <code className="text-[var(--neuron-text)]">(B)</code> for a table box or{' '}
                  <code className="text-[var(--neuron-text)]">(P)</code> for a pixel canvas.
                </p>
              </SmoothCollapse>

              <SmoothCollapse open={preferences.pixelShortcutEnabled}>
                <div className="flex flex-wrap items-center gap-2 pt-3" role="group" aria-label="Canvas size">
                  <span
                    className="mr-1 text-[11px] font-medium tracking-wide"
                    style={{ color: 'var(--neuron-muted)' }}
                  >
                    canvas size
                  </span>
                  {PIXEL_CANVAS_SIZE_OPTIONS.map((opt) => {
                    const active = preferences.pixelCanvasSize === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`pixel-size-${opt.id}`}
                        onClick={() => onChangePixelCanvasSize(opt.id)}
                        style={{
                          backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                          borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                          color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                        }}
                        className="neuron-btn-pop cursor-pointer rounded-md border px-3 py-1 text-xs hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </SmoothCollapse>
            </div>
          </div>

          {/* Keyboard Shortcuts Reference */}
          <div
            ref={shortcutsRowRef}
            className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-8"
          >
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 pt-1.5 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="⌨️" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>shortcuts</span>
            </span>
            <div className="flex flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  aria-expanded={showShortcuts}
                  data-testid="toggle-shortcuts-btn"
                  title="Toggle keyboard shortcuts reference (Ctrl/⌘+/)"
                  onClick={() => setShowShortcuts((prev) => !prev)}
                  style={{
                    backgroundColor: showShortcuts ? 'var(--neuron-surface)' : 'transparent',
                    borderColor: showShortcuts ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                    color: showShortcuts ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                  }}
                  className="neuron-btn-pop inline-flex cursor-pointer items-center gap-2 rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                >
                  <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showShortcuts ? 'hide shortcuts' : 'view shortcuts'}</span>
                </button>
              </div>

              <SmoothCollapse open={showShortcuts}>
                <div
                  data-testid="shortcuts-reference-panel"
                  className="mt-3 grid gap-5 rounded-lg border p-4 sm:grid-cols-3"
                  style={{
                    backgroundColor: 'var(--neuron-surface)',
                    borderColor: 'var(--neuron-border)',
                  }}
                >
                  {KEYBOARD_SHORTCUT_GROUPS.map((group) => (
                    <div key={group.title} className="flex flex-col gap-2">
                      <h3
                        className="text-[10px] font-semibold tracking-[0.1em] uppercase"
                        style={{ color: 'var(--neuron-accent)' }}
                      >
                        {group.title}
                      </h3>
                      <ul className="flex flex-col gap-1.5">
                        {group.items.map((item) => (
                          <li
                            key={item.keys}
                            className="flex items-baseline justify-between gap-3 text-xs"
                          >
                            <span style={{ color: 'var(--neuron-muted)' }}>
                              {item.label}
                            </span>
                            <kbd
                              className="shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] tracking-tight"
                              style={{
                                backgroundColor: 'var(--neuron-bg)',
                                borderColor: 'var(--neuron-border)',
                                color: 'var(--neuron-text)',
                              }}
                            >
                              {item.keys}
                            </kbd>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </SmoothCollapse>
            </div>
          </div>
        </section>

        {/* SECTION 5: AUDIO */}
        <section
          aria-label="Audio settings"
          data-testid="settings-section-audio"
          className="flex flex-col gap-6 border-t pt-6"
          style={{ borderColor: 'var(--neuron-border)' }}
        >
          <SectionHeading>audio</SectionHeading>

          {/* Typing Sound Themes + Upload Audio File + Unavailable Freesound Link Box */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-8">
            <span
              className="inline-flex w-28 shrink-0 items-center gap-2 pt-1.5 text-xs font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              <UiEmoji emoji="🔊" enabled={uiEmojis} vendor={activeEmojiVendor} />
              <span>sound</span>
            </span>
            <div className="flex flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Typing sound">
                {SOUND_OPTIONS.map((sound) => {
                  const active = preferences.sound === sound.id;
                  return (
                    <button
                      key={sound.id}
                      type="button"
                      aria-pressed={active}
                      data-testid={`sound-option-${sound.id}`}
                      title={sound.detail}
                      onClick={() => {
                        onChangeSound(sound.id);
                        if (sound.id !== 'off') {
                          playTypingSound(sound.id, 'char', preferences.soundVolume);
                        }
                      }}
                      style={{
                        backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                        borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                        color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                      }}
                      className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                    >
                      {sound.label}
                    </button>
                  );
                })}

                {customSounds.map((pack) => {
                  const active = preferences.sound === pack.id;
                  return (
                    <div key={pack.id} className="relative inline-flex items-center">
                      <button
                        type="button"
                        aria-pressed={active}
                        data-testid={`sound-option-${pack.id}`}
                        onClick={() => {
                          onChangeSound(pack.id);
                          playTypingSound(pack.id, 'char', preferences.soundVolume);
                        }}
                        style={{
                          backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                          borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                          color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                        }}
                        className="neuron-btn-pop cursor-pointer rounded-md border py-1.5 pl-3.5 pr-7 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                      >
                        {pack.label}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove sound ${pack.label}`}
                        onClick={() => onRemoveCustomSound(pack.id)}
                        className="absolute right-1.5 cursor-pointer rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <SmoothCollapse open={preferences.sound !== 'off'}>
                <div
                  className="flex flex-wrap items-center gap-2 pt-3"
                  role="group"
                  aria-label="Sound volume"
                >
                  <span
                    className="mr-1 text-[11px] font-medium tracking-wide"
                    style={{ color: 'var(--neuron-muted)' }}
                  >
                    volume
                  </span>
                  {SOUND_VOLUME_OPTIONS.map((vol) => {
                    const active = preferences.soundVolume === vol.id;
                    return (
                      <button
                        key={vol.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`sound-volume-${vol.id}`}
                        onClick={() => {
                          onChangeSoundVolume(vol.id);
                          playTypingSound(preferences.sound, 'char', vol.id);
                        }}
                        style={{
                          backgroundColor: active ? 'var(--neuron-surface)' : 'transparent',
                          borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                          color: active ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                        }}
                        className="neuron-btn-pop cursor-pointer rounded-md border px-3 py-1 text-xs hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                      >
                        {vol.label}
                      </button>
                    );
                  })}
                </div>
              </SmoothCollapse>

              {/* Upload local sound + grayed-out unavailable link box */}
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="upload-sound-btn"
                  disabled={isUploadingSound}
                  onClick={() => soundFileInputRef.current?.click()}
                  className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--neuron-surface)',
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-text)',
                  }}
                >
                  <Upload className="h-3.5 w-3.5" style={{ color: 'var(--neuron-accent)' }} aria-hidden="true" />
                  <span>{isUploadingSound ? 'uploading...' : 'upload sound'}</span>
                </button>
                <input
                  ref={soundFileInputRef}
                  type="file"
                  data-testid="upload-sound-input"
                  accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm,.flac,.aac"
                  onChange={handleSoundFileUpload}
                  className="hidden"
                  aria-label="Upload custom typing sound audio file"
                />

                {/* Grayed-out disabled Freesound link box with hover/focus unavailable popup */}
                <div
                  className="relative flex min-w-[15rem] max-w-md flex-1 items-center"
                  data-testid="disabled-sound-link-box"
                  onMouseEnter={() => setShowSoundLinkPopup(true)}
                  onMouseLeave={() => setShowSoundLinkPopup(false)}
                  onFocus={() => setShowSoundLinkPopup(true)}
                  onBlur={() => setShowSoundLinkPopup(false)}
                >
                  <div
                    aria-disabled="true"
                    tabIndex={0}
                    aria-label="Sound link import currently unavailable"
                    className="flex w-full cursor-not-allowed items-center gap-2 rounded-md border px-3 py-1.5 opacity-45 select-none"
                    style={{
                      backgroundColor: 'var(--neuron-surface)',
                      borderColor: 'var(--neuron-border)',
                      color: 'var(--neuron-muted)',
                    }}
                  >
                    <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <input
                      type="text"
                      disabled
                      readOnly
                      value=""
                      placeholder="paste sound link"
                      aria-label="Paste sound link"
                      className="min-w-0 flex-1 cursor-not-allowed bg-transparent text-xs text-[var(--neuron-muted)] placeholder:opacity-75 focus:outline-none"
                    />
                  </div>

                  <AnimatePresence>
                    {showSoundLinkPopup && (
                      <motion.div
                        role="tooltip"
                        data-testid="sound-link-unavailable-popup"
                        initial={{ opacity: 0, y: -3, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -2, scale: 0.97 }}
                        transition={{ duration: 0.14 }}
                        className="pointer-events-none absolute top-full left-1/2 z-20 mt-2 -translate-x-1/2 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shadow-lg"
                        style={{
                          backgroundColor: 'var(--neuron-bg)',
                          borderColor: 'var(--neuron-border)',
                          color: 'var(--neuron-text)',
                        }}
                      >
                        feature currently unavailable :(
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <a
                  href="https://freesound.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="open-freesound-btn"
                  aria-label="Open Freesound"
                  className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--neuron-surface)',
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-muted)',
                  }}
                >
                  <span>freesound</span>
                  <ExternalLink className="h-3 w-3 opacity-75" aria-hidden="true" />
                </a>
              </div>

              {soundUploadError && (
                <p className="mt-2 text-xs" style={{ color: 'var(--neuron-accent)' }} role="alert">
                  {soundUploadError}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 6: ABOUT */}
        <section
          aria-label="About neuron"
          className="flex flex-col gap-3 border-t pt-6 sm:flex-row sm:items-start sm:gap-8"
          style={{ borderColor: 'var(--neuron-border)' }}
          data-testid="settings-about"
        >
          <span
            className="inline-flex w-28 shrink-0 items-center gap-2 pt-1.5 text-xs font-medium tracking-wide"
            style={{ color: 'var(--neuron-muted)' }}
          >
            <UiEmoji emoji="💫" enabled={uiEmojis} vendor={activeEmojiVendor} />
            <span>about</span>
          </span>

          <div className="flex flex-1 flex-col">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                data-testid="neuron-version"
                className="mr-1.5 text-sm font-medium tracking-tight"
                style={{ color: 'var(--neuron-text)' }}
              >
                neuron 1.1
              </span>

              <button
                type="button"
                data-testid="about-support-btn"
                aria-expanded={aboutPanel === 'support'}
                onClick={() => {
                  setAboutPanel((prev) => (prev === 'support' ? null : 'support'));
                  setLastAboutPanel('support');
                }}
                style={{
                  backgroundColor:
                    aboutPanel === 'support' ? 'var(--neuron-surface)' : 'transparent',
                  borderColor:
                    aboutPanel === 'support'
                      ? 'var(--neuron-accent)'
                      : 'var(--neuron-border)',
                  color:
                    aboutPanel === 'support'
                      ? 'var(--neuron-text)'
                      : 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                support
              </button>

              <button
                type="button"
                data-testid="about-what-btn"
                aria-expanded={aboutPanel === 'what'}
                onClick={() => {
                  setAboutPanel((prev) => (prev === 'what' ? null : 'what'));
                  setLastAboutPanel('what');
                }}
                style={{
                  backgroundColor:
                    aboutPanel === 'what' ? 'var(--neuron-surface)' : 'transparent',
                  borderColor:
                    aboutPanel === 'what'
                      ? 'var(--neuron-accent)'
                      : 'var(--neuron-border)',
                  color:
                    aboutPanel === 'what'
                      ? 'var(--neuron-text)'
                      : 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                what is neuron?
              </button>

              <button
                type="button"
                data-testid="replay-onboarding-btn"
                onClick={onReplayOnboarding}
                style={{
                  backgroundColor: 'transparent',
                  borderColor: 'var(--neuron-border)',
                  color: 'var(--neuron-muted)',
                }}
                className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3.5 py-1.5 text-sm hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>replay onboarding</span>
              </button>
            </div>

            <SmoothCollapse open={aboutPanel !== null}>
              <div className="pt-3">
                {(aboutPanel ?? lastAboutPanel) === 'support' ? (
                      <div
                        key="about-support-content"
                        data-testid="about-support-content"
                        className="w-full rounded-lg border p-4 text-sm leading-relaxed"
                        style={{
                          backgroundColor: 'var(--neuron-surface)',
                          borderColor: 'var(--neuron-border)',
                          color: 'var(--neuron-text)',
                        }}
                      >
                        <div className="flex flex-col gap-3">
                          <p>
                            Neuron is an independent software that is not supported financially by anyone because it has no investors, nor is it owned by some big company. Every time when you donate, the money goes directly to one person (me) for development of the new functionalities and improvements.
                          </p>
                          <p>
                            In addition, however, there is another way you can contribute to the growth of Neuron—just spread the word! Talk to your friends about the software if you know a lot of people who enjoy writing, write about it in your blogs, and write reviews. Thank you!
                          </p>
                          <p>
                            If you have any questions, feedback, or issues, please feel free to contact me here:{' '}
                            <a
                              href="mailto:cidygoesburner@proton.me"
                              className="font-medium underline decoration-[1.5px] underline-offset-4 transition-opacity hover:opacity-80"
                              style={{ color: 'var(--neuron-accent)' }}
                            >
                              cidygoesburner@proton.me
                            </a>
                            . I reply personally to all messages.
                            <br />
                            And if you enjoy using my little project, write to me about it as well and{' '}
                            <a
                              href="https://ko-fi.com/cidynin"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium underline decoration-[1.5px] underline-offset-4 transition-opacity hover:opacity-80"
                              style={{ color: 'var(--neuron-accent)' }}
                            >
                              buy me a coffee
                            </a>{' '}
                            whilst youre at it! :]&lt;3
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div
                        key="about-what-content"
                        data-testid="about-what-content"
                        className="w-full rounded-lg border p-4 text-sm leading-relaxed"
                        style={{
                          backgroundColor: 'var(--neuron-surface)',
                          borderColor: 'var(--neuron-border)',
                          color: 'var(--neuron-text)',
                        }}
                      >
                        <div className="flex flex-col gap-3">
                          <p>
                            Neuron is a simple note-taking tool. You don't need to create an account, and there is no advertising throughout the ui.
                          </p>
                          <p>
                            As Neuron does not store data on any remote server, all data is saved in your browser's local storage. I cannot view any data you enter into Neuron, Its fully yours!
                          </p>
                          <p>
                            You are responsible for storing your notes. If you clear your browser data, change devices, or experience hardware problems, any data saved in Neuron will be lost. I cannot help you restore it, so please back up any important data yourself.
                          </p>
                          <p>
                            This software is provided as is. Although I do our very best to ensure that the app runs smoothly, I cannot guarantee that it is completely bug-free or interruption-free.
                          </p>
                          <p>
                            If you have any questions, feedback, or issues, please feel free to contact me here:{' '}
                            <a
                              href="mailto:cidygoesburner@proton.me"
                              className="font-medium underline decoration-[1.5px] underline-offset-4 transition-opacity hover:opacity-80"
                              style={{ color: 'var(--neuron-accent)' }}
                            >
                              cidygoesburner@proton.me
                            </a>
                            . I reply personally to all messages.
                            <br />
                            And if you enjoy using my little project, write to me about it as well and{' '}
                            <a
                              href="https://ko-fi.com/cidynin"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium underline decoration-[1.5px] underline-offset-4 transition-opacity hover:opacity-80"
                              style={{ color: 'var(--neuron-accent)' }}
                            >
                              buy me a coffee
                            </a>{' '}
                            whilst youre at it! :]&lt;3
                          </p>
                        </div>
                      </div>
                    )}
              </div>
            </SmoothCollapse>
          </div>
        </section>
      </motion.div>

      <NoteEmojiPicker
        open={Boolean(emojiPickerTarget)}
        anchorRect={emojiPickerTarget?.anchorRect ?? null}
        currentIcon={
          emojiPickerTarget
            ? notes.find((n) => n.id === emojiPickerTarget.noteId)?.icon
            : undefined
        }
        emojiVendor={activeEmojiVendor}
        onSelect={(emoji) => {
          if (emojiPickerTarget) {
            onUpdateNoteIcon(emojiPickerTarget.noteId, emoji);
          }
        }}
        onClose={() => setEmojiPickerTarget(null)}
      />
    </motion.nav>
  );
}
