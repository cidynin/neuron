/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { BookOpen, Eye, EyeOff, History, Lock, LockOpen, Search } from 'lucide-react';
import { EditorCanvas } from './components/EditorCanvas';
import { InsightsBar, type AnimatedInsightMetric } from './components/InsightsBar';
import { LibraryView } from './components/LibraryView';
import { MenuView } from './components/MenuView';
import { NeuronStar } from './components/NeuronStar';
import { NoteHistoryPopover } from './components/NoteHistoryPopover';
import { NoteIntroHeader } from './components/NoteIntroHeader';
import { NoteLockModal } from './components/NoteLockModal';
import { OnboardingFlow } from './components/OnboardingFlow';
import { GlobalJewelCrestOverlay } from './components/GlobalJewelCrestOverlay';
import { SpotlightSearchModal } from './components/SpotlightSearchModal';
import { FONT_OPTIONS, getFontById, getPaletteById } from './data/palettes';
import {
  getLineSpacingById,
  getTextSizeById,
  getTextWidthById,
  getUiSizeById,
} from './data/sizing';
import type {
  AppView,
  ColorPalette,
  CustomSoundPack,
  DocumentInsightsPrefs,
  EmojiVendorId,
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
} from './types/neuron';
import { getEmojiVendorById } from './utils/emojiVendor';
import { applyPaletteFavicon } from './utils/favicon';
import { injectFontStylesheet } from './utils/fontLink';
import {
  extractHistoryImageIds,
  extractRevisionImageIds,
  pushNoteHistory,
  recordNoteRevision,
  redoNoteHistory,
  restoreNoteRevision,
  undoNoteHistory,
  type NoteHistoryMap,
  type NoteRevisionMap,
} from './utils/history';
import {
  deleteStoredImage,
  loadStoredImages,
  readImageFileAsStoredImage,
  saveStoredImage,
} from './utils/imageDb';
import {
  extractAlbumBlocksFromContent,
  extractImageReferences,
  insertImageMarkdownAtCaret,
  removeImageReferenceFromContent,
  sanitizeImageAlt,
  serializeAlbumMarkdown,
  type StoredImage,
} from './utils/images';
import {
  createNoteLockCredentials,
  isNoteLocked,
  verifyNotePassword,
} from './utils/noteLock';
import {
  buildExportFilename,
  computeDocumentInsights,
  createNote,
  emptyTrash,
  formatInsightDate,
  getActiveNotes,
  getNoteTitle,
  moveAllActiveToTrash,
  moveNoteToTrash,
  permanentlyDeleteNote,
  renameNoteInList,
  restoreNoteFromTrash,
  toggleNotePin,
  updateNoteContent,
  updateNoteDescriptionInList,
  updateNoteIcon,
  updateNoteTags,
} from './utils/notes';
import { getPageDesignStyle } from './utils/pageDesign';
import {
  deleteCustomSoundPack,
  loadCustomSoundPacks,
  saveCustomSoundPack,
} from './utils/soundDb';
import {
  registerCustomSoundPack,
  registerCustomSoundPacks,
} from './utils/soundEngine';
import {
  loadInitialWorkspace,
  loadNoteRevisions,
  saveActiveNoteId,
  saveCustomDictionary,
  saveCustomFonts,
  saveCustomPalettes,
  saveNoteRevisions,
  saveNotes,
  saveOnboardingCompleted,
  savePreferences,
  shouldShowInitialOnboarding,
} from './utils/storage';
import { matchGlobalShortcut } from './utils/shortcuts';
import { collectAllTagsWithCounts } from './utils/tags';

