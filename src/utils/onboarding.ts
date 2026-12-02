import type { KeyStrokeKind } from './soundEngine';

export type OnboardingStepId = 'name' | 'appearance' | 'typography' | 'sound';

export interface OnboardingStepDef {
  id: OnboardingStepId;
  title: string;
  subtitle: string;
}

export const ONBOARDING_STEPS: OnboardingStepDef[] = [
  {
    id: 'name',
    title: 'what can i call you?',
    subtitle: 'stays on your device. skip anytime.',
  },
  {
    id: 'appearance',
    title: 'look & space',
    subtitle: 'pick a palette, interface size, and page background.',
  },
  {
    id: 'typography',
    title: 'reading & rhythm',
    subtitle: 'tune text size, line spacing, and column width.',
  },
  {
    id: 'sound',
    title: 'typing feel',
    subtitle: 'choose a sound and listen to how typing feels.',
  },
];

export const ONBOARDING_SOUND_SENTENCE = 'The quick brown fox jumps over the lazy dog.';
export const ONBOARDING_WPM = 80;

export function canEditOnboardingNotepad(
  stepId: OnboardingStepId,
  isPlayingDemo: boolean,
  soundTryUnlocked: boolean,
): boolean {
  if (stepId !== 'sound') return true;
  if (isPlayingDemo) return false;
  return soundTryUnlocked;
}

export interface OnboardingSoundEvent {
  index: number;
  char: string;
  delayMs: number;
  elapsedMs: number;
  soundKind: KeyStrokeKind;
  visibleTextAfter: string;
}

/**
 * Generates deterministic ~80 WPM typing schedule for the onboarding sound preview:
 * - 80 WPM * 5 chars/word = 400 chars/min = 150ms average interval per char
 * - Ends with an `enter` sound event whose `visibleTextAfter` preserves the exact
 *   sentence without appending a newline so Enter audio plays silently in layout.
 */
export function buildOnboardingSoundEvents(
  sentence: string = ONBOARDING_SOUND_SENTENCE,
  wpm: number = ONBOARDING_WPM,
): OnboardingSoundEvent[] {
  const safeWpm = Math.max(12, wpm);
  const baseCharMs = Math.round(60000 / (safeWpm * 5)); // 150ms at 80 WPM
  const events: OnboardingSoundEvent[] = [];
  let elapsedMs = 0;

  for (let i = 0; i < sentence.length; i++) {
    const ch = sentence[i];
    // Subtle natural cadence variation while maintaining exact target WPM total budget
    const factor =
      ch === ' '
        ? 1.08
        : ch === '.' || ch === ','
          ? 1.24
          : i % 3 === 0
            ? 0.92
            : i % 3 === 1
              ? 1.0
              : 1.02;
    const delayMs = i === 0 ? Math.round(baseCharMs * 0.35) : Math.round(baseCharMs * factor);
    elapsedMs += delayMs;
    events.push({
      index: i,
      char: ch,
      delayMs,
      elapsedMs,
      soundKind: ch === ' ' ? 'space' : 'char',
      visibleTextAfter: sentence.slice(0, i + 1),
    });
  }

  const enterDelay = Math.round(baseCharMs * 1.15);
  elapsedMs += enterDelay;
  events.push({
    index: sentence.length,
    char: 'Enter',
    delayMs: enterDelay,
    elapsedMs,
    soundKind: 'enter',
    visibleTextAfter: sentence,
  });

  return events;
}

export function getOnboardingDefaultScratchpadText(userName: string): string {
  const clean = userName.trim();
  return clean
    ? `hi ${clean},\n\ntry typing here as you tune how neuron looks, feels, and sounds.`
    : 'try typing here as you tune how neuron looks, feels, and sounds.';
}
