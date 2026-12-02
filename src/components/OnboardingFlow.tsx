import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Play, RotateCcw, Sparkles } from 'lucide-react';
import {
  PALETTES,
  SOUND_OPTIONS,
  getFontById,
} from '../data/palettes';
import {
  LINE_SPACING_OPTIONS,
  TEXT_SIZE_OPTIONS,
  TEXT_WIDTH_OPTIONS,
  UI_SIZE_OPTIONS,
  getLineSpacingById,
  getUiSizeById,
} from '../data/sizing';
import type {
  ColorPalette,
  LineSpacing,
  NeuronPreferences,
  PageDesignPattern,
  PageDesignSize,
  PaletteId,
  SoundId,
  SoundVolume,
  TextSize,
  TextWidth,
  UiSize,
} from '../types/neuron';
import {
  ONBOARDING_SOUND_SENTENCE,
  ONBOARDING_STEPS,
  ONBOARDING_WPM,
  buildOnboardingSoundEvents,
  canEditOnboardingNotepad,
  getOnboardingDefaultScratchpadText,
} from '../utils/onboarding';
import {
  PAGE_DESIGN_OPTIONS,
  PAGE_DESIGN_SIZE_OPTIONS,
  getPageDesignStyle,
} from '../utils/pageDesign';
import {
  SOUND_VOLUME_OPTIONS,
  classifyKeyEventForSound,
  playTypingSound,
  unlockTypingAudio,
} from '../utils/soundEngine';
import { NeuronStar } from './NeuronStar';
import { SmoothCollapse } from './SmoothCollapse';

interface OnboardingFlowProps {
  preferences: NeuronPreferences;
  customPalettes: ColorPalette[];
  onChangeUserName: (name: string) => void;
  onChangePalette: (palette: PaletteId) => void;
  onChangeUiSize: (uiSize: UiSize) => void;
  onChangePageDesign: (design: PageDesignPattern) => void;
  onChangePageDesignSize: (size: PageDesignSize) => void;
  onChangeTextSize: (textSize: TextSize) => void;
  onChangeLineSpacing: (lineSpacing: LineSpacing) => void;
  onChangeTextWidth: (textWidth: TextWidth) => void;
  onChangeSound: (sound: SoundId) => void;
  onChangeSoundVolume: (volume: SoundVolume) => void;
  onComplete: () => void;
}

const MINI_TEXT_SIZE_PX: Record<TextSize, number> = {
  'very-small': 13,
  small: 15.5,
  medium: 18.5,
  large: 22.5,
  max: 27,
};

const MINI_WIDTH_PERCENT: Record<TextWidth, string> = {
  default: '88%',
  wide: '100%',
};

const MINI_UI_STAR_PX: Record<UiSize, number> = {
  small: 20,
  medium: 25,
  large: 30,
};

const MINI_UI_WORD_PX: Record<UiSize, number> = {
  small: 15,
  medium: 18,
  large: 22,
};

const panelTransition = {
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1] as const,
};