export default function App() {
  const initial = useMemo(() => loadInitialWorkspace(), []);
  const [notes, setNotes] = useState<Note[]>(initial.notes);
  const [activeNoteId, setActiveNoteId] = useState<string>(initial.activeNoteId);
  const [preferences, setPreferences] = useState<NeuronPreferences>(initial.preferences);
  const [customPalettes, setCustomPalettes] = useState<ColorPalette[]>(
    initial.customPalettes,
  );
  const [customFonts, setCustomFonts] = useState<FontOption[]>(initial.customFonts);
  const [customDictionary, setCustomDictionary] = useState<string[]>(
    initial.customDictionary,
  );
  const [customSounds, setCustomSounds] = useState<CustomSoundPack[]>([]);
  const [historyMap, setHistoryMap] = useState<NoteHistoryMap>({});
  const [revisionsMap, setRevisionsMap] = useState<NoteRevisionMap>(() =>
    loadNoteRevisions(),
  );
  const [images, setImages] = useState<StoredImage[]>([]);
  const [view, setView] = useState<AppView>('editor');
  const [libraryTab, setLibraryTab] = useState<'notes' | 'gallery' | 'trash'>('notes');
  const [unlockedNoteIds, setUnlockedNoteIds] = useState<Set<string>>(() => new Set());
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [spotlightInitialQuery, setSpotlightInitialQuery] = useState('');
  const [noteLockModalOpen, setNoteLockModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() =>
    shouldShowInitialOnboarding(),
  );
  const [historyPopoverAnchor, setHistoryPopoverAnchor] = useState<DOMRect | null>(null);
  const [shortcutsSignal, setShortcutsSignal] = useState<{
    nonce: number;
    mode: 'open' | 'toggle';
  } | null>(null);
  const [editorUnlockPass, setEditorUnlockPass] = useState('');
  const [showEditorUnlockPass, setShowEditorUnlockPass] = useState(false);
  const [editorUnlockError, setEditorUnlockError] = useState<string | null>(null);
  const [editorUnlockBusy, setEditorUnlockBusy] = useState(false);
  const [focusLineRequest, setFocusLineRequest] = useState<{
    noteId: string;
    lineNumber: number;
    nonce: number;
  } | null>(null);
  const imagesReadyRef = useRef(false);
  const imagesRef = useRef<StoredImage[]>(images);
  imagesRef.current = images;
  const notesRef = useRef<Note[]>(notes);
  notesRef.current = notes;
  const historyMapRef = useRef<NoteHistoryMap>(historyMap);
  historyMapRef.current = historyMap;
  const revisionsMapRef = useRef<NoteRevisionMap>(revisionsMap);
  revisionsMapRef.current = revisionsMap;

  const activeNotes = useMemo(() => getActiveNotes(notes), [notes]);

  const activeNote = useMemo(
    () => activeNotes.find((n) => n.id === activeNoteId) ?? activeNotes[0],
    [activeNotes, activeNoteId],
  );
  const activeNoteIdRef = useRef<string>(activeNote?.id ?? activeNoteId);
  activeNoteIdRef.current = activeNote?.id ?? activeNoteId;

  const activePalette = useMemo(
    () => getPaletteById(preferences.palette, customPalettes),
    [preferences.palette, customPalettes],
  );

  const allAvailableFonts = useMemo(
    () => [...FONT_OPTIONS, ...customFonts],
    [customFonts],
  );

  const activeFont = useMemo(
    () => getFontById(preferences.font, customFonts),
    [preferences.font, customFonts],
  );

  const activeEmojiVendor = useMemo(
    () => getEmojiVendorById(preferences.emojiVendor),
    [preferences.emojiVendor],
  );

  const activeUiSize = useMemo(
    () => getUiSizeById(preferences.uiSize),
    [preferences.uiSize],
  );

  const activeTextSize = useMemo(
    () => getTextSizeById(preferences.textSize),
    [preferences.textSize],
  );

  const activeLineSpacing = useMemo(
    () => getLineSpacingById(preferences.lineSpacing),
    [preferences.lineSpacing],
  );

  const activeTextWidth = useMemo(
    () => getTextWidthById(preferences.textWidth),
    [preferences.textWidth],
  );

  // Ensure any persisted custom Google Fonts stylesheets are injected into head
  useEffect(() => {
    customFonts.forEach((font) => injectFontStylesheet(font));
  }, [customFonts]);

  // Load persisted custom sound packs from IndexedDB & decode into WebAudio cache
  useEffect(() => {
    let active = true;
    void loadCustomSoundPacks().then((loaded) => {
      if (!active) return;
      setCustomSounds(loaded);
      registerCustomSoundPacks(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    registerCustomSoundPacks(customSounds);
  }, [customSounds]);

  // Load persisted gallery images from IndexedDB and reconcile against notes
  useEffect(() => {
    let active = true;
    void loadStoredImages().then((loaded) => {
      if (!active) return;
      imagesReadyRef.current = true;
      setImages(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  // Automatically prune orphaned images from Gallery & IndexedDB ONLY once zero notes
  // AND zero undo/redo history entries reference them (debounced so typing stays fast)
  useEffect(() => {
    if (!imagesReadyRef.current || imagesRef.current.length === 0) return;
    const timer = window.setTimeout(() => {
      if (imagesRef.current.length === 0) return;
      const usedIds = new Set<string>();
      for (const note of notes) {
        for (const ref of extractImageReferences(note.content)) {
          usedIds.add(ref.id);
        }
      }
      const historyIds = extractHistoryImageIds(historyMap);
      for (const hid of historyIds) {
        usedIds.add(hid);
      }
      const revisionIds = extractRevisionImageIds(revisionsMap);
      for (const rid of revisionIds) {
        usedIds.add(rid);
      }
      setImages((prev) => {
        const orphaned = prev.filter((img) => !usedIds.has(img.id));
        if (orphaned.length === 0) return prev;
        for (const dead of orphaned) {
          void deleteStoredImage(dead.id);
        }
        return prev.filter((img) => usedIds.has(img.id));
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [notes, historyMap, revisionsMap]);

  // Sync OS-wide font, pointer skin, independent UI/editor sizes, line spacing, and palette CSS variables
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--neuron-bg', activePalette.bg);
    root.style.setProperty('--neuron-surface', activePalette.surface);
    root.style.setProperty('--neuron-text', activePalette.text);
    root.style.setProperty('--neuron-muted', activePalette.muted);
    root.style.setProperty('--neuron-accent', activePalette.accent);
    root.style.setProperty('--neuron-jewel', activePalette.jewel);
    root.style.setProperty('--neuron-star', activePalette.star);
    root.style.setProperty('--neuron-border', activePalette.border);
    root.style.setProperty('--neuron-selection', activePalette.selection);
    root.style.setProperty(
      '--neuron-font',
      preferences.dyslexicMode
        ? "'OpenDyslexicRegular', 'Lexend', system-ui, sans-serif"
        : activeFont.cssFamily,
    );
    root.style.fontSize = `${activeUiSize.rootFontPx}px`;
    root.style.setProperty(
      '--neuron-editor-size',
      preferences.dyslexicMode
        ? activeTextSize.dyslexicCssFontSize
        : activeTextSize.cssFontSize,
    );
    root.style.setProperty(
      '--neuron-line-height',
      String(
        preferences.dyslexicMode
          ? activeLineSpacing.dyslexicLineHeight
          : activeLineSpacing.lineHeight,
      ),
    );
    root.dataset.scrollbar = preferences.scrollbarStyle;
    applyPaletteFavicon(activePalette);
  }, [
    activePalette,
    activeFont,
    activeUiSize,
    activeTextSize,
    activeLineSpacing,
    preferences.dyslexicMode,
    preferences.scrollbarStyle,
  ]);

  useEffect(() => {
    setEditorUnlockPass('');
    setShowEditorUnlockPass(false);
    setEditorUnlockError(null);
    setNoteLockModalOpen(false);
    setHistoryPopoverAnchor(null);
  }, [activeNote?.id]);

  useEffect(() => {
    if (view !== 'editor') {
      setHistoryPopoverAnchor(null);
    }
  }, [view]);

  // Persist workspace state + debounced notes saving + silent flush on unload/tab hide
  const latestStateRef = useRef({
    notes,
    activeNoteId: activeNote?.id ?? activeNoteId,
    preferences,
    customPalettes,
    customFonts,
    customDictionary,
    revisionsMap,
  });
  latestStateRef.current = {
    notes,
    activeNoteId: activeNote?.id ?? activeNoteId,
    preferences,
    customPalettes,
    customFonts,
    customDictionary,
    revisionsMap,
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveNotes(notes);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [notes]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveNoteRevisions(revisionsMap);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [revisionsMap]);

  useEffect(() => {
    if (activeNote) {
      saveActiveNoteId(activeNote.id);
    }
  }, [activeNote]);

  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    saveCustomPalettes(customPalettes);
  }, [customPalettes]);

  useEffect(() => {
    saveCustomFonts(customFonts);
  }, [customFonts]);

  useEffect(() => {
    saveCustomDictionary(customDictionary);
  }, [customDictionary]);

  useEffect(() => {
    const flushSilentAutosave = () => {
      const snap = latestStateRef.current;
      saveNotes(snap.notes);
      saveActiveNoteId(snap.activeNoteId);
      savePreferences(snap.preferences);
      saveCustomPalettes(snap.customPalettes);
      saveCustomFonts(snap.customFonts);
      saveCustomDictionary(snap.customDictionary);
      saveNoteRevisions(snap.revisionsMap);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushSilentAutosave();
      }
    };
    window.addEventListener('beforeunload', flushSilentAutosave);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('beforeunload', flushSilentAutosave);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const handleToggleMenu = useCallback(() => {
    setView((prev) => (prev === 'editor' ? 'menu' : 'editor'));
  }, []);

  const handleNewNote = useCallback(() => {
    const fresh = createNote('');
    setNotes((prev) => [fresh, ...prev]);
    setActiveNoteId(fresh.id);
    setUnlockedNoteIds((prev) => (prev.size > 0 ? new Set() : prev));
    setView('editor');
  }, []);

  // Global keyboard shortcuts: menu toggle, library toggle, new note, Spotlight search, shortcuts help, Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;

      const hasOtherDialog = Boolean(
        document.querySelector('[role="dialog"]:not([data-testid="spotlight-search-modal"])'),
      );

      if (e.key === 'Escape') {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-testid^="table-box-"], [data-testid^="box-cell-"]')) {
          return;
        }
        if (noteLockModalOpen) {
          e.preventDefault();
          setNoteLockModalOpen(false);
          return;
        }
        if (spotlightOpen || hasOtherDialog) {
          return;
        }
        e.preventDefault();
        handleToggleMenu();
        return;
      }

      if (noteLockModalOpen || hasOtherDialog) return;

      const action = matchGlobalShortcut(e);
      if (!action) return;

      if (spotlightOpen && action !== 'toggle-search') {
        return;
      }

      e.preventDefault();
      if (action === 'toggle-search') {
        setSpotlightOpen((prev) => !prev);
      } else if (action === 'toggle-menu') {
        setView((prev) => (prev === 'menu' ? 'editor' : 'menu'));
      } else if (action === 'toggle-library') {
        setView((prev) => {
          if (prev === 'library') return 'editor';
          setLibraryTab('notes');
          return 'library';
        });
      } else if (action === 'new-note') {
        handleNewNote();
      } else if (action === 'toggle-shortcuts-help') {
        const nonce = Date.now() + Math.random();
        if (view === 'menu') {
          setShortcutsSignal({ nonce, mode: 'toggle' });
        } else {
          setShortcutsSignal({ nonce, mode: 'open' });
          setView('menu');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNewNote, handleToggleMenu, noteLockModalOpen, spotlightOpen, view]);

  const recordHistoryAndSetContent = useCallback(
    (
      noteId: string,
      prevContent: string,
      nextContent: string,
      options: { discrete?: boolean; coalesceKey?: string } = {},
    ) => {
      if (prevContent === nextContent) return;
      const target = notesRef.current.find((n) => n.id === noteId);
      setHistoryMap((prev) => ({
        ...prev,
        [noteId]: pushNoteHistory(prev[noteId], prevContent, nextContent, {
          discrete: options.discrete,
          coalesceKey: options.coalesceKey,
        }),
      }));
      setRevisionsMap((prev) => ({
        ...prev,
        [noteId]: recordNoteRevision(
          prev[noteId],
          {
            content: nextContent,
            title: target?.title,
            description: target?.description,
            icon: target?.icon,
            tags: target?.tags,
          },
          {
            discrete: options.discrete,
            coalesceKey: options.coalesceKey,
            initialSnapshot: target
              ? {
                  content: prevContent,
                  title: target.title,
                  description: target.description,
                  icon: target.icon,
                  tags: target.tags,
                  timestamp: target.updatedAt,
                }
              : undefined,
          },
        ),
      }));
      setNotes((prev) => updateNoteContent(prev, noteId, nextContent));
    },
    [],
  );

  const handleNoteChange = useCallback(
    (
      nextContent: string,
      options: { discrete?: boolean; coalesceKey?: string } = {},
    ) => {
      const targetId = activeNoteIdRef.current;
      const target = notesRef.current.find((n) => n.id === targetId && !n.deletedAt);
      if (!target) return;
      recordHistoryAndSetContent(
        target.id,
        target.content,
        nextContent,
        options,
      );
    },
    [recordHistoryAndSetContent],
  );

  const handleUndo = useCallback((): string | null => {
    if (!activeNote) return null;
    const res = undoNoteHistory(historyMapRef.current[activeNote.id], activeNote.content);
    if (!res.didUndo) return null;
    setHistoryMap((prev) => ({
      ...prev,
      [activeNote.id]: res.nextStack,
    }));
    setNotes((prev) => updateNoteContent(prev, activeNote.id, res.nextContent));
    return res.nextContent;
  }, [activeNote]);

  const handleRedo = useCallback((): string | null => {
    if (!activeNote) return null;
    const res = redoNoteHistory(historyMapRef.current[activeNote.id], activeNote.content);
    if (!res.didRedo) return null;
    setHistoryMap((prev) => ({
      ...prev,
      [activeNote.id]: res.nextStack,
    }));
    setNotes((prev) => updateNoteContent(prev, activeNote.id, res.nextContent));
    return res.nextContent;
  }, [activeNote]);

  const handleSelectNote = useCallback((noteId: string, lineNumber?: number) => {
    if (noteId !== activeNoteIdRef.current) {
      setUnlockedNoteIds((prev) => (prev.size > 0 ? new Set() : prev));
    }
    setActiveNoteId(noteId);
    setView('editor');
    if (lineNumber !== undefined) {
      setFocusLineRequest({ noteId, lineNumber, nonce: Date.now() });
    }
  }, []);

  const handleImportNote = useCallback((content: string) => {
    const imported = createNote(content);
    setNotes((prev) => [imported, ...prev]);
    setActiveNoteId(imported.id);
    setUnlockedNoteIds((prev) => (prev.size > 0 ? new Set() : prev));
    setView('editor');
  }, []);

  const handleExportNote = useCallback((note: Note) => {
    const blob = new Blob([note.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = buildExportFilename(note.content, note.title);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, []);

  const handleRenameNote = useCallback((noteId: string, nextTitle: string) => {
    const target = notesRef.current.find((n) => n.id === noteId);
    const trimmed = nextTitle.trim();
    const cleanedTitle = trimmed.length > 0 ? trimmed : undefined;
    if (target && (target.title ?? '') !== (cleanedTitle ?? '')) {
      setRevisionsMap((prev) => ({
        ...prev,
        [noteId]: recordNoteRevision(
          prev[noteId],
          {
            content: target.content,
            title: cleanedTitle,
            description: target.description,
            icon: target.icon,
            tags: target.tags,
          },
          {
            discrete: true,
            initialSnapshot: {
              content: target.content,
              title: target.title,
              description: target.description,
              icon: target.icon,
              tags: target.tags,
              timestamp: target.updatedAt,
            },
          },
        ),
      }));
    }
    setNotes((prev) => renameNoteInList(prev, noteId, nextTitle));
  }, []);

  const handleIntroTitleChange = useCallback((noteId: string, nextTitle: string) => {
    const target = notesRef.current.find((n) => n.id === noteId);
    const rawTitle = nextTitle.length > 0 ? nextTitle : undefined;
    if (target && (target.title ?? '') !== (rawTitle ?? '')) {
      setRevisionsMap((prev) => ({
        ...prev,
        [noteId]: recordNoteRevision(
          prev[noteId],
          {
            content: target.content,
            title: rawTitle,
            description: target.description,
            icon: target.icon,
            tags: target.tags,
          },
          {
            coalesceKey: 'intro-title',
            initialSnapshot: {
              content: target.content,
              title: target.title,
              description: target.description,
              icon: target.icon,
              tags: target.tags,
              timestamp: target.updatedAt,
            },
          },
        ),
      }));
    }
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId
          ? {
              ...n,
              title: rawTitle,
              updatedAt: Date.now(),
            }
          : n,
      ),
    );
  }, []);

  const handleIntroDescriptionChange = useCallback((noteId: string, nextDescription: string) => {
    const target = notesRef.current.find((n) => n.id === noteId);
    const rawDesc = nextDescription.length > 0 ? nextDescription : undefined;
    if (target && (target.description ?? '') !== (rawDesc ?? '')) {
      setRevisionsMap((prev) => ({
        ...prev,
        [noteId]: recordNoteRevision(
          prev[noteId],
          {
            content: target.content,
            title: target.title,
            description: rawDesc,
            icon: target.icon,
            tags: target.tags,
          },
          {
            coalesceKey: 'intro-description',
            initialSnapshot: {
              content: target.content,
              title: target.title,
              description: target.description,
              icon: target.icon,
              tags: target.tags,
              timestamp: target.updatedAt,
            },
          },
        ),
      }));
    }
    setNotes((prev) => updateNoteDescriptionInList(prev, noteId, nextDescription));
  }, []);

  const handleDeleteNote = useCallback(
    (noteId: string) => {
      const prevActive = activeNoteIdRef.current;
      setNotes((prev) => {
        const result = moveNoteToTrash(prev, noteId, prevActive);
        if (result.activeNoteId !== prevActive) {
          setUnlockedNoteIds((u) => (u.size > 0 ? new Set() : u));
        }
        setActiveNoteId(result.activeNoteId);
        return result.notes;
      });
    },
    [],
  );

  const handleClearAllNotes = useCallback(() => {
    setNotes((prev) => {
      const result = moveAllActiveToTrash(prev);
      setActiveNoteId(result.activeNoteId);
      return result.notes;
    });
  }, []);

  const handleRestoreNote = useCallback((noteId: string) => {
    setNotes((prev) => restoreNoteFromTrash(prev, noteId));
  }, []);

  const handlePermanentDeleteNote = useCallback((noteId: string) => {
    setNotes((prev) => permanentlyDeleteNote(prev, noteId));
  }, []);

  const handleEmptyTrash = useCallback(() => {
    setNotes((prev) => emptyTrash(prev));
  }, []);

  const handleTogglePin = useCallback((noteId: string) => {
    setNotes((prev) => toggleNotePin(prev, noteId));
  }, []);

  const handleUpdateNoteIcon = useCallback((noteId: string, icon?: string) => {
    const target = notesRef.current.find((n) => n.id === noteId);
    const cleanIcon = icon?.trim() || undefined;
    if (target && (target.icon ?? '') !== (cleanIcon ?? '')) {
      setRevisionsMap((prev) => ({
        ...prev,
        [noteId]: recordNoteRevision(
          prev[noteId],
          {
            content: target.content,
            title: target.title,
            description: target.description,
            icon: cleanIcon,
            tags: target.tags,
          },
          {
            discrete: true,
            initialSnapshot: {
              content: target.content,
              title: target.title,
              description: target.description,
              icon: target.icon,
              tags: target.tags,
              timestamp: target.updatedAt,
            },
          },
        ),
      }));
    }
    setNotes((prev) => updateNoteIcon(prev, noteId, icon));
  }, []);

  const handleUpdateNoteTags = useCallback((noteId: string, nextTags: string[]) => {
    const target = notesRef.current.find((n) => n.id === noteId);
    if (target) {
      setRevisionsMap((prev) => ({
        ...prev,
        [noteId]: recordNoteRevision(
          prev[noteId],
          {
            content: target.content,
            title: target.title,
            description: target.description,
            icon: target.icon,
            tags: nextTags.length > 0 ? nextTags : undefined,
          },
          {
            discrete: true,
            initialSnapshot: {
              content: target.content,
              title: target.title,
              description: target.description,
              icon: target.icon,
              tags: target.tags,
              timestamp: target.updatedAt,
            },
          },
        ),
      }));
    }
    setNotes((prev) => updateNoteTags(prev, noteId, nextTags));
  }, []);

  const handleRestoreRevision = useCallback(
    (revisionId: string) => {
      if (!activeNote) return;
      const res = restoreNoteRevision(
        revisionsMapRef.current[activeNote.id],
        {
          content: activeNote.content,
          title: activeNote.title,
          description: activeNote.description,
          icon: activeNote.icon,
          tags: activeNote.tags,
        },
        revisionId,
      );
      if (!res.restored) return;
      const restored = res.restored;
      setRevisionsMap((prev) => ({
        ...prev,
        [activeNote.id]: res.nextRevisions,
      }));
      setHistoryMap((prev) => ({
        ...prev,
        [activeNote.id]: pushNoteHistory(
          prev[activeNote.id],
          activeNote.content,
          restored.content,
          { discrete: true },
        ),
      }));
      setNotes((prev) =>
        prev.map((n) =>
          n.id === activeNote.id
            ? {
                ...n,
                content: restored.content,
                title: restored.title,
                description: restored.description,
                icon: restored.icon,
                tags: restored.tags ? [...restored.tags] : undefined,
                updatedAt: Date.now(),
              }
            : n,
        ),
      );
    },
    [activeNote],
  );

  const handleChangeFont = useCallback((font: FontId) => {
    setPreferences((prev) => ({ ...prev, font }));
  }, []);

  const handleAddCustomFont = useCallback((font: FontOption) => {
    injectFontStylesheet(font);
    setCustomFonts((prev) => {
      const deduped = prev.filter((f) => f.id !== font.id);
      return [...deduped, font];
    });
    setPreferences((prev) => ({ ...prev, font: font.id }));
  }, []);

  const handleRemoveCustomFont = useCallback((fontId: FontId) => {
    setCustomFonts((prev) => prev.filter((f) => f.id !== fontId));
    setPreferences((prev) =>
      prev.font === fontId ? { ...prev, font: 'sans' } : prev,
    );
  }, []);

  const handleChangeSound = useCallback((sound: SoundId) => {
    setPreferences((prev) => ({ ...prev, sound }));
  }, []);

  const handleAddCustomSound = useCallback((pack: CustomSoundPack) => {
    registerCustomSoundPack(pack);
    void saveCustomSoundPack(pack);
    setCustomSounds((prev) => {
      const deduped = prev.filter((s) => s.id !== pack.id);
      return [...deduped, pack];
    });
    setPreferences((prev) => ({ ...prev, sound: pack.id }));
  }, []);

  const handleRemoveCustomSound = useCallback((soundId: SoundId) => {
    void deleteCustomSoundPack(soundId);
    setCustomSounds((prev) => prev.filter((s) => s.id !== soundId));
    setPreferences((prev) =>
      prev.sound === soundId ? { ...prev, sound: 'thock' } : prev,
    );
  }, []);

  const handleChangeSoundVolume = useCallback((soundVolume: SoundVolume) => {
    setPreferences((prev) => ({ ...prev, soundVolume }));
  }, []);

  const handleChangePalette = useCallback((palette: PaletteId) => {
    setPreferences((prev) => ({ ...prev, palette }));
  }, []);

  const handleChangeUiSize = useCallback((uiSize: UiSize) => {
    setPreferences((prev) => ({ ...prev, uiSize }));
  }, []);

  const handleChangeTextSize = useCallback((textSize: TextSize) => {
    setPreferences((prev) => ({ ...prev, textSize }));
  }, []);

  const handleChangeLineSpacing = useCallback((lineSpacing: LineSpacing) => {
    setPreferences((prev) => ({ ...prev, lineSpacing }));
  }, []);

  const handleChangeTextWidth = useCallback((textWidth: TextWidth) => {
    setPreferences((prev) => ({ ...prev, textWidth }));
  }, []);

  const handleAddCustomPalette = useCallback((palette: ColorPalette) => {
    setCustomPalettes((prev) => {
      const deduped = prev.filter(
        (p) =>
          p.name !== palette.name ||
          (p.sourceUrl && p.sourceUrl !== palette.sourceUrl),
      );
      return [...deduped, palette];
    });
    setPreferences((prev) => ({ ...prev, palette: palette.id }));
  }, []);

  const handleRemoveCustomPalette = useCallback((paletteId: PaletteId) => {
    setCustomPalettes((prev) => prev.filter((p) => p.id !== paletteId));
    setPreferences((prev) =>
      prev.palette === paletteId ? { ...prev, palette: 'noir' } : prev,
    );
  }, []);

  const handleToggleDyslexicMode = useCallback(() => {
    setPreferences((prev) => ({ ...prev, dyslexicMode: !prev.dyslexicMode }));
  }, []);

  const handleToggleSpellcheck = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      spellcheckEnabled: !prev.spellcheckEnabled,
    }));
  }, []);

  const handleChangeScrollbarStyle = useCallback((scrollbarStyle: ScrollbarStyle) => {
    setPreferences((prev) => ({ ...prev, scrollbarStyle }));
  }, []);

  const handleChangePageDesign = useCallback((pageDesign: PageDesignPattern) => {
    setPreferences((prev) => ({ ...prev, pageDesign }));
  }, []);

  const handleChangePageDesignSize = useCallback((pageDesignSize: PageDesignSize) => {
    setPreferences((prev) => ({ ...prev, pageDesignSize }));
  }, []);

  const handleChangeTimeFormat = useCallback((timeFormat: TimeFormat) => {
    setPreferences((prev) => ({ ...prev, timeFormat }));
  }, []);

  const handleToggleShowBrandWord = useCallback(() => {
    setPreferences((prev) => ({ ...prev, showBrandWord: !prev.showBrandWord }));
  }, []);

  const handleToggleShowSearchButton = useCallback(() => {
    setPreferences((prev) => ({ ...prev, showSearchButton: !prev.showSearchButton }));
  }, []);

  const handleToggleShowLockButton = useCallback(() => {
    setPreferences((prev) => ({ ...prev, showLockButton: !prev.showLockButton }));
  }, []);

  const handleToggleShowHistoryButton = useCallback(() => {
    setPreferences((prev) => ({ ...prev, showHistoryButton: !prev.showHistoryButton }));
  }, []);

  const handleToggleShowReaderButton = useCallback(() => {
    setPreferences((prev) => ({ ...prev, showReaderButton: !prev.showReaderButton }));
  }, []);

  const handleToggleShowNoteIntro = useCallback(() => {
    setPreferences((prev) => ({ ...prev, showNoteIntro: !prev.showNoteIntro }));
  }, []);

  const handleToggleReaderMode = useCallback(() => {
    setHistoryPopoverAnchor(null);
    setPreferences((prev) => ({ ...prev, readerMode: !prev.readerMode }));
  }, []);

  const handleToggleAutocorrect = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      autocorrectEnabled: !prev.autocorrectEnabled,
    }));
  }, []);

  const handleToggleBoxShortcut = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      boxShortcutEnabled: !prev.boxShortcutEnabled,
    }));
  }, []);

  const handleTogglePixelShortcut = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      pixelShortcutEnabled: !prev.pixelShortcutEnabled,
    }));
  }, []);

  const handleToggleLatexEnabled = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      latexEnabled: !prev.latexEnabled,
    }));
  }, []);

  const handleToggleHarperGrammar = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      harperGrammarEnabled: !prev.harperGrammarEnabled,
    }));
  }, []);

  const handleChangeHarperDialect = useCallback((harperDialect: HarperDialectId) => {
    setPreferences((prev) => ({ ...prev, harperDialect }));
  }, []);

  const handleSetHarperRuleEnabled = useCallback((ruleKey: string, enabled: boolean) => {
    setPreferences((prev) => ({
      ...prev,
      harperLintConfig: {
        ...prev.harperLintConfig,
        [ruleKey]: enabled,
      },
    }));
  }, []);

  const handleResetHarperRules = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      harperLintConfig: {},
    }));
  }, []);

  const handleChangePixelCanvasSize = useCallback((pixelCanvasSize: PixelCanvasSize) => {
    setPreferences((prev) => ({ ...prev, pixelCanvasSize }));
  }, []);

  const allNoteTags = useMemo(
    () => collectAllTagsWithCounts(notes, unlockedNoteIds).map((t) => t.tag),
    [notes, unlockedNoteIds],
  );

  const editorExternalTags = useMemo(() => {
    const activeId = activeNote?.id;
    const otherTags = collectAllTagsWithCounts(
      notes.filter((n) => n.id !== activeId),
      unlockedNoteIds,
    ).map((t) => t.tag);
    const seen = new Map<string, string>();
    for (const t of activeNote?.tags ?? []) {
      const k = t.trim().toLowerCase();
      if (k && !seen.has(k)) seen.set(k, t.trim());
    }
    for (const t of otherTags) {
      const k = t.trim().toLowerCase();
      if (k && !seen.has(k)) seen.set(k, t.trim());
    }
    return Array.from(seen.values());
  }, [activeNote?.id, activeNote?.tags, notes, unlockedNoteIds]);

  const handleSearchTag = useCallback((tag: string) => {
    const clean = tag.trim();
    setSpotlightInitialQuery(clean ? `#${clean}` : '#');
    setSpotlightOpen(true);
  }, []);

  const handleLockNote = useCallback(async (noteId: string, password: string) => {
    const { passwordHash, passwordSalt } = await createNoteLockCredentials(password);
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId
          ? { ...n, passwordHash, passwordSalt, updatedAt: Date.now() }
          : n,
      ),
    );
    setUnlockedNoteIds((prev) => {
      const next = new Set(prev);
      next.add(noteId);
      return next;
    });
  }, []);

  const handleUnlockNote = useCallback(
    async (noteId: string, password: string): Promise<boolean> => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return false;
      const ok = await verifyNotePassword(target, password);
      if (!ok) return false;
      setUnlockedNoteIds((prev) => {
        const next = new Set(prev);
        next.add(noteId);
        return next;
      });
      return true;
    },
    [notes],
  );

  const handleRemoveNoteLock = useCallback(
    async (noteId: string, currentPassword: string): Promise<boolean> => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return false;
      const ok = await verifyNotePassword(target, currentPassword);
      if (!ok) return false;
      setNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? { ...n, passwordHash: undefined, passwordSalt: undefined, updatedAt: Date.now() }
            : n,
        ),
      );
      return true;
    },
    [notes],
  );

  const handleRelockNote = useCallback((noteId: string) => {
    setUnlockedNoteIds((prev) => {
      if (!prev.has(noteId)) return prev;
      const next = new Set(prev);
      next.delete(noteId);
      return next;
    });
  }, []);

  const handleToggleInsight = useCallback((key: keyof DocumentInsightsPrefs) => {
    setPreferences((prev) => ({
      ...prev,
      insights: {
        ...prev.insights,
        [key]: !prev.insights[key],
      },
    }));
  }, []);

  const handleAddCustomWord = useCallback((word: string) => {
    const clean = word.trim().toLowerCase();
    if (!clean) return;
    setCustomDictionary((prev) =>
      prev.includes(clean) ? prev : [...prev, clean],
    );
  }, []);

  const handleRemoveCustomWord = useCallback((word: string) => {
    setCustomDictionary((prev) => prev.filter((w) => w !== word));
  }, []);

  const handleChangeEmojiVendor = useCallback((emojiVendor: EmojiVendorId) => {
    setPreferences((prev) => ({ ...prev, emojiVendor }));
  }, []);

  const handleToggleUiEmojis = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      uiEmojisEnabled: !prev.uiEmojisEnabled,
    }));
  }, []);

  const handleChangeUserName = useCallback((userName: string) => {
    setPreferences((prev) => ({
      ...prev,
      userName: userName.slice(0, 64),
    }));
  }, []);

  const handleReplayOnboarding = useCallback(() => {
    setView('editor');
    setOnboardingOpen(true);
  }, []);

  const handleCompleteOnboarding = useCallback(() => {
    saveOnboardingCompleted(true);
    setOnboardingOpen(false);
  }, []);

  const handleUploadImages = useCallback(
    async (
      files: FileList | File[],
      options: { insertInNote?: boolean; caret?: number } = {},
    ): Promise<StoredImage[]> => {
      const fileArray = Array.from(files).filter(
        (file) =>
          file.type.startsWith('image/') ||
          /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(file.name),
      );
      if (fileArray.length === 0) return [];

      const uploaded: StoredImage[] = [];
      for (const file of fileArray) {
        try {
          const stored = await readImageFileAsStoredImage(file);
          await saveStoredImage(stored);
          uploaded.push(stored);
        } catch {
          // Skip unreadable image file gracefully
        }
      }
      if (uploaded.length === 0) return [];

      setImages((prev) => [...uploaded.reverse(), ...prev]);

      if (options.insertInNote !== false && activeNote) {
        let nextContent = activeNote.content;
        let cursor =
          options.caret !== undefined
            ? Math.min(options.caret, nextContent.length)
            : nextContent.length;
        for (const img of uploaded) {
          const res = insertImageMarkdownAtCaret(
            nextContent,
            cursor,
            img.name,
            img.id,
          );
          nextContent = res.text;
          cursor = res.caret;
        }
        recordHistoryAndSetContent(activeNote.id, activeNote.content, nextContent, {
          discrete: true,
        });
      }
      return uploaded;
    },
    [activeNote, recordHistoryAndSetContent],
  );

  const handleRenameImage = useCallback((imageId: string, nextName: string) => {
    const safeAlt = sanitizeImageAlt(nextName);
    setImages((prev) =>
      prev.map((img) => {
        if (img.id !== imageId) return img;
        const updated = { ...img, name: nextName.trim() || 'image' };
        void saveStoredImage(updated);
        return updated;
      }),
    );
    const escapedId = imageId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`!\\[[^\\]\\n]*\\]\\(neuron-img://${escapedId}\\)`, 'g');
    setNotes((prev) =>
      prev.map((note) => {
        if (!regex.test(note.content)) return note;
        regex.lastIndex = 0;
        const nextContent = note.content.replace(
          regex,
          `![${safeAlt}](neuron-img://${imageId})`,
        );
        setHistoryMap((hPrev) => ({
          ...hPrev,
          [note.id]: pushNoteHistory(hPrev[note.id], note.content, nextContent, {
            discrete: true,
          }),
        }));
        return {
          ...note,
          content: nextContent,
          updatedAt: Date.now(),
        };
      }),
    );
  }, []);

  const handleRemoveImageFromActiveNote = useCallback(
    (imageId: string) => {
      if (!activeNote) return;
      const nextContent = removeImageReferenceFromContent(activeNote.content, imageId);
      recordHistoryAndSetContent(activeNote.id, activeNote.content, nextContent, {
        discrete: true,
      });
    },
    [activeNote, recordHistoryAndSetContent],
  );

  const handleInsertImageToActiveNote = useCallback(
    (image: StoredImage) => {
      if (activeNote) {
        const res = insertImageMarkdownAtCaret(
          activeNote.content,
          activeNote.content.length,
          image.name,
          image.id,
        );
        recordHistoryAndSetContent(activeNote.id, activeNote.content, res.text, {
          discrete: true,
        });
      }
      setView('editor');
    },
    [activeNote, recordHistoryAndSetContent],
  );

  const handleDeleteImage = useCallback((imageId: string) => {
    setImages((prev) => prev.filter((img) => img.id !== imageId));
    void deleteStoredImage(imageId);
    setNotes((prev) =>
      prev.map((note) => {
        const cleaned = removeImageReferenceFromContent(note.content, imageId);
        if (cleaned === note.content) return note;
        return {
          ...note,
          content: cleaned,
          updatedAt: Date.now(),
        };
      }),
    );
  }, []);

  const handleUpdateImage = useCallback((updated: StoredImage) => {
    setImages((prev) => prev.map((img) => (img.id === updated.id ? updated : img)));
    void saveStoredImage(updated);
  }, []);

  const handleUpdateAlbumInNotes = useCallback(
    (prevImageIds: string[], nextItems: { imageId: string; alt: string }[]) => {
      const prevKey = prevImageIds.join('|');
      if (!prevKey) return;
      const replacementText = serializeAlbumMarkdown(nextItems);
      setNotes((prev) =>
        prev.map((note) => {
          const albumBlocks = extractAlbumBlocksFromContent(note.content);
          const matches = albumBlocks.filter(
            (ab) => ab.items.map((it) => it.imageId).join('|') === prevKey,
          );
          if (matches.length === 0) return note;
          const lines = note.content.split('\n');
          for (let idx = matches.length - 1; idx >= 0; idx--) {
            const m = matches[idx];
            const span = m.endLineIndex - m.startLineIndex + 1;
            if (replacementText) {
              lines.splice(m.startLineIndex, span, ...replacementText.split('\n'));
            } else {
              lines.splice(m.startLineIndex, span);
            }
          }
          const nextContent = lines
            .join('\n')
            .replace(/^\n+/, '')
            .replace(/\n{3,}/g, '\n\n');
          if (nextContent === note.content) return note;
          setHistoryMap((hPrev) => ({
            ...hPrev,
            [note.id]: pushNoteHistory(hPrev[note.id], note.content, nextContent, {
              discrete: true,
            }),
          }));
          return {
            ...note,
            content: nextContent,
            updatedAt: Date.now(),
          };
        }),
      );
    },
    [],
  );

  const handleInsertAlbumToActiveNote = useCallback(
    (albumImages: StoredImage[]) => {
      if (activeNote && albumImages.length > 0) {
        const block = serializeAlbumMarkdown(
          albumImages.map((img) => ({ imageId: img.id, alt: img.name })),
        );
        const before = activeNote.content;
        const prefix = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
        const nextContent = `${before}${prefix}${block}\n`;
        recordHistoryAndSetContent(activeNote.id, before, nextContent, {
          discrete: true,
        });
      }
      setView('editor');
    },
    [activeNote, recordHistoryAndSetContent],
  );

  const isActiveNoteLockedAndClosed = Boolean(
    activeNote && isNoteLocked(activeNote) && !unlockedNoteIds.has(activeNote.id),
  );

  const insights = useMemo(
    () =>
      activeNote && !isActiveNoteLockedAndClosed
        ? computeDocumentInsights(activeNote.content)
        : computeDocumentInsights(''),
    [activeNote, isActiveNoteLockedAndClosed],
  );

  const hasAnyMetricInsightEnabled =
    preferences.insights.wordCount ||
    preferences.insights.characterCount ||
    preferences.insights.readingCount ||
    preferences.insights.readingTime;

  const showMetricInsights = Boolean(
    view === 'editor' &&
      !preferences.readerMode &&
      !isActiveNoteLockedAndClosed &&
      hasAnyMetricInsightEnabled &&
      (insights.wordCount > 0 || insights.characterCount > 0),
  );

  const insightItems: AnimatedInsightMetric[] = [];
  if (showMetricInsights) {
    if (preferences.insights.wordCount) {
      insightItems.push({
        key: 'words',
        testId: 'word-count',
        value: insights.wordCount,
        suffix: insights.wordCount === 1 ? 'word' : 'words',
      });
    }
    if (preferences.insights.characterCount) {
      insightItems.push({
        key: 'chars',
        testId: 'insight-character-count',
        value: insights.characterCount,
        suffix: insights.characterCount === 1 ? 'char' : 'chars',
      });
    }
    if (preferences.insights.readingCount) {
      insightItems.push({
        key: 'readingCount',
        testId: 'insight-reading-count',
        value: insights.readingCount,
        suffix: insights.readingCount === 1 ? 'sentence' : 'sentences',
      });
    }
    if (preferences.insights.readingTime) {
      insightItems.push({
        key: 'readingTime',
        testId: 'insight-reading-time',
        value: insights.readingTimeLabel,
      });
    }
  }

  const showDateInsight = Boolean(
    view === 'editor' &&
      !preferences.readerMode &&
      !isActiveNoteLockedAndClosed &&
      preferences.insights.date &&
      activeNote,
  );

  const insightDateInfo = useMemo(
    () =>
      showDateInsight && activeNote
        ? formatInsightDate(activeNote.updatedAt, {
            showTime: preferences.insights.dateTime,
            timeFormat: preferences.timeFormat,
          })
        : null,
    [showDateInsight, activeNote, preferences.insights.dateTime, preferences.timeFormat],
  );

  const showInsights = insightItems.length > 0 || Boolean(insightDateInfo);

  const pageDesignStyle = useMemo(
    () =>
      getPageDesignStyle(
        preferences.pageDesign,
        preferences.pageDesignSize,
        activePalette,
      ),
    [preferences.pageDesign, preferences.pageDesignSize, activePalette],
  );

  const openHeaderLockModal = () => {
    if (isActiveNoteLockedAndClosed) {
      const gateInput = document.querySelector<HTMLInputElement>(
        '[data-testid="locked-note-password-input"]',
      );
      gateInput?.focus();
      return;
    }
    setNoteLockModalOpen(true);
  };

  const handleEditorUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeNote || editorUnlockBusy) return;
    if (!editorUnlockPass) {
      setEditorUnlockError('enter password');
      return;
    }
    setEditorUnlockBusy(true);
    try {
      const ok = await handleUnlockNote(activeNote.id, editorUnlockPass);
      if (!ok) {
        setEditorUnlockError('incorrect password');
        return;
      }
      setEditorUnlockPass('');
      setEditorUnlockError(null);
    } finally {
      setEditorUnlockBusy(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`relative min-h-screen w-full bg-[var(--neuron-bg)] text-[var(--neuron-text)] transition-colors duration-300 ${
          preferences.dyslexicMode ? 'neuron-dyslexic' : ''
        }`}
        data-palette={preferences.palette}
        data-font={preferences.font}
        data-sound={preferences.sound}
        data-sound-volume={preferences.soundVolume}
        data-ui-size={preferences.uiSize}
        data-text-size={preferences.textSize}
        data-line-spacing={preferences.lineSpacing}
        data-text-width={preferences.textWidth}
        data-scrollbar={preferences.scrollbarStyle}
        data-page-design={preferences.pageDesign}
        data-page-design-size={preferences.pageDesignSize}
        data-dyslexic={preferences.dyslexicMode ? 'true' : 'false'}
        data-spellcheck={preferences.spellcheckEnabled ? 'true' : 'false'}
        data-autocorrect={preferences.autocorrectEnabled ? 'true' : 'false'}
        data-emoji-vendor={preferences.emojiVendor}
        data-ui-emojis={preferences.uiEmojisEnabled ? 'true' : 'false'}
        data-reader-mode={preferences.readerMode ? 'true' : 'false'}
        data-view={view}
      >
        <AnimatePresence>
          {preferences.pageDesign !== 'none' && (
            <motion.div
              key={preferences.pageDesign}
              aria-hidden="true"
              data-testid="page-design-layer"
              data-page-design={preferences.pageDesign}
              data-page-design-size={preferences.pageDesignSize}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none fixed inset-0 z-0"
              style={pageDesignStyle}
            />
          )}
        </AnimatePresence>

        <div
          className="relative z-10 mx-auto flex min-h-screen w-full min-w-0 flex-col px-6 pt-8 transition-[max-width] duration-200 sm:px-12 sm:pt-12"
          style={{
            maxWidth: activeTextWidth.maxWidthCss,
          }}
        >
          {/* Ultra-minimal Header: clickable star icon + optional neuron wordmark + insights & quick tools */}
          <header className="relative z-30 mb-10 flex items-center justify-between gap-4 sm:mb-12">
            <button
              type="button"
              onClick={handleToggleMenu}
              aria-expanded={view !== 'editor'}
              aria-label={view === 'editor' ? 'Open neuron menu' : 'Close neuron menu'}
              title={view === 'editor' ? 'Open menu (Ctrl/⌘+M or Esc)' : 'Close menu (Ctrl/⌘+M or Esc)'}
              data-testid="star-menu-trigger"
              className={`group inline-flex cursor-pointer items-center gap-4 text-left text-[var(--neuron-text)] transition-all duration-150 hover:opacity-85 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--neuron-accent)] ${
                preferences.readerMode && view === 'editor' ? 'opacity-45 hover:opacity-100' : ''
              }`}
            >
              <NeuronStar isOpen={view !== 'editor'} size={activeUiSize.starSize} />
              {preferences.showBrandWord && (
                <span
                  data-testid="brand-wordmark"
                  className="relative -top-[0.065em] text-[1.6rem] font-bold leading-none tracking-[-0.03em]"
                >
                  neuron
                </span>
              )}
            </button>

            <div className="relative flex items-center justify-end gap-3">
              <AnimatePresence initial={false}>
                {showInsights && (
                  <InsightsBar
                    key="document-insights"
                    metrics={insightItems}
                    dateInfo={insightDateInfo}
                  />
                )}
              </AnimatePresence>

              <motion.div layout className="relative flex items-center gap-1">
                <AnimatePresence initial={false}>
                  {((preferences.showReaderButton && !(preferences.readerMode && view === 'editor')) ||
                    (preferences.readerMode && view === 'editor')) &&
                    view === 'editor' &&
                    activeNote &&
                    !isActiveNoteLockedAndClosed && (
                      <motion.button
                        key="header-reader-btn"
                        layout
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{
                          opacity: preferences.readerMode ? 1 : 0.6,
                          scale: 1,
                        }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        whileHover={{ opacity: 1, scale: 1.05 }}
                        transition={{ type: 'spring', stiffness: 450, damping: 35, mass: 0.4 }}
                        type="button"
                        onClick={handleToggleReaderMode}
                        title={
                          preferences.readerMode
                            ? 'Exit reader mode (click to edit)'
                            : 'Reader mode (read-only view)'
                        }
                        aria-label={preferences.readerMode ? 'Exit reader mode' : 'Enter reader mode'}
                        aria-pressed={preferences.readerMode}
                        data-testid="header-reader-btn"
                        className="inline-flex cursor-pointer items-center justify-center rounded-sm p-1.5"
                        style={{
                          color: preferences.readerMode ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                        }}
                      >
                        <BookOpen size={14} strokeWidth={preferences.readerMode ? 2 : 1.7} aria-hidden="true" />
                      </motion.button>
                    )}

                  {preferences.showHistoryButton &&
                    !(preferences.readerMode && view === 'editor') &&
                    view === 'editor' &&
                    activeNote &&
                    !isActiveNoteLockedAndClosed && (
                      <motion.button
                        key="header-history-btn"
                        layout
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{
                          opacity: historyPopoverAnchor ? 1 : 0.6,
                          scale: 1,
                        }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        whileHover={{ opacity: 1, scale: 1.05 }}
                        transition={{ type: 'spring', stiffness: 450, damping: 35, mass: 0.4 }}
                        type="button"
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setHistoryPopoverAnchor((prev) => (prev ? null : rect));
                        }}
                        title="Edit history & last edited"
                        aria-label="Edit history"
                        aria-expanded={Boolean(historyPopoverAnchor)}
                        data-testid="header-history-btn"
                        className="inline-flex cursor-pointer items-center justify-center rounded-sm p-1.5"
                        style={{
                          color: historyPopoverAnchor
                            ? 'var(--neuron-accent)'
                            : 'var(--neuron-muted)',
                        }}
                      >
                        <History size={14} strokeWidth={1.7} aria-hidden="true" />
                      </motion.button>
                    )}

                  {preferences.showLockButton &&
                    !(preferences.readerMode && view === 'editor') &&
                    view === 'editor' &&
                    activeNote && (
                      <motion.button
                        key="header-lock-btn"
                        layout
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 0.6, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        whileHover={{ opacity: 1, scale: 1.05 }}
                        transition={{ type: 'spring', stiffness: 450, damping: 35, mass: 0.4 }}
                        type="button"
                        onClick={openHeaderLockModal}
                        title={
                          isNoteLocked(activeNote)
                            ? isActiveNoteLockedAndClosed
                              ? 'Unlock note'
                              : 'Note lock settings'
                            : 'Lock note with password'
                        }
                        aria-label="Note password lock"
                        data-testid="header-lock-btn"
                        className="inline-flex cursor-pointer items-center justify-center rounded-sm p-1.5"
                        style={{
                          color: isNoteLocked(activeNote)
                            ? 'var(--neuron-accent)'
                            : 'var(--neuron-muted)',
                        }}
                      >
                        {isActiveNoteLockedAndClosed ? (
                          <Lock size={14} strokeWidth={1.8} />
                        ) : isNoteLocked(activeNote) ? (
                          <LockOpen size={14} strokeWidth={1.8} />
                        ) : (
                          <Lock size={14} strokeWidth={1.6} />
                        )}
                      </motion.button>
                    )}

                  {preferences.showSearchButton &&
                    !(preferences.readerMode && view === 'editor') && (
                      <motion.button
                        key="header-search-btn"
                        layout
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 0.6, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        whileHover={{ opacity: 1, scale: 1.05 }}
                        transition={{ type: 'spring', stiffness: 450, damping: 35, mass: 0.4 }}
                        type="button"
                        onClick={() => {
                          setSpotlightInitialQuery('');
                          setSpotlightOpen(true);
                        }}
                        title="Universal search (⌘K)"
                        aria-label="Universal search"
                        data-testid="header-search-btn"
                        className="inline-flex cursor-pointer items-center justify-center rounded-sm p-1.5"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        <Search size={14} strokeWidth={1.7} />
                      </motion.button>
                    )}
                </AnimatePresence>
              </motion.div>
            </div>
          </header>

          {/* Main Workspace Canvas */}
          <main className="relative flex w-full min-w-0 flex-1 flex-col">
            {(view === 'editor' || view === 'menu' || view === 'library') && activeNote && (
              <div
                aria-hidden={view !== 'editor'}
                className={
                  view !== 'editor'
                    ? 'pointer-events-none fixed inset-x-0 top-0 z-0 mx-auto flex min-h-screen w-full flex-col overflow-hidden px-6 pt-[6.5rem] select-none sm:px-12 sm:pt-[8rem]'
                    : 'flex w-full min-w-0 flex-1 flex-col'
                }
                style={
                  view !== 'editor' ? { maxWidth: activeTextWidth.maxWidthCss } : undefined
                }
              >
                {isActiveNoteLockedAndClosed ? (
                  <motion.div
                    key={`locked-${activeNote.id}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    data-testid="locked-note-gate"
                    className="flex flex-1 flex-col items-center justify-center pb-24"
                  >
                    <form
                      onSubmit={handleEditorUnlockSubmit}
                      className="w-full max-w-sm rounded-xl border p-6"
                      style={{
                        backgroundColor: 'var(--neuron-block-header-bg)',
                        borderColor: 'var(--neuron-block-outer-border)',
                        boxShadow: 'var(--neuron-block-shadow)',
                      }}
                    >
                      <div className="mb-2 flex items-center gap-2">
                        <Lock size={15} style={{ color: 'var(--neuron-accent)' }} aria-hidden="true" />
                        <span className="truncate text-sm font-semibold lowercase">
                          {getNoteTitle(activeNote.content, activeNote.title)}
                        </span>
                      </div>
                      <p
                        className="mb-4 text-xs leading-relaxed"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        this note is locked. enter its password to unlock and edit until you open or create another note.
                      </p>
                      <div className="flex items-center gap-2">
                        <div
                          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-colors focus-within:border-[var(--neuron-accent)]"
                          style={{
                            backgroundColor: 'var(--neuron-block-bg)',
                            borderColor: 'var(--neuron-block-divider)',
                          }}
                        >
                          <input
                            type={showEditorUnlockPass ? 'text' : 'password'}
                            value={editorUnlockPass}
                            onChange={(e) => {
                              setEditorUnlockPass(e.target.value);
                              setEditorUnlockError(null);
                            }}
                            placeholder="password"
                            autoFocus
                            spellCheck={false}
                            aria-label="Note password"
                            data-testid="locked-note-password-input"
                            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                            style={{
                              color: 'var(--neuron-text)',
                              caretColor: 'var(--neuron-accent)',
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => setShowEditorUnlockPass((s) => !s)}
                            aria-label={showEditorUnlockPass ? 'Hide password' : 'Show password'}
                            className="cursor-pointer rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
                            style={{ color: 'var(--neuron-muted)' }}
                          >
                            {showEditorUnlockPass ? (
                              <EyeOff size={13} aria-hidden="true" />
                            ) : (
                              <Eye size={13} aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        <button
                          type="submit"
                          disabled={editorUnlockBusy}
                          data-testid="locked-note-unlock-btn"
                          className="cursor-pointer rounded-lg border px-3.5 py-2 text-xs font-medium lowercase transition-opacity hover:opacity-85 disabled:opacity-50"
                          style={{
                            borderColor: 'var(--neuron-accent)',
                            color: 'var(--neuron-accent)',
                            backgroundColor: 'color-mix(in srgb, var(--neuron-accent) 10%, transparent)',
                          }}
                        >
                          unlock
                        </button>
                      </div>
                      {editorUnlockError && (
                        <p
                          className="mt-2.5 text-xs"
                          style={{ color: 'var(--neuron-accent)' }}
                          data-testid="locked-note-error"
                        >
                          {editorUnlockError}
                        </p>
                      )}
                      <div
                        className="mt-5 flex items-center justify-between border-t pt-3 text-xs"
                        style={{ borderColor: 'var(--neuron-block-divider)', color: 'var(--neuron-muted)' }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setLibraryTab('notes');
                            setView('library');
                          }}
                          className="cursor-pointer lowercase transition-colors hover:text-[var(--neuron-text)]"
                        >
                          all notes
                        </button>
                        <button
                          type="button"
                          onClick={handleNewNote}
                          className="cursor-pointer lowercase transition-colors hover:text-[var(--neuron-accent)]"
                        >
                          new note
                        </button>
                      </div>
                    </form>
                  </motion.div>
                ) : (
                  <motion.div
                    key={`editor-${activeNote.id}`}
                    layout
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.5 }}
                    className="flex w-full min-w-0 flex-1 flex-col"
                  >
                    <AnimatePresence initial={false}>
                      {preferences.showNoteIntro && (
                        <NoteIntroHeader
                          note={activeNote}
                          palette={activePalette}
                          availableFonts={allAvailableFonts}
                          emojiVendor={activeEmojiVendor}
                          existingTags={allNoteTags}
                          spellcheckEnabled={preferences.spellcheckEnabled}
                          harperDialect={preferences.harperDialect}
                          harperLintConfig={preferences.harperLintConfig}
                          customDictionary={customDictionary}
                          latexEnabled={preferences.latexEnabled}
                          readOnly={preferences.readerMode}
                          onAddCustomWord={handleAddCustomWord}
                          onDisableHarperRule={(ruleKey) => handleSetHarperRuleEnabled(ruleKey, false)}
                          onUpdateTitle={(nextTitle) =>
                            handleIntroTitleChange(activeNote.id, nextTitle)
                          }
                          onUpdateDescription={(nextDesc) =>
                            handleIntroDescriptionChange(activeNote.id, nextDesc)
                          }
                          onUpdateIcon={(icon) => handleUpdateNoteIcon(activeNote.id, icon)}
                          onUpdateTags={(nextTags) =>
                            handleUpdateNoteTags(activeNote.id, nextTags)
                          }
                          onSearchTag={handleSearchTag}
                          onFocusBody={() => {
                            const firstLine = document.querySelector<HTMLElement>(
                              '[data-line-editor]',
                            );
                            firstLine?.focus();
                          }}
                        />
                      )}
                    </AnimatePresence>

                    <EditorCanvas
                      noteId={activeNote.id}
                      content={activeNote.content}
                      sound={preferences.sound}
                      soundVolume={preferences.soundVolume}
                      uiSize={preferences.uiSize}
                      textSize={preferences.textSize}
                      font={preferences.font}
                      availableFonts={allAvailableFonts}
                      lineSpacing={preferences.lineSpacing}
                      textWidth={preferences.textWidth}
                      isEditorActive={view === 'editor'}
                      readOnly={preferences.readerMode}
                      spellcheckEnabled={preferences.spellcheckEnabled}
                      autocorrectEnabled={preferences.autocorrectEnabled}
                      harperGrammarEnabled={preferences.harperGrammarEnabled}
                      harperDialect={preferences.harperDialect}
                      harperLintConfig={preferences.harperLintConfig}
                      boxShortcutEnabled={preferences.boxShortcutEnabled}
                      pixelShortcutEnabled={preferences.pixelShortcutEnabled}
                      latexEnabled={preferences.latexEnabled}
                      pixelCanvasSize={preferences.pixelCanvasSize}
                      dyslexicMode={preferences.dyslexicMode}
                      emojiVendor={activeEmojiVendor}
                      palette={activePalette}
                      customDictionary={customDictionary}
                      existingTags={editorExternalTags}
                      images={images}
                      focusLineRequest={focusLineRequest}
                      onSearchTag={handleSearchTag}
                      onDisableHarperRule={(ruleKey) => handleSetHarperRuleEnabled(ruleKey, false)}
                      onUploadImages={async (files, caret) => {
                        await handleUploadImages(files, { insertInNote: true, caret });
                      }}
                      onUploadImageFiles={(files) =>
                        handleUploadImages(files, { insertInNote: false })
                      }
                      onRenameImage={handleRenameImage}
                      onUpdateImage={handleUpdateImage}
                      onRemoveImageFromNote={handleRemoveImageFromActiveNote}
                      onAddCustomWord={handleAddCustomWord}
                      onChange={handleNoteChange}
                      onUndo={handleUndo}
                      onRedo={handleRedo}
                    />
                  </motion.div>
                )}
              </div>
            )}

            <AnimatePresence>
              {(view === 'menu' || view === 'library') && (
                <motion.div
                  key="workspace-overlay-backdrop"
                  data-testid={
                    view === 'library' ? 'brain-backdrop-blur' : 'menu-backdrop-blur'
                  }
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => setView('editor')}
                  className="fixed inset-0 z-20 backdrop-blur-md"
                  style={{
                    backgroundColor:
                      'color-mix(in srgb, var(--neuron-bg) 68%, rgba(0, 0, 0, 0.32))',
                  }}
                />
              )}
            </AnimatePresence>

            <AnimatePresence>
              {view === 'menu' && (
                <div key="menu-layer" className="relative z-30 flex flex-1 flex-col">
                  <MenuView
                    key="menu"
                      notes={notes}
                      activeNoteId={activeNote?.id ?? ''}
                      preferences={preferences}
                      customPalettes={customPalettes}
                      customFonts={customFonts}
                      customSounds={customSounds}
                      activeEmojiVendor={activeEmojiVendor}
                      onNewNote={handleNewNote}
                      onSelectNote={handleSelectNote}
                      onRenameNote={handleRenameNote}
                      onTogglePin={handleTogglePin}
                      onDeleteNote={handleDeleteNote}
                      onUpdateNoteIcon={handleUpdateNoteIcon}
                      unlockedNoteIds={unlockedNoteIds}
                      onOpenLibrary={() => {
                        setLibraryTab('notes');
                        setView('library');
                      }}
                      onImportNote={handleImportNote}
                      onExportCurrent={() => activeNote && handleExportNote(activeNote)}
                      onChangeFont={handleChangeFont}
                      onAddCustomFont={handleAddCustomFont}
                      onRemoveCustomFont={handleRemoveCustomFont}
                      onChangeSound={handleChangeSound}
                      onAddCustomSound={handleAddCustomSound}
                      onRemoveCustomSound={handleRemoveCustomSound}
                      onChangeSoundVolume={handleChangeSoundVolume}
                      onChangePalette={handleChangePalette}
                      onAddCustomPalette={handleAddCustomPalette}
                      onRemoveCustomPalette={handleRemoveCustomPalette}
                      onChangeUiSize={handleChangeUiSize}
                      onChangeTextSize={handleChangeTextSize}
                      onChangeLineSpacing={handleChangeLineSpacing}
                      onChangeTextWidth={handleChangeTextWidth}
                      onChangeScrollbarStyle={handleChangeScrollbarStyle}
                      onChangePageDesign={handleChangePageDesign}
                      onChangePageDesignSize={handleChangePageDesignSize}
                      onChangeTimeFormat={handleChangeTimeFormat}
                      onToggleShowBrandWord={handleToggleShowBrandWord}
                      onToggleShowSearchButton={handleToggleShowSearchButton}
                      onToggleShowLockButton={handleToggleShowLockButton}
                      onToggleShowHistoryButton={handleToggleShowHistoryButton}
                      onToggleShowReaderButton={handleToggleShowReaderButton}
                      onToggleShowNoteIntro={handleToggleShowNoteIntro}
                      onToggleReaderMode={handleToggleReaderMode}
                      customDictionary={customDictionary}
                      onToggleDyslexicMode={handleToggleDyslexicMode}
                      onToggleSpellcheck={handleToggleSpellcheck}
                      onToggleAutocorrect={handleToggleAutocorrect}
                      onToggleHarperGrammar={handleToggleHarperGrammar}
                      onChangeHarperDialect={handleChangeHarperDialect}
                      onSetHarperRuleEnabled={handleSetHarperRuleEnabled}
                      onResetHarperRules={handleResetHarperRules}
                      onToggleBoxShortcut={handleToggleBoxShortcut}
                      onTogglePixelShortcut={handleTogglePixelShortcut}
                      onToggleLatexEnabled={handleToggleLatexEnabled}
                      onChangePixelCanvasSize={handleChangePixelCanvasSize}
                      onToggleInsight={handleToggleInsight}
                      onToggleUiEmojis={handleToggleUiEmojis}
                      onReplayOnboarding={handleReplayOnboarding}
                      onAddCustomWord={handleAddCustomWord}
                      onRemoveCustomWord={handleRemoveCustomWord}
                      onChangeEmojiVendor={handleChangeEmojiVendor}
                      shortcutsSignal={shortcutsSignal}
                    onCloseMenu={() => setView('editor')}
                  />
                </div>
              )}
            </AnimatePresence>

            <AnimatePresence mode="wait">
              {view === 'library' && (
                <LibraryView
                  key="library"
                  notes={notes}
                  images={images}
                  activeNoteId={activeNote?.id ?? ''}
                  activeTab={libraryTab}
                  palette={activePalette}
                  emojiVendor={activeEmojiVendor}
                  uiEmojisEnabled={preferences.uiEmojisEnabled}
                  unlockedNoteIds={unlockedNoteIds}
                  onChangeTab={setLibraryTab}
                  onSelectNote={handleSelectNote}
                  onNewNote={handleNewNote}
                  onRenameNote={handleRenameNote}
                  onTogglePin={handleTogglePin}
                  onUpdateNoteIcon={handleUpdateNoteIcon}
                  onDeleteNote={handleDeleteNote}
                  onClearAllNotes={handleClearAllNotes}
                  onRestoreNote={handleRestoreNote}
                  onPermanentDeleteNote={handlePermanentDeleteNote}
                  onEmptyTrash={handleEmptyTrash}
                  onExportNote={handleExportNote}
                  onInsertImageToActiveNote={handleInsertImageToActiveNote}
                  onInsertAlbumToActiveNote={handleInsertAlbumToActiveNote}
                  onUploadImageFiles={(files) =>
                    handleUploadImages(files, { insertInNote: false })
                  }
                  onRenameImage={handleRenameImage}
                  onUpdateImage={handleUpdateImage}
                  onUpdateAlbumInNotes={handleUpdateAlbumInNotes}
                  onDeleteImage={handleDeleteImage}
                  onLockNote={handleLockNote}
                  onUnlockNote={handleUnlockNote}
                  onRemoveNoteLock={handleRemoveNoteLock}
                  onRelockNote={handleRelockNote}
                  onBack={() => setView('editor')}
                />
              )}
            </AnimatePresence>
          </main>
        </div>

        {/* Universal Spotlight Search Modal */}
        <SpotlightSearchModal
          isOpen={spotlightOpen}
          initialQuery={spotlightInitialQuery}
          notes={notes}
          activeNoteId={activeNote?.id ?? ''}
          unlockedNoteIds={unlockedNoteIds}
          emojiVendor={activeEmojiVendor}
          onSelectNote={handleSelectNote}
          onClose={() => {
            setSpotlightOpen(false);
            setSpotlightInitialQuery('');
          }}
        />

        {/* Header Note Password Lock Modal */}
        <NoteLockModal
          open={noteLockModalOpen && Boolean(activeNote)}
          noteTitle={activeNote ? getNoteTitle(activeNote.content, activeNote.title) : 'untitled note'}
          isLocked={activeNote ? isNoteLocked(activeNote) : false}
          isUnlocked={activeNote ? unlockedNoteIds.has(activeNote.id) : false}
          onClose={() => setNoteLockModalOpen(false)}
          onLock={async (password) => {
            if (activeNote) await handleLockNote(activeNote.id, password);
          }}
          onUnlock={async (password) =>
            activeNote ? handleUnlockNote(activeNote.id, password) : false
          }
          onRemoveLock={async (password) =>
            activeNote ? handleRemoveNoteLock(activeNote.id, password) : false
          }
          onRelock={() => {
            if (activeNote) handleRelockNote(activeNote.id);
          }}
          testIdPrefix="header-lock"
        />

        {/* Note Edit History & Last Edited Popover */}
        {activeNote && !isActiveNoteLockedAndClosed && (
          <NoteHistoryPopover
            open={Boolean(historyPopoverAnchor) && view === 'editor'}
            anchorRect={historyPopoverAnchor}
            note={activeNote}
            revisions={revisionsMap[activeNote.id] ?? []}
            timeFormat={preferences.timeFormat}
            onRestoreRevision={handleRestoreRevision}
            onClose={() => setHistoryPopoverAnchor(null)}
          />
        )}

        <AnimatePresence>
          {onboardingOpen && (
            <OnboardingFlow
              preferences={preferences}
              customPalettes={customPalettes}
              onChangeUserName={handleChangeUserName}
              onChangePalette={handleChangePalette}
              onChangeUiSize={handleChangeUiSize}
              onChangePageDesign={handleChangePageDesign}
              onChangePageDesignSize={handleChangePageDesignSize}
              onChangeTextSize={handleChangeTextSize}
              onChangeLineSpacing={handleChangeLineSpacing}
              onChangeTextWidth={handleChangeTextWidth}
              onChangeSound={handleChangeSound}
              onChangeSoundVolume={handleChangeSoundVolume}
              onComplete={handleCompleteOnboarding}
            />
          )}
        </AnimatePresence>

        {!(preferences.readerMode && view === 'editor') && (
          <GlobalJewelCrestOverlay
            uiSize={preferences.uiSize}
            dyslexicMode={preferences.dyslexicMode}
            textSize={preferences.textSize}
            font={preferences.font}
          />
        )}

      </div>
    </MotionConfig>
  );
}
