import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeOfflineGrammar } from './grammarRules';
import { applyHarperSuggestionToText } from './harperEngine';

test('analyzeOfflineGrammar catches broken-English subject-verb, quantifier, modal, and contraction grammar errors', () => {
  const text =
    'she dont like two apple and me and him is late. there is many problems and he can\'t able to come.';
  const issues = analyzeOfflineGrammar(text, text, {}, true);

  const byWord = new Map(issues.map((i) => [i.word.toLowerCase(), i]));

  assert.equal(byWord.get('dont')?.suggestions[0]?.text, "don't");
  assert.equal(byWord.get('apple')?.suggestions[0]?.text, 'apples');
  assert.equal(byWord.get('me and him')?.suggestions[0]?.text, 'he and I');
  assert.ok(
    issues.some(
      (i) =>
        i.ruleKey === 'SubjectVerbAgreement' &&
        i.word === 'is' &&
        i.suggestions[0]?.text === 'are',
    ),
  );
  assert.ok(
    issues.some(
      (i) =>
        i.ruleKey === 'ThereIsAreAgreement' &&
        i.word === 'is' &&
        i.suggestions[0]?.text === 'are',
    ),
  );
  assert.ok(
    issues.some(
      (i) =>
        i.ruleKey === 'ModalVerbForm' &&
        i.word.toLowerCase() === "can't able to",
    ),
  );
});

test('analyzeOfflineGrammar detects confusables, double comparatives, double negatives, and did+past', () => {
  const s1 = 'She did not went because it is more better then yesterday.';
  const issues1 = analyzeOfflineGrammar(s1, s1, {}, true);
  assert.ok(issues1.some((i) => i.word === 'more better' && i.suggestions[0]?.text === 'better'));
  assert.ok(issues1.some((i) => i.word === 'then' && i.suggestions[0]?.text === 'than'));

  const s2 = "We didn't went nowhere and your welcome.";
  const issues2 = analyzeOfflineGrammar(s2, s2, {}, true);
  const went = issues2.find((i) => i.word === 'went');
  assert.ok(went);
  assert.equal(went?.suggestions[0]?.text, 'go');
  assert.equal(
    applyHarperSuggestionToText(s2, went!, went!.suggestions[0]).nextText,
    "We didn't go nowhere and your welcome.",
  );
  assert.ok(issues2.some((i) => i.word === 'nowhere' && i.suggestions[0]?.text === 'anywhere'));
  assert.ok(issues2.some((i) => i.word === 'your' && i.suggestions[0]?.text === "you're"));
});

test('analyzeOfflineGrammar respects global grammarEnabled flag and per-rule overrides', () => {
  const s = 'she dont like two apple';
  assert.equal(analyzeOfflineGrammar(s, s, {}, false).length, 0);

  const withoutQuant = analyzeOfflineGrammar(
    s,
    s,
    { QuantifierNounAgreement: false },
    true,
  );
  assert.equal(
    withoutQuant.some((i) => i.ruleKey === 'QuantifierNounAgreement'),
    false,
  );
  assert.equal(
    withoutQuant.some((i) => i.ruleKey === 'MissingApostrophe'),
    true,
  );
});

test('catches compound pronouns, There\'s plural agreement, Fewer/plural noun agreement, and real-word weak/abut typos without false positives', () => {
  const meAndHim = analyzeOfflineGrammar('Me and him went to the store.', 'Me and him went to the store.', {}, true);
  assert.ok(meAndHim.some((i) => i.ruleKey === 'PronounCase' && i.suggestions[0]?.text === 'He and I'));

  const meAndFriend = analyzeOfflineGrammar('me and my friend tested it yesterday.', 'me and my friend tested it yesterday.', {}, true);
  assert.ok(meAndFriend.some((i) => i.ruleKey === 'PronounCase' && i.suggestions[0]?.text === 'My friend and I'));

  // Object position must NOT be flagged
  const objPron = analyzeOfflineGrammar('For me and my friend it worked well.', 'For me and my friend it worked well.', {}, true);
  assert.equal(objPron.some((i) => i.ruleKey === 'PronounCase'), false);

  const theresReasons = analyzeOfflineGrammar("There's many reasons why.", "There's many reasons why.", {}, true);
  assert.ok(theresReasons.some((i) => i.ruleKey === 'ThereIsAreAgreement' && i.suggestions[0]?.text === 'There are'));

  const theresOptions = analyzeOfflineGrammar("There's many options.", "There's many options.", {}, true);
  assert.ok(theresOptions.some((i) => i.ruleKey === 'ThereIsAreAgreement' && i.suggestions[0]?.text === 'There are'));

  const fewerWas = analyzeOfflineGrammar('Fewer people was there.', 'Fewer people was there.', {}, true);
  assert.ok(fewerWas.some((i) => i.ruleKey === 'SubjectVerbAgreement' && i.word === 'was' && i.suggestions[0]?.text === 'were'));

  const fewerInLine = analyzeOfflineGrammar('Fewer people was in line.', 'Fewer people was in line.', {}, true);
  assert.ok(fewerInLine.some((i) => i.ruleKey === 'SubjectVerbAgreement' && i.word === 'was' && i.suggestions[0]?.text === 'were'));

  const bagsWas = analyzeOfflineGrammar('The bags was heavy.', 'The bags was heavy.', {}, true);
  assert.ok(bagsWas.some((i) => i.ruleKey === 'SubjectVerbAgreement' && i.word === 'was' && i.suggestions[0]?.text === 'were'));

  // Preposition stranding, distributive singular "neither of us was", and prepositional object "one of the bags was" stay clean
  assert.equal(analyzeOfflineGrammar('Who did you give it to?', 'Who did you give it to?', {}, true).length, 0);
  assert.equal(analyzeOfflineGrammar('Neither of us was happy.', 'Neither of us was happy.', {}, true).length, 0);
  assert.equal(analyzeOfflineGrammar('One of the bags was heavy.', 'One of the bags was heavy.', {}, true).length, 0);

  const weakAndAbut = analyzeOfflineGrammar(
    'I started notes last weak and think abut my day.',
    'I started notes last weak and think abut my day.',
    {},
    true,
  );
  assert.ok(weakAndAbut.some((i) => i.word === 'weak' && i.suggestions[0]?.text === 'week'));
  assert.ok(weakAndAbut.some((i) => i.word === 'abut' && i.suggestions[0]?.text === 'about'));

  // Valid physical verb "abut" and adjective phrase "last weak link" must stay clean
  assert.equal(analyzeOfflineGrammar('Two gardens abut each other.', 'Two gardens abut each other.', {}, true).length, 0);
  assert.equal(analyzeOfflineGrammar('That was the last weak link.', 'That was the last weak link.', {}, true).length, 0);
});
