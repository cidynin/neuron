import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_SOUND_SENTENCE,
  ONBOARDING_STEPS,
  ONBOARDING_WPM,
  buildOnboardingSoundEvents,
  canEditOnboardingNotepad,
  getOnboardingDefaultScratchpadText,
} from './onboarding';

test('ONBOARDING_STEPS covers name, appearance, typography, and sound in order', () => {
  assert.deepEqual(
    ONBOARDING_STEPS.map((s) => s.id),
    ['name', 'appearance', 'typography', 'sound'],
  );
  assert.equal(ONBOARDING_STEPS[0].title, 'what can i call you?');
  assert.equal(ONBOARDING_WPM, 80);
});

test('buildOnboardingSoundEvents paces sentence near 80 WPM and plays enter without newline', () => {
  const events = buildOnboardingSoundEvents();
  assert.equal(events.length, ONBOARDING_SOUND_SENTENCE.length + 1);

  const charEvents = events.slice(0, -1);
  const enterEvent = events[events.length - 1];

  assert.equal(enterEvent.soundKind, 'enter');
  assert.equal(enterEvent.visibleTextAfter, ONBOARDING_SOUND_SENTENCE);
  assert.equal(enterEvent.visibleTextAfter.includes('\n'), false);

  // At 80 WPM (400 chars/min = ~6.67 chars/sec), 44 chars take ~6,500ms
  const charDurationMs = charEvents[charEvents.length - 1].elapsedMs;
  const effectiveWpm = (ONBOARDING_SOUND_SENTENCE.length / 5) / (charDurationMs / 60000);
  assert.ok(
    effectiveWpm >= ONBOARDING_WPM - 6 && effectiveWpm <= ONBOARDING_WPM + 6,
    `Expected ~${ONBOARDING_WPM} WPM, got ${effectiveWpm.toFixed(1)} WPM`,
  );

  // Space characters trigger 'space' sound kind
  const spaceIndices = [...ONBOARDING_SOUND_SENTENCE]
    .map((ch, idx) => (ch === ' ' ? idx : -1))
    .filter((idx) => idx >= 0);
  for (const idx of spaceIndices) {
    assert.equal(events[idx].soundKind, 'space');
  }
});

test('canEditOnboardingNotepad locks sound step during demo and until try button is pressed', () => {
  assert.equal(canEditOnboardingNotepad('name', false, false), true);
  assert.equal(canEditOnboardingNotepad('appearance', false, false), true);
  assert.equal(canEditOnboardingNotepad('typography', false, false), true);
  assert.equal(canEditOnboardingNotepad('sound', true, false), false);
  assert.equal(canEditOnboardingNotepad('sound', true, true), false);
  assert.equal(canEditOnboardingNotepad('sound', false, false), false);
  assert.equal(canEditOnboardingNotepad('sound', false, true), true);
});

test('getOnboardingDefaultScratchpadText personalizes only when userName is provided', () => {
  assert.equal(
    getOnboardingDefaultScratchpadText(''),
    'try typing here as you tune how neuron looks, feels, and sounds.',
  );
  assert.ok(
    getOnboardingDefaultScratchpadText('Ada').startsWith('hi Ada,'),
  );
});