export function OnboardingFlow({
  preferences,
  customPalettes,
  onChangeUserName,
  onChangePalette,
  onChangeUiSize,
  onChangePageDesign,
  onChangePageDesignSize,
  onChangeTextSize,
  onChangeLineSpacing,
  onChangeTextWidth,
  onChangeSound,
  onChangeSoundVolume,
  onComplete,
}: OnboardingFlowProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const [notepadText, setNotepadText] = useState(() =>
    getOnboardingDefaultScratchpadText(preferences.userName),
  );
  const [notepadDirty, setNotepadDirty] = useState(false);
  const [isPlayingDemo, setIsPlayingDemo] = useState(false);
  const [hasPlayedDemo, setHasPlayedDemo] = useState(false);
  const [soundTryUnlocked, setSoundTryUnlocked] = useState(false);
  const [enterAudioCueCount, setEnterAudioCueCount] = useState(0);
  const [keySoundCueCount, setKeySoundCueCount] = useState(0);

  const timersRef = useRef<number[]>([]);
  const playbackRunIdRef = useRef(0);
  const notepadRef = useRef<HTMLTextAreaElement | null>(null);
  const userNameRef = useRef(preferences.userName);
  userNameRef.current = preferences.userName;
  const notepadDirtyRef = useRef(notepadDirty);
  notepadDirtyRef.current = notepadDirty;
  const soundPrefsRef = useRef({
    sound: preferences.sound,
    volume: preferences.soundVolume,
  });
  soundPrefsRef.current = {
    sound: preferences.sound,
    volume: preferences.soundVolume,
  };

  const currentStep = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === ONBOARDING_STEPS.length - 1;
  const isNotepadEditable = canEditOnboardingNotepad(
    currentStep.id,
    isPlayingDemo,
    soundTryUnlocked,
  );

  const allPalettes = useMemo(
    () => [...PALETTES, ...customPalettes],
    [customPalettes],
  );
  const activeFont = useMemo(
    () => getFontById(preferences.font),
    [preferences.font],
  );
  const activeUiSize = useMemo(
    () => getUiSizeById(preferences.uiSize),
    [preferences.uiSize],
  );
  const activeLineSpacing = useMemo(
    () => getLineSpacingById(preferences.lineSpacing),
    [preferences.lineSpacing],
  );
  const activeOnboardingPalette = useMemo(
    () => allPalettes.find((p) => p.id === preferences.palette) ?? allPalettes[0],
    [allPalettes, preferences.palette],
  );
  const miniDesignStyle = useMemo(
    () =>
      getPageDesignStyle(
        preferences.pageDesign,
        preferences.pageDesignSize,
        activeOnboardingPalette,
      ),
    [preferences.pageDesign, preferences.pageDesignSize, activeOnboardingPalette],
  );

  const clearPlaybackTimers = useCallback(() => {
    playbackRunIdRef.current += 1;
    for (const timerId of timersRef.current) {
      window.clearTimeout(timerId);
    }
    timersRef.current = [];
    setIsPlayingDemo(false);
  }, []);

  const startSoundDemo = useCallback(() => {
    clearPlaybackTimers();
    unlockTypingAudio();
    const runId = ++playbackRunIdRef.current;
    const events = buildOnboardingSoundEvents(
      ONBOARDING_SOUND_SENTENCE,
      ONBOARDING_WPM,
    );
    notepadRef.current?.blur();
    setSoundTryUnlocked(false);
    setNotepadDirty(false);
    setKeySoundCueCount(0);
    setNotepadText('');
    setIsPlayingDemo(true);

    const scheduleStep = (stepIdx: number) => {
      if (playbackRunIdRef.current !== runId || stepIdx >= events.length) {
        return;
      }
      const ev = events[stepIdx];
      const id = window.setTimeout(() => {
        if (playbackRunIdRef.current !== runId) return;
        const { sound, volume } = soundPrefsRef.current;
        if (sound !== 'off') {
          playTypingSound(sound, ev.soundKind, volume);
          setKeySoundCueCount((c) => c + 1);
        }
        setNotepadText(ev.visibleTextAfter);
        if (ev.soundKind === 'enter') {
          setIsPlayingDemo(false);
          setHasPlayedDemo(true);
          setEnterAudioCueCount((c) => c + 1);
          return;
        }
        scheduleStep(stepIdx + 1);
      }, ev.delayMs);
      timersRef.current.push(id);
    };

    scheduleStep(0);
  }, [clearPlaybackTimers]);

  // Lock background page scrolling while onboarding is active
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, []);

  // Sync default scratchpad greeting when editing name before user manually edits notepad
  useEffect(() => {
    if (currentStep.id === 'sound') return;
    if (notepadDirty) return;
    setNotepadText(getOnboardingDefaultScratchpadText(preferences.userName));
  }, [currentStep.id, notepadDirty, preferences.userName]);

  useEffect(() => {
    return () => {
      clearPlaybackTimers();
    };
  }, [clearPlaybackTimers]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearPlaybackTimers();
        onComplete();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [clearPlaybackTimers, onComplete]);

  const selectStep = useCallback(
    (nextRaw: number) => {
      const clamped = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, nextRaw));
      if (clamped === stepIndex) return;
      clearPlaybackTimers();
      setNavDirection(clamped > stepIndex ? 1 : -1);
      setSoundTryUnlocked(false);
      setHasPlayedDemo(false);
      const nextStep = ONBOARDING_STEPS[clamped];
      if (nextStep?.id === 'sound') {
        setNotepadText('');
      } else if (!notepadDirtyRef.current) {
        setNotepadText(getOnboardingDefaultScratchpadText(userNameRef.current));
      }
      setStepIndex(clamped);
    },
    [clearPlaybackTimers, stepIndex],
  );

  const goNext = useCallback(() => {
    if (isLastStep) {
      clearPlaybackTimers();
      onComplete();
      return;
    }
    selectStep(stepIndex + 1);
  }, [clearPlaybackTimers, isLastStep, onComplete, selectStep, stepIndex]);

  const goBack = useCallback(() => {
    selectStep(stepIndex - 1);
  }, [selectStep, stepIndex]);

  return (
    <motion.div
      key="onboarding-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to neuron"
      data-testid="onboarding-flow"
      data-step={currentStep.id}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-none p-4 backdrop-blur-md sm:p-6"
      style={{
        backgroundColor:
          'color-mix(in srgb, var(--neuron-bg) 68%, rgba(0, 0, 0, 0.32))',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 6, scale: 0.99 }}
        transition={panelTransition}
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--neuron-bg)',
          borderColor: 'var(--neuron-border)',
          color: 'var(--neuron-text)',
        }}
      >
        {/* Minimal top bar: step progress + global skip setup */}
        <div
          className="flex items-center justify-between border-b px-5 py-3.5 sm:px-6"
          style={{ borderColor: 'var(--neuron-border)' }}
        >
          <div className="flex items-center gap-3">
            <NeuronStar size={20} />
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Onboarding steps">
              {ONBOARDING_STEPS.map((step, idx) => {
                const active = idx === stepIndex;
                const passed = idx < stepIndex;
                return (
                  <button
                    key={step.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Step ${idx + 1}: ${step.id}`}
                    data-testid={`onboarding-step-dot-${step.id}`}
                    onClick={() => selectStep(idx)}
                    className="cursor-pointer rounded-full px-1 py-1 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
                  >
                    <span
                      className="block h-1.5 rounded-full transition-all duration-200"
                      style={{
                        width: active ? '22px' : '8px',
                        backgroundColor: active
                          ? 'var(--neuron-accent)'
                          : passed
                            ? 'var(--neuron-text)'
                            : 'var(--neuron-border)',
                        opacity: active ? 1 : passed ? 0.55 : 0.7,
                      }}
                    />
                  </button>
                );
              })}
            </div>
            <span
              className="text-[11px] font-medium tracking-wide"
              style={{ color: 'var(--neuron-muted)' }}
            >
              {stepIndex + 1} / {ONBOARDING_STEPS.length}
            </span>
          </div>

          <button
            type="button"
            data-testid="onboarding-skip-all-btn"
            onClick={() => {
              clearPlaybackTimers();
              onComplete();
            }}
            className="cursor-pointer text-xs font-medium lowercase transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
            style={{ color: 'var(--neuron-muted)', opacity: 0.78 }}
          >
            skip setup
          </button>
        </div>

        {/* Two-column body: fixed height on desktop so section switches never jump or stutter */}
        <div className="grid min-h-0 flex-1 overscroll-contain overflow-y-auto md:h-[37.5rem] md:flex-none md:overflow-hidden md:grid-cols-[1.06fr_0.94fr]">
          {/* Left pane: Step controls (ZERO search boxes) */}
          <div className="flex min-h-0 flex-col justify-between gap-4 p-5 sm:p-6">
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <motion.div
                key={currentStep.id}
                initial={{ opacity: 0, x: navDirection * 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1">
                  <h2
                    data-testid="onboarding-step-title"
                    className="text-xl font-semibold tracking-tight lowercase sm:text-2xl"
                    style={{ color: 'var(--neuron-text)' }}
                  >
                    {currentStep.title}
                  </h2>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--neuron-muted)' }}>
                    {currentStep.subtitle}
                  </p>
                </div>

                {/* STEP 1: Name */}
                {currentStep.id === 'name' && (
                  <div className="flex flex-col gap-3 pt-1">
                    <label htmlFor="onboarding-name-input" className="sr-only">
                      what can i call you?
                    </label>
                    <input
                      id="onboarding-name-input"
                      data-testid="onboarding-name-input"
                      type="text"
                      autoFocus
                      maxLength={48}
                      value={preferences.userName}
                      onChange={(e) => onChangeUserName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          goNext();
                        }
                      }}
                      placeholder="your name..."
                      className="w-full rounded-lg border px-4 py-3 text-base text-[var(--neuron-text)] placeholder:opacity-45 focus:border-[var(--neuron-accent)] focus:outline-none"
                      style={{
                        backgroundColor: 'var(--neuron-surface)',
                        borderColor: 'var(--neuron-border)',
                      }}
                    />
                    <p className="text-[11px]" style={{ color: 'var(--neuron-muted)' }}>
                      press enter to continue, or skip this page if you prefer to stay unnamed.
                    </p>
                  </div>
                )}

                {/* STEP 2: Palette, Interface Size, Background */}
                {currentStep.id === 'appearance' && (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-2">
                      <span
                        className="text-[11px] font-medium tracking-wide uppercase"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        palette
                      </span>
                      <div
                        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                        role="group"
                        aria-label="Color palette"
                      >
                        {allPalettes.map((palette) => {
                          const active = preferences.palette === palette.id;
                          return (
                            <button
                              key={palette.id}
                              type="button"
                              aria-pressed={active}
                              data-testid={`onboarding-palette-${palette.id}`}
                              onClick={() => onChangePalette(palette.id)}
                              className="neuron-btn-pop flex cursor-pointer flex-col items-start gap-1.5 rounded-md border p-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
                              style={{
                                backgroundColor: active
                                  ? 'var(--neuron-surface)'
                                  : 'transparent',
                                borderColor: active
                                  ? 'var(--neuron-accent)'
                                  : 'var(--neuron-border)',
                                boxShadow: active
                                  ? 'inset 0 0 0 0.5px var(--neuron-accent)'
                                  : undefined,
                              }}
                            >
                              <span
                                className="grid h-3 w-full overflow-hidden rounded-[2px] border"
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
                                className="w-full truncate text-[11px] leading-tight"
                                style={{
                                  color: active
                                    ? 'var(--neuron-text)'
                                    : 'var(--neuron-muted)',
                                }}
                              >
                                {palette.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <span
                        className="text-[11px] font-medium tracking-wide uppercase"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        interface size
                      </span>
                      <div
                        className="flex flex-wrap items-center gap-2"
                        role="group"
                        aria-label="Interface size"
                      >
                        {UI_SIZE_OPTIONS.map((opt) => {
                          const active = preferences.uiSize === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              data-testid={`onboarding-ui-size-${opt.id}`}
                              onClick={() => onChangeUiSize(opt.id)}
                              className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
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
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <span
                        className="text-[11px] font-medium tracking-wide uppercase"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        background
                      </span>
                      <div className="flex flex-col">
                        <div
                          className="flex flex-wrap items-center gap-2"
                          role="group"
                          aria-label="Background pattern"
                        >
                          {PAGE_DESIGN_OPTIONS.map((opt) => {
                            const active = preferences.pageDesign === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={active}
                                data-testid={`onboarding-background-${opt.id}`}
                                onClick={() => onChangePageDesign(opt.id)}
                                className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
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
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        <SmoothCollapse open={preferences.pageDesign !== 'none'}>
                          <div
                            className="flex flex-wrap items-center gap-2 pt-2.5"
                            role="group"
                            aria-label="Background size"
                          >
                            <span
                              className="mr-1 text-[11px]"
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
                                  data-testid={`onboarding-background-size-${opt.id}`}
                                  onClick={() => onChangePageDesignSize(opt.id)}
                                  className="neuron-btn-pop cursor-pointer rounded-md border px-2.5 py-1 text-xs hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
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
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </SmoothCollapse>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 3: Text Size, Line Spacing, Text Width */}
                {currentStep.id === 'typography' && (
                  <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                      <span
                        className="text-[11px] font-medium tracking-wide uppercase"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        text size
                      </span>
                      <div
                        className="flex flex-wrap items-center gap-2"
                        role="group"
                        aria-label="Text size"
                      >
                        {TEXT_SIZE_OPTIONS.map((opt) => {
                          const active = preferences.textSize === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              data-testid={`onboarding-text-size-${opt.id}`}
                              onClick={() => onChangeTextSize(opt.id)}
                              className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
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
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <span
                        className="text-[11px] font-medium tracking-wide uppercase"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        line spacing
                      </span>
                      <div
                        className="flex flex-wrap items-center gap-2"
                        role="group"
                        aria-label="Line spacing"
                      >
                        {LINE_SPACING_OPTIONS.map((opt) => {
                          const active = preferences.lineSpacing === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              data-testid={`onboarding-line-spacing-${opt.id}`}
                              onClick={() => onChangeLineSpacing(opt.id)}
                              className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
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
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <span
                        className="text-[11px] font-medium tracking-wide uppercase"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        text width
                      </span>
                      <div
                        className="flex flex-wrap items-center gap-2"
                        role="group"
                        aria-label="Text width"
                      >
                        {TEXT_WIDTH_OPTIONS.map((opt) => {
                          const active = preferences.textWidth === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              data-testid={`onboarding-text-width-${opt.id}`}
                              onClick={() => onChangeTextWidth(opt.id)}
                              className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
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
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 4: Sound + Volume + Replay */}
                {currentStep.id === 'sound' && (
                  <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                      <span
                        className="text-[11px] font-medium tracking-wide uppercase"
                        style={{ color: 'var(--neuron-muted)' }}
                      >
                        sound
                      </span>
                      <div
                        className="flex flex-wrap items-center gap-2"
                        role="group"
                        aria-label="Typing sound"
                      >
                        {SOUND_OPTIONS.map((sound) => {
                          const active = preferences.sound === sound.id;
                          return (
                            <button
                              key={sound.id}
                              type="button"
                              aria-pressed={active}
                              data-testid={`onboarding-sound-${sound.id}`}
                              title={sound.detail}
                              onClick={() => {
                                unlockTypingAudio();
                                onChangeSound(sound.id);
                                if (sound.id !== 'off') {
                                  playTypingSound(
                                    sound.id,
                                    'char',
                                    preferences.soundVolume,
                                  );
                                }
                              }}
                              className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-sm hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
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
                            >
                              {sound.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <SmoothCollapse open={preferences.sound !== 'off'}>
                      <div className="flex flex-col gap-2 pt-0.5">
                        <span
                          className="text-[11px] font-medium tracking-wide uppercase"
                          style={{ color: 'var(--neuron-muted)' }}
                        >
                          volume
                        </span>
                        <div
                          className="flex flex-wrap items-center gap-2"
                          role="group"
                          aria-label="Sound volume"
                        >
                          {SOUND_VOLUME_OPTIONS.map((vol) => {
                            const active = preferences.soundVolume === vol.id;
                            return (
                              <button
                                key={vol.id}
                                type="button"
                                aria-pressed={active}
                                data-testid={`onboarding-volume-${vol.id}`}
                                onClick={() => {
                                  unlockTypingAudio();
                                  onChangeSoundVolume(vol.id);
                                  playTypingSound(preferences.sound, 'char', vol.id);
                                }}
                                className="neuron-btn-pop cursor-pointer rounded-md border px-3 py-1 text-xs hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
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
                              >
                                {vol.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </SmoothCollapse>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <motion.button
                        type="button"
                        data-testid="onboarding-sound-replay-btn"
                        data-mode={hasPlayedDemo ? 'replay' : 'play'}
                        data-playing={isPlayingDemo ? 'true' : 'false'}
                        data-enter-cues={enterAudioCueCount}
                        data-sound-cues={keySoundCueCount}
                        aria-pressed={isPlayingDemo}
                        animate={{ y: isPlayingDemo ? 1 : 0 }}
                        whileTap={{ scale: 0.94 }}
                        transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
                        onClick={startSoundDemo}
                        className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3.5 py-1.5 text-xs font-medium transition-all duration-150 hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
                        style={{
                          backgroundColor: isPlayingDemo
                            ? 'color-mix(in srgb, var(--neuron-accent) 16%, var(--neuron-surface))'
                            : 'var(--neuron-surface)',
                          borderColor: isPlayingDemo
                            ? 'var(--neuron-accent)'
                            : 'var(--neuron-border)',
                          color: 'var(--neuron-text)',
                          boxShadow: isPlayingDemo
                            ? 'inset 0 1px 3px rgba(0, 0, 0, 0.28), 0 0 0 1px color-mix(in srgb, var(--neuron-accent) 32%, transparent)'
                            : undefined,
                        }}
                      >
                        {hasPlayedDemo ? (
                          <>
                            <RotateCcw
                              className={`h-3.5 w-3.5 transition-colors duration-150 ${
                                isPlayingDemo ? 'animate-spin text-[var(--neuron-accent)]' : ''
                              }`}
                              style={isPlayingDemo ? { animationDuration: '1.8s' } : undefined}
                              aria-hidden="true"
                            />
                            <span>replay</span>
                          </>
                        ) : (
                          <>
                            <Play
                              className={`h-3.5 w-3.5 transition-colors duration-150 ${
                                isPlayingDemo ? 'fill-current text-[var(--neuron-accent)]' : ''
                              }`}
                              aria-hidden="true"
                            />
                            <span>play</span>
                          </>
                        )}
                      </motion.button>
                    </div>
                  </div>
                )}
              </motion.div>
            </div>

            {/* Footer actions */}
            <div
              className="flex items-center justify-between gap-3 border-t pt-4"
              style={{ borderColor: 'var(--neuron-border)' }}
            >
              <div>
                {!isFirstStep && (
                  <button
                    type="button"
                    data-testid="onboarding-back-btn"
                    onClick={goBack}
                    className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3.5 py-1.5 text-xs font-medium hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
                    style={{
                      backgroundColor: 'transparent',
                      borderColor: 'var(--neuron-border)',
                      color: 'var(--neuron-muted)',
                    }}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>back</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {currentStep.id === 'name' && (
                  <button
                    type="button"
                    data-testid="onboarding-skip-name-btn"
                    onClick={() => {
                      onChangeUserName('');
                      goNext();
                    }}
                    className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-xs font-medium hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
                    style={{
                      backgroundColor: 'transparent',
                      borderColor: 'var(--neuron-border)',
                      color: 'var(--neuron-muted)',
                    }}
                  >
                    skip
                  </button>
                )}

                <button
                  type="button"
                  data-testid={
                    isLastStep ? 'onboarding-finish-btn' : 'onboarding-next-btn'
                  }
                  onClick={goNext}
                  className="neuron-btn-pop inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-1.5 text-xs font-semibold hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
                  style={{
                    backgroundColor: 'var(--neuron-accent)',
                    borderColor: 'var(--neuron-accent)',
                    color: 'var(--neuron-bg)',
                  }}
                >
                  {isLastStep ? (
                    <>
                      <span>start writing</span>
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      <span>continue</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right pane: Persistent YOUR NOTEPAD preview */}
          <div
            className="flex flex-col border-t p-5 md:border-t-0 md:border-l sm:p-6"
            style={{
              borderColor: 'var(--neuron-border)',
              backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 38%, transparent)',
            }}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span
                className="text-[11px] font-medium tracking-wide uppercase"
                style={{ color: 'var(--neuron-muted)' }}
              >
                YOUR NOTEPAD
              </span>
              <span
                className="text-[11px]"
                style={{ color: 'var(--neuron-muted)' }}
              >
                {activeUiSize.label} · {preferences.textWidth}
              </span>
            </div>

            <div
              data-testid="onboarding-notepad-preview"
              data-locked={isNotepadEditable ? 'false' : 'true'}
              className="relative flex min-h-[16.5rem] flex-1 flex-col overflow-hidden rounded-xl border p-4 transition-colors duration-200 sm:p-5"
              style={{
                backgroundColor: 'var(--neuron-bg)',
                borderColor: 'var(--neuron-border)',
                ...miniDesignStyle,
              }}
            >
              {/* Mini header reacting directly to interface size & name */}
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <NeuronStar size={MINI_UI_STAR_PX[preferences.uiSize]} />
                  <span
                    className="font-bold tracking-[-0.03em] leading-none transition-all duration-150"
                    style={{
                      fontSize: `${MINI_UI_WORD_PX[preferences.uiSize]}px`,
                      color: 'var(--neuron-text)',
                    }}
                  >
                    neuron
                  </span>
                </div>
                {preferences.userName.trim() && (
                  <span
                    data-testid="onboarding-notepad-greeting"
                    className="max-w-[9rem] truncate text-[11px]"
                    style={{ color: 'var(--neuron-muted)' }}
                  >
                    hi {preferences.userName.trim()}
                  </span>
                )}
              </div>

              {/* Mini typing area reacting to textWidth, textSize, lineSpacing & sound */}
              <div
                className="relative mx-auto flex w-full flex-1 flex-col transition-[max-width] duration-200"
                style={{
                  maxWidth: MINI_WIDTH_PERCENT[preferences.textWidth],
                }}
              >
                <label htmlFor="onboarding-live-notepad" className="sr-only">
                  YOUR NOTEPAD
                </label>
                <textarea
                  ref={notepadRef}
                  id="onboarding-live-notepad"
                  data-testid="onboarding-notepad"
                  value={notepadText}
                  readOnly={!isNotepadEditable}
                  aria-readonly={!isNotepadEditable}
                  tabIndex={isNotepadEditable ? 0 : -1}
                  onBeforeInput={(e) => {
                    if (!isNotepadEditable) {
                      e.preventDefault();
                    }
                  }}
                  onPaste={(e) => {
                    if (!isNotepadEditable) {
                      e.preventDefault();
                    }
                  }}
                  onCut={(e) => {
                    if (!isNotepadEditable) {
                      e.preventDefault();
                    }
                  }}
                  onDrop={(e) => {
                    if (!isNotepadEditable) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => {
                    if (!isNotepadEditable) return;
                    setNotepadDirty(true);
                    setNotepadText(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (!isNotepadEditable) {
                      e.preventDefault();
                      return;
                    }
                    const kind = classifyKeyEventForSound(e);
                    if (kind) {
                      playTypingSound(preferences.sound, kind, preferences.soundVolume, {
                        isRepeat: e.repeat,
                      });
                    }
                  }}
                  placeholder={isNotepadEditable ? 'start typing to try out your setup...' : ''}
                  spellCheck={false}
                  className={`h-full min-h-[11rem] w-full flex-1 resize-none bg-transparent focus:outline-none ${
                    isNotepadEditable ? '' : 'pointer-events-none select-none'
                  }`}
                  style={{
                    fontFamily: activeFont.cssFamily,
                    fontSize: `${MINI_TEXT_SIZE_PX[preferences.textSize]}px`,
                    lineHeight: activeLineSpacing.lineHeight,
                    color: 'var(--neuron-text)',
                    caretColor: isNotepadEditable ? 'var(--neuron-accent)' : 'transparent',
                  }}
                />
              </div>

              {/* Simple prompt button shown cleanly once sound preview finishes */}
              <AnimatePresence>
                {currentStep.id === 'sound' && hasPlayedDemo && !isPlayingDemo && !soundTryUnlocked && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="mt-3 flex justify-end"
                  >
                    <button
                      type="button"
                      data-testid="onboarding-try-it-btn"
                      onClick={() => {
                        unlockTypingAudio();
                        setSoundTryUnlocked(true);
                        window.requestAnimationFrame(() => {
                          const el = notepadRef.current;
                          if (!el) return;
                          el.focus();
                          const end = el.value.length;
                          el.setSelectionRange(end, end);
                        });
                      }}
                      className="neuron-btn-pop cursor-pointer rounded-md border px-3.5 py-1.5 text-xs font-medium hover:border-[var(--neuron-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--neuron-accent)]"
                      style={{
                        backgroundColor: 'var(--neuron-surface)',
                        borderColor: 'var(--neuron-accent)',
                        color: 'var(--neuron-text)',
                      }}
                    >
                      why not give it a try?
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
