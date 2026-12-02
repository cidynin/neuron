import type { HarperSuggestion, NeuronLintIssue } from './harperEngine';

export interface OfflineGrammarRuleDef {
  key: string;
  description: string;
  category: 'grammar' | 'style' | 'punctuation';
  defaultEnabled: boolean;
}

export const OFFLINE_GRAMMAR_RULE_DEFS: OfflineGrammarRuleDef[] = [
  {
    key: 'SubjectVerbAgreement',
    description:
      'Checks subject-verb agreement with pronouns and subjects (e.g., "she go", "they is", "he don\'t").',
    category: 'grammar',
    defaultEnabled: true,
  },
  {
    key: 'PronounCase',
    description:
      'Flags object pronouns used in compound subjects (e.g., "me and him are" -> "he and I are").',
    category: 'grammar',
    defaultEnabled: true,
  },
  {
    key: 'ThereIsAreAgreement',
    description:
      'Checks singular/plural verb agreement after "there is/are/was/were" (e.g., "there is many").',
    category: 'grammar',
    defaultEnabled: true,
  },
  {
    key: 'QuantifierNounAgreement',
    description:
      'Checks singular/plural noun agreement after numbers and quantifiers (e.g., "two apple", "every students").',
    category: 'grammar',
    defaultEnabled: true,
  },
  {
    key: 'ModalVerbForm',
    description:
      'Fixes wrong verb forms after "did/does/do", "have/has/had", "can\'t able to", and "could of".',
    category: 'grammar',
    defaultEnabled: true,
  },
  {
    key: 'MissingApostrophe',
    description:
      'Detects contractions missing apostrophes (e.g., "dont", "cant", "didnt", "youre", "theyre").',
    category: 'punctuation',
    defaultEnabled: true,
  },
  {
    key: 'CommonConfusables',
    description:
      'Catches confusable words in context ("your/you\'re", "their/there", "its/it\'s", "then/than", "loose/lose", "alot").',
    category: 'grammar',
    defaultEnabled: true,
  },
  {
    key: 'GrammarRedundancy',
    description:
      'Flags double comparatives ("more better"), double negatives ("don\'t know nothing"), and redundant phrases.',
    category: 'style',
    defaultEnabled: true,
  },
];

function matchCase(sample: string, target: string): string {
  if (!sample || !target) return target;
  if (sample.length > 1 && sample === sample.toUpperCase()) {
    return target.toUpperCase();
  }
  if (
    sample[0] === sample[0].toUpperCase() &&
    sample[0] !== sample[0].toLowerCase()
  ) {
    return target[0].toUpperCase() + target.slice(1);
  }
  return target;
}

function makeIssue(
  ruleKey: string,
  kindPretty: string,
  start: number,
  end: number,
  word: string,
  message: string,
  replacements: string[],
): NeuronLintIssue {
  const unique = Array.from(new Set(replacements.filter((r) => r !== word)));
  const suggestions: HarperSuggestion[] = unique.map((text) => ({
    kind: 'replace',
    text,
    label: text,
  }));
  return {
    id: `offline-${ruleKey}-${start}-${end}-${word}`,
    start,
    end,
    word,
    normalized: word.toLowerCase(),
    kind: kindPretty,
    kindPretty,
    message,
    severity: 'grammar',
    ruleKey,
    suggestions,
  };
}

function isRuleEnabled(
  ruleKey: string,
  overrides: Record<string, boolean>,
): boolean {
  if (typeof overrides[ruleKey] === 'boolean') {
    return overrides[ruleKey];
  }
  return true;
}

const THIRD_SING_VERB_FIX: Record<string, string> = {
  are: 'is',
  were: 'was',
  have: 'has',
  do: 'does',
  "don't": "doesn't",
  'don’t': "doesn't",
  go: 'goes',
  like: 'likes',
  want: 'wants',
  need: 'needs',
  make: 'makes',
  take: 'takes',
  come: 'comes',
  know: 'knows',
  think: 'thinks',
  say: 'says',
  get: 'gets',
  see: 'sees',
  work: 'works',
  look: 'looks',
  seem: 'seems',
  feel: 'feels',
  try: 'tries',
  eat: 'eats',
  play: 'plays',
  live: 'lives',
  love: 'loves',
  hate: 'hates',
  walk: 'walks',
  run: 'runs',
  talk: 'talks',
  read: 'reads',
  write: 'writes',
  sleep: 'sleeps',
  mean: 'means',
  keep: 'keeps',
  stay: 'stays',
  help: 'helps',
  ask: 'asks',
  believe: 'believes',
  belong: 'belongs',
  depend: 'depends',
};

const PLURAL_BASE_VERB_FIX: Record<string, string> = {
  is: 'are',
  was: 'were',
  has: 'have',
  does: 'do',
  "doesn't": "don't",
  'doesn’t': "don't",
  goes: 'go',
  likes: 'like',
  wants: 'want',
  needs: 'need',
  makes: 'make',
  takes: 'take',
  comes: 'come',
  knows: 'know',
  thinks: 'think',
  says: 'say',
  gets: 'get',
  sees: 'see',
  works: 'work',
  looks: 'look',
  seems: 'seem',
  feels: 'feel',
  tries: 'try',
  eats: 'eat',
  plays: 'play',
  lives: 'live',
  loves: 'love',
  hates: 'hate',
  walks: 'walk',
  runs: 'run',
  talks: 'talk',
  reads: 'read',
  writes: 'write',
  sleeps: 'sleep',
};

const FIRST_SING_VERB_FIX: Record<string, string> = {
  is: 'am',
  are: 'am',
  were: 'was',
  has: 'have',
  does: 'do',
  "doesn't": "don't",
  'doesn’t': "don't",
  goes: 'go',
  likes: 'like',
  wants: 'want',
  needs: 'need',
  makes: 'make',
  takes: 'take',
  comes: 'come',
  knows: 'know',
  thinks: 'think',
  says: 'say',
  gets: 'get',
  sees: 'see',
  works: 'work',
  walks: 'walk',
};

const MISSING_APOSTROPHE_MAP: Record<string, { fixed: string; alwaysCase?: boolean }> = {
  dont: { fixed: "don't" },
  doesnt: { fixed: "doesn't" },
  didnt: { fixed: "didn't" },
  cant: { fixed: "can't" },
  wont: { fixed: "won't" },
  isnt: { fixed: "isn't" },
  arent: { fixed: "aren't" },
  wasnt: { fixed: "wasn't" },
  werent: { fixed: "weren't" },
  hasnt: { fixed: "hasn't" },
  havent: { fixed: "haven't" },
  hadnt: { fixed: "hadn't" },
  wouldnt: { fixed: "wouldn't" },
  couldnt: { fixed: "couldn't" },
  shouldnt: { fixed: "shouldn't" },
  im: { fixed: "I'm", alwaysCase: true },
  ive: { fixed: "I've", alwaysCase: true },
  youre: { fixed: "you're" },
  theyre: { fixed: "they're" },
  thats: { fixed: "that's" },
  whats: { fixed: "what's" },
  whos: { fixed: "who's" },
  theres: { fixed: "there's" },
  heres: { fixed: "here's" },
  couldve: { fixed: "could've" },
  wouldve: { fixed: "would've" },
  shouldve: { fixed: "should've" },
  mustnt: { fixed: "mustn't" },
};

const DID_PAST_VERB_TO_BASE: Record<string, string> = {
  went: 'go',
  saw: 'see',
  ate: 'eat',
  came: 'come',
  knew: 'know',
  took: 'take',
  did: 'do',
  had: 'have',
  was: 'be',
  were: 'be',
  got: 'get',
  gave: 'give',
  made: 'make',
  said: 'say',
  told: 'tell',
  wrote: 'write',
  spoke: 'speak',
  ran: 'run',
  began: 'begin',
  broke: 'break',
  chosen: 'choose',
  drove: 'drive',
  flew: 'fly',
  forgot: 'forget',
  slept: 'sleep',
  bought: 'buy',
  brought: 'bring',
  thought: 'think',
  caught: 'catch',
  taught: 'teach',
  found: 'find',
  lost: 'lose',
  felt: 'feel',
  kept: 'keep',
  left: 'leave',
  met: 'meet',
  sent: 'send',
  spent: 'spend',
  understood: 'understand',
  liked: 'like',
  wanted: 'want',
  needed: 'need',
  worked: 'work',
  played: 'play',
  walked: 'walk',
  looked: 'look',
  happened: 'happen',
};

const HAVE_WRONG_PARTICIPLE_FIX: Record<string, string> = {
  went: 'gone',
  wrote: 'written',
  saw: 'seen',
  broke: 'broken',
  ate: 'eaten',
  took: 'taken',
  came: 'come',
  did: 'done',
  ran: 'run',
  began: 'begun',
  spoke: 'spoken',
  drove: 'driven',
  flew: 'flown',
  forgot: 'forgotten',
  gave: 'given',
  knew: 'known',
  stole: 'stolen',
  woke: 'woken',
  wore: 'worn',
  chose: 'chosen',
  fell: 'fallen',
  grew: 'grown',
  threw: 'thrown',
  swam: 'swum',
  sang: 'sung',
  drank: 'drunk',
  shook: 'shaken',
};

const COUNTABLE_SINGULAR_NOUNS: Record<string, string> = {
  apple: 'apples',
  banana: 'bananas',
  book: 'books',
  boy: 'boys',
  girl: 'girls',
  cat: 'cats',
  dog: 'dogs',
  car: 'cars',
  day: 'days',
  week: 'weeks',
  month: 'months',
  year: 'years',
  hour: 'hours',
  minute: 'minutes',
  second: 'seconds',
  friend: 'friends',
  student: 'students',
  teacher: 'teachers',
  person: 'people',
  child: 'children',
  man: 'men',
  woman: 'women',
  thing: 'things',
  idea: 'ideas',
  question: 'questions',
  answer: 'answers',
  problem: 'problems',
  issue: 'issues',
  reason: 'reasons',
  way: 'ways',
  time: 'times',
  place: 'places',
  word: 'words',
  letter: 'letters',
  sentence: 'sentences',
  note: 'notes',
  page: 'pages',
  box: 'boxes',
  house: 'houses',
  room: 'rooms',
  tree: 'trees',
  flower: 'flowers',
  star: 'stars',
  shoe: 'shoes',
  item: 'items',
  option: 'options',
  rule: 'rules',
  example: 'examples',
  mistake: 'mistakes',
  error: 'errors',
  step: 'steps',
};

const COUNTABLE_PLURAL_TO_SINGULAR: Record<string, string> = Object.fromEntries(
  Object.entries(COUNTABLE_SINGULAR_NOUNS).map(([s, p]) => [p, s]),
);

const PLURAL_QUANTIFIERS = new Set([
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'twenty',
  'hundred',
  'several',
  'many',
  'multiple',
  'few',
  'fewer',
  'both',
  'these',
  'those',
]);

const IRREGULAR_PLURAL_NOUNS = new Set([
  'people',
  'men',
  'women',
  'children',
  'feet',
  'teeth',
  'mice',
  'geese',
  'oxen',
]);

const KNOWN_PLURAL_NOUNS = new Set([
  ...Object.values(COUNTABLE_SINGULAR_NOUNS),
  ...IRREGULAR_PLURAL_NOUNS,
  'bags',
  'settings',
  'thoughts',
  'notes',
  'fonts',
  'sessions',
  'colors',
  'colours',
  'themes',
  'lines',
  'changes',
  'fixes',
  'details',
  'choices',
  'reasons',
  'options',
  'users',
  'members',
  'teams',
  'groups',
  'tools',
  'apps',
  'files',
  'results',
  'tests',
  'bugs',
  'words',
  'letters',
  'numbers',
  'cookies',
  'keys',
  'boxes',
  'clothes',
  'glasses',
  'scissors',
  'pants',
  'shorts',
  'jeans',
]);

const NON_PLURAL_S_WORDS = new Set([
  'this',
  'thus',
  'always',
  'sometimes',
  'perhaps',
  'news',
  'less',
  'unless',
  'yes',
  'his',
  'hers',
  'ours',
  'yours',
  'theirs',
  'its',
  'towards',
  'across',
  'besides',
  'plus',
  'series',
  'species',
  'means',
  'crossroads',
  'headquarters',
  'lens',
  'bus',
  'gas',
  'atlas',
  'canvas',
  'chaos',
  'focus',
  'status',
  'bonus',
  'campus',
  'virus',
  'genius',
  'crisis',
  'basis',
  'axis',
  'thesis',
  'analysis',
  'diagnosis',
  'synthesis',
  'hypothesis',
  'ellipsis',
  'politics',
  'ethics',
  'economics',
  'physics',
  'mathematics',
  'statistics',
  'linguistics',
  'analytics',
  'genetics',
  'athletics',
  'gymnastics',
  'electronics',
  'diabetes',
  'rabies',
  'measles',
  'mumps',
  'class',
  'glass',
  'grass',
  'pass',
  'boss',
  'loss',
  'mess',
  'dress',
  'stress',
  'press',
  'guess',
  'success',
  'process',
  'progress',
  'business',
  'address',
  'access',
  'cross',
  'toss',
  'miss',
  'kiss',
]);

function isLikelyPluralNoun(tokenLower: string): boolean {
  if (!tokenLower) return false;
  if (KNOWN_PLURAL_NOUNS.has(tokenLower)) return true;
  if (NON_PLURAL_S_WORDS.has(tokenLower)) return false;
  if (/^\d+$/.test(tokenLower) && Number(tokenLower) > 1) return true;
  if (
    tokenLower.length >= 4 &&
    tokenLower.endsWith('s') &&
    !tokenLower.endsWith('ss') &&
    !tokenLower.endsWith('us') &&
    !tokenLower.endsWith('is') &&
    !tokenLower.endsWith('ics') &&
    !tokenLower.endsWith('ness') &&
    !tokenLower.endsWith('ous')
  ) {
    return true;
  }
  return false;
}

const PREP_BEFORE_RE =
  /\b(?:of|in|on|at|for|from|with|by|to|into|onto|about|around|between|among|under|over|near|against|after|before|during|through|without|there)\s+$/i;

/**
 * 100% client-side, zero-external-API English grammar detector modeled after Grammarly rules.
 * Complements Harper WASM by catching broken-English agreement, pronoun case, missing apostrophes,
 * quantifier/noun mismatches, existential "there is/are", and common confusables.
 */
export function analyzeOfflineGrammar(
  maskedText: string,
  plainText: string,
  userOverrides: Record<string, boolean> = {},
  grammarEnabled = true,
): NeuronLintIssue[] {
  if (!grammarEnabled || !maskedText.trim()) return [];
  const issues: NeuronLintIssue[] = [];
  const text = maskedText;

  // 1. Pronoun & subject-verb agreement
  if (isRuleEnabled('SubjectVerbAgreement', userOverrides)) {
    const singRe =
      /\b(he|she|it|everyone|everybody|someone|somebody|anyone|anybody|nobody|nothing|everything)\s+(are|were|have|do|don['’]t|go|like|want|need|make|take|come|know|think|say|get|see|work|look|seem|feel|try|eat|play|live|love|hate|walk|run|talk|read|write|sleep|mean|keep|stay|help|ask|believe|belong|depend)\b/gi;
    let m: RegExpExecArray | null;
    while ((m = singRe.exec(text)) !== null) {
      const subj = m[1];
      const verb = m[2];
      const verbLower = verb.toLowerCase();
      // Avoid flagging polite subjunctive "if it were..." / "wish he were"
      const beforeCtx = text.slice(Math.max(0, m.index - 16), m.index).toLowerCase();
      if (verbLower === 'were' && /\b(if|wish|though|suppose)\s*$/.test(beforeCtx)) {
        continue;
      }
      const fix = THIRD_SING_VERB_FIX[verbLower];
      if (!fix) continue;
      const vStart = m.index + m[0].length - verb.length;
      const vEnd = vStart + verb.length;
      const originalVerb = plainText.slice(vStart, vEnd);
      issues.push(
        makeIssue(
          'SubjectVerbAgreement',
          'Agreement',
          vStart,
          vEnd,
          originalVerb,
          `With singular subject "${subj}", use "${fix}" instead of "${originalVerb}".`,
          [matchCase(originalVerb, fix)],
        ),
      );
    }

    const iVerbRe =
      /\b(i)\s+(is|are|were|has|does|doesn['’]t|goes|likes|wants|needs|makes|takes|comes|knows|thinks|says|gets|sees|works|walks)\b/gi;
    while ((m = iVerbRe.exec(text)) !== null) {
      const verb = m[2];
      const beforeCtx = text.slice(Math.max(0, m.index - 16), m.index).toLowerCase();
      if (verb.toLowerCase() === 'were' && /\b(if|wish|though)\s*$/.test(beforeCtx)) {
        continue;
      }
      const fix = FIRST_SING_VERB_FIX[verb.toLowerCase()];
      if (!fix) continue;
      const vStart = m.index + m[0].length - verb.length;
      const vEnd = vStart + verb.length;
      const originalVerb = plainText.slice(vStart, vEnd);
      issues.push(
        makeIssue(
          'SubjectVerbAgreement',
          'Agreement',
          vStart,
          vEnd,
          originalVerb,
          `With subject "I", use "${fix}" instead of "${originalVerb}".`,
          [matchCase(originalVerb, fix)],
        ),
      );
    }

    const pluralVerbRe =
      /\b(you|we|they)\s+(is|was|has|does|doesn['’]t|goes|likes|wants|needs|makes|takes|comes|knows|thinks|says|gets|sees|works|looks|seems|feels|tries|eats|plays|lives|loves|hates|walks|runs|talks|reads|writes|sleeps)\b/gi;
    while ((m = pluralVerbRe.exec(text)) !== null) {
      const subj = m[1];
      const verb = m[2];
      const fix = PLURAL_BASE_VERB_FIX[verb.toLowerCase()];
      if (!fix) continue;
      const vStart = m.index + m[0].length - verb.length;
      const vEnd = vStart + verb.length;
      const originalVerb = plainText.slice(vStart, vEnd);
      issues.push(
        makeIssue(
          'SubjectVerbAgreement',
          'Agreement',
          vStart,
          vEnd,
          originalVerb,
          `With plural subject "${subj}", use "${fix}" instead of "${originalVerb}".`,
          [matchCase(originalVerb, fix)],
        ),
      );
    }

    // Compound subjects followed by singular `is` / `was` / `has` / `does`
    const compoundRe =
      /\b((?:he|she|we|they|you|I|him|her|me)\s+and\s+(?:he|she|we|they|you|I|him|her|me))\s+(is|was|has|does|goes)\b/gi;
    while ((m = compoundRe.exec(text)) !== null) {
      const verb = m[2];
      const fix = PLURAL_BASE_VERB_FIX[verb.toLowerCase()];
      if (!fix) continue;
      const vStart = m.index + m[0].length - verb.length;
      const vEnd = vStart + verb.length;
      const originalVerb = plainText.slice(vStart, vEnd);
      issues.push(
        makeIssue(
          'SubjectVerbAgreement',
          'Agreement',
          vStart,
          vEnd,
          originalVerb,
          `Compound subjects take the plural verb "${fix}" instead of "${originalVerb}".`,
          [matchCase(originalVerb, fix)],
        ),
      );
    }

    // Plural quantifier + plural noun + singular verb ("Fewer people was there.", "Many options is...")
    const quantSubjVerbRe =
      /\b(fewer|few|many|several|both|these|those|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+([a-z]{3,})\s+(is|was|has|does|doesn['’]t)\b/gi;
    while ((m = quantSubjVerbRe.exec(text)) !== null) {
      const quant = m[1];
      const nounRaw = m[2];
      const verb = m[3];
      const qLower = quant.toLowerCase();
      if (/^\d+$/.test(qLower) && Number(qLower) <= 1) continue;
      // Require noun to be lowercase (avoid proper nouns / titles) and genuinely plural
      if (nounRaw[0] !== nounRaw[0].toLowerCase()) continue;
      if (!isLikelyPluralNoun(nounRaw.toLowerCase())) continue;
      const beforeChunk = text.slice(Math.max(0, m.index - 24), m.index);
      if (PREP_BEFORE_RE.test(beforeChunk)) continue;

      const fix = PLURAL_BASE_VERB_FIX[verb.toLowerCase()];
      if (!fix) continue;
      const vStart = m.index + m[0].length - verb.length;
      const vEnd = vStart + verb.length;
      const originalVerb = plainText.slice(vStart, vEnd);
      issues.push(
        makeIssue(
          'SubjectVerbAgreement',
          'Agreement',
          vStart,
          vEnd,
          originalVerb,
          `With plural subject "${quant} ${nounRaw}", use "${fix}" instead of "${originalVerb}".`,
          [matchCase(originalVerb, fix)],
        ),
      );
    }

    // Determiner + plural noun + singular verb ("The bags was heavy.", "My friends is...")
    const detPluralVerbRe =
      /\b(the|my|our|your|their|his|her|some|all)\s+([a-z]{3,})\s+(is|was|has|does|doesn['’]t)\b/gi;
    while ((m = detPluralVerbRe.exec(text)) !== null) {
      const det = m[1];
      const nounRaw = m[2];
      const verb = m[3];
      // Require lowercase plural noun (avoid proper-noun phrases like "The Beatles was")
      if (nounRaw[0] !== nounRaw[0].toLowerCase()) continue;
      if (!isLikelyPluralNoun(nounRaw.toLowerCase())) continue;
      const beforeChunk = text.slice(Math.max(0, m.index - 24), m.index);
      if (PREP_BEFORE_RE.test(beforeChunk)) continue;

      const fix = PLURAL_BASE_VERB_FIX[verb.toLowerCase()];
      if (!fix) continue;
      const vStart = m.index + m[0].length - verb.length;
      const vEnd = vStart + verb.length;
      const originalVerb = plainText.slice(vStart, vEnd);
      issues.push(
        makeIssue(
          'SubjectVerbAgreement',
          'Agreement',
          vStart,
          vEnd,
          originalVerb,
          `With plural subject "${det} ${nounRaw}", use "${fix}" instead of "${originalVerb}".`,
          [matchCase(originalVerb, fix)],
        ),
      );
    }
  }

  // 2. Pronoun case in compound subjects ("me and him", "me and my friend", "her and me")
  if (isRuleEnabled('PronounCase', userOverrides)) {
    const verbAfterSubject =
      "(?:am|are|is|were|was|have|has|had|will|won['’]t|would|wouldn['’]t|can|can['’]t|could|couldn['’]t|should|shouldn['’]t|might|must|may|did|didn['’]t|do|don['’]t|go|went|come|came|see|saw|make|made|get|got|take|took|give|gave|find|found|keep|kept|leave|left|tell|told|say|said|ask|asked|think|thought|feel|felt|try|tried|start|started|work|worked|play|played|test|tested|look|looked|want|wanted|need|needed|like|liked|love|loved|decide|decided|notice|noticed|build|built|write|wrote|read|run|ran|eat|ate|sleep|slept|[a-z]{3,}ed)";
    const otherSubjectAtom =
      "(?:him|her|them|you|he|she|(?:my|our|your|his|her|their|the|this|that)\\s+[A-Za-z]+|[A-Z][a-z]+)";
    const pronRe = new RegExp(
      `(?:^|[.!?]\\s+|[,;]\\s+|\\b(?:and|but|or|so|because|while|when|if|although|though|since|that)\\s+)(me\\s+and\\s+${otherSubjectAtom}|(?:him|her|them)\\s+and\\s+(?:me|I)|(?:you|(?:my|our|your|his|her|their|the)\\s+[A-Za-z]+)\\s+and\\s+me)\\s+${verbAfterSubject}\\b`,
      'gi',
    );
    let m: RegExpExecArray | null;
    while ((m = pronRe.exec(text)) !== null) {
      const phrase = m[1];
      const pStart = m.index + m[0].indexOf(phrase);
      const pEnd = pStart + phrase.length;
      const beforeChunk = text.slice(Math.max(0, pStart - 24), pStart);
      if (PREP_BEFORE_RE.test(beforeChunk)) continue;

      const original = plainText.slice(pStart, pEnd);
      const origTrim = original.trim();
      let replacement = 'they and I';

      const meFirst = origTrim.match(/^me\s+and\s+(.+)$/i);
      const meLast = origTrim.match(/^(.+)\s+and\s+(?:me|I)$/i);
      if (meFirst) {
        const partner = meFirst[1].trim();
        const pLow = partner.toLowerCase();
        if (pLow === 'him' || pLow === 'he') replacement = 'he and I';
        else if (pLow === 'her' || pLow === 'she') replacement = 'she and I';
        else if (pLow === 'them' || pLow === 'they') replacement = 'they and I';
        else if (pLow === 'you') replacement = 'you and I';
        else replacement = `${partner} and I`;
      } else if (meLast) {
        const partner = meLast[1].trim();
        const pLow = partner.toLowerCase();
        if (pLow === 'him' || pLow === 'he') replacement = 'he and I';
        else if (pLow === 'her' || pLow === 'she') replacement = 'she and I';
        else if (pLow === 'them' || pLow === 'they') replacement = 'they and I';
        else if (pLow === 'you') replacement = 'you and I';
        else replacement = `${partner} and I`;
      }

      const atSentenceStart =
        pStart === 0 || /(?:^|[.!?]\s+)$/.test(plainText.slice(0, pStart));
      if (atSentenceStart || /^[A-Z]/.test(original)) {
        replacement = replacement[0].toUpperCase() + replacement.slice(1);
      }
      issues.push(
        makeIssue(
          'PronounCase',
          'Grammar',
          pStart,
          pEnd,
          original,
          `Use subject pronouns ("${replacement}") when acting as the subject of a clause.`,
          [replacement],
        ),
      );
    }
  }

  // 3. Existential "there is / there's / there are" agreement
  if (isRuleEnabled('ThereIsAreAgreement', userOverrides)) {
    const thereSingRe =
      /\b(there(?:\s+(?:is|was)|['’]s))\s+([a-z0-9]+(?:\s+[a-z0-9]+)?)/gi;
    const singularIndefiniteSkip = new Set([
      'a',
      'an',
      'one',
      'no',
      'every',
      'each',
      'this',
      'that',
      'another',
      'some',
      'someone',
      'somebody',
      'something',
      'anyone',
      'anybody',
      'anything',
      'everyone',
      'everybody',
      'everything',
      'nobody',
      'nothing',
      'much',
      'little',
      'plenty',
    ]);
    const adverbLeadWords = new Set([
      'always',
      'still',
      'never',
      'only',
      'just',
      'really',
      'already',
      'almost',
      'even',
      'also',
      'often',
      'sometimes',
      'perhaps',
      'not',
      'now',
      'usually',
    ]);
    let m: RegExpExecArray | null;
    while ((m = thereSingRe.exec(text)) !== null) {
      const phrase = m[1];
      const afterTokens = m[2].toLowerCase().split(/\s+/);
      const firstWord = afterTokens[0] ?? '';
      const secondWord = afterTokens[1] ?? '';
      if (singularIndefiniteSkip.has(firstWord)) {
        continue;
      }
      if (adverbLeadWords.has(firstWord)) {
        const secondPlural =
          PLURAL_QUANTIFIERS.has(secondWord) ||
          KNOWN_PLURAL_NOUNS.has(secondWord);
        if (!secondPlural) continue;
      }

      const isPluralPhrase =
        PLURAL_QUANTIFIERS.has(firstWord) ||
        isLikelyPluralNoun(firstWord) ||
        PLURAL_QUANTIFIERS.has(secondWord) ||
        KNOWN_PLURAL_NOUNS.has(secondWord);

      if (isPluralPhrase) {
        const lowerPhrase = phrase.toLowerCase();
        if (lowerPhrase.endsWith("'s") || lowerPhrase.endsWith('’s')) {
          const pStart = m.index;
          const pEnd = pStart + phrase.length;
          const original = plainText.slice(pStart, pEnd);
          issues.push(
            makeIssue(
              'ThereIsAreAgreement',
              'Agreement',
              pStart,
              pEnd,
              original,
              'Use "there are" before a plural noun phrase.',
              [matchCase(original, 'there are')],
            ),
          );
        } else {
          const verbMatch = phrase.match(/(is|was)$/i);
          const verb = verbMatch ? verbMatch[1] : 'is';
          const vStart = m.index + phrase.length - verb.length;
          const vEnd = vStart + verb.length;
          const original = plainText.slice(vStart, vEnd);
          const fix = verb.toLowerCase() === 'was' ? 'were' : 'are';
          issues.push(
            makeIssue(
              'ThereIsAreAgreement',
              'Agreement',
              vStart,
              vEnd,
              original,
              `Use "${fix}" before a plural noun phrase.`,
              [matchCase(original, fix)],
            ),
          );
        }
      }
    }

    const therePluralSingRe = /\bthere\s+(are|were)\s+(a|an)\b/gi;
    while ((m = therePluralSingRe.exec(text)) !== null) {
      const verb = m[1];
      const vStart = m.index + m[0].indexOf(verb);
      const vEnd = vStart + verb.length;
      const original = plainText.slice(vStart, vEnd);
      const fix = verb.toLowerCase() === 'were' ? 'was' : 'is';
      issues.push(
        makeIssue(
          'ThereIsAreAgreement',
          'Agreement',
          vStart,
          vEnd,
          original,
          `Use singular "${fix}" before "${m[2]}".`,
          [matchCase(original, fix)],
        ),
      );
    }
  }

  // 4. Quantifier + noun number agreement ("two apple", "every students")
  if (isRuleEnabled('QuantifierNounAgreement', userOverrides)) {
    const qRe =
      /\b(two|three|four|five|six|seven|eight|nine|ten|several|many|multiple|few|these|those|every|each|\d+)\s+([A-Za-z]+)\b/gi;
    let m: RegExpExecArray | null;
    while ((m = qRe.exec(text)) !== null) {
      const q = m[1];
      const noun = m[2];
      const qLower = q.toLowerCase();
      const nounLower = noun.toLowerCase();
      const nStart = m.index + m[0].length - noun.length;
      const nEnd = nStart + noun.length;
      const originalNoun = plainText.slice(nStart, nEnd);

      if (qLower === 'every' || qLower === 'each') {
        const singularFix = COUNTABLE_PLURAL_TO_SINGULAR[nounLower];
        if (singularFix) {
          issues.push(
            makeIssue(
              'QuantifierNounAgreement',
              'Agreement',
              nStart,
              nEnd,
              originalNoun,
              `Use the singular noun "${singularFix}" after "${q}".`,
              [matchCase(originalNoun, singularFix)],
            ),
          );
        }
      } else if (PLURAL_QUANTIFIERS.has(qLower) || (/^\d+$/.test(qLower) && Number(qLower) > 1)) {
        const pluralFix = COUNTABLE_SINGULAR_NOUNS[nounLower];
        if (pluralFix) {
          issues.push(
            makeIssue(
              'QuantifierNounAgreement',
              'Agreement',
              nStart,
              nEnd,
              originalNoun,
              `Use the plural noun "${pluralFix}" after "${q}".`,
              [matchCase(originalNoun, pluralFix)],
            ),
          );
        }
      }
    }
  }

  // 5. Modal & Auxiliary Verb Form ("can't able to", "didn't went", "am agree", "have went", "could of")
  if (isRuleEnabled('ModalVerbForm', userOverrides)) {
    let m: RegExpExecArray | null;

    const cantAbleRe = /\b(can['’]?t|cannot|couldn['’]?t|won['’]?t)\s+able\s+to\b/gi;
    while ((m = cantAbleRe.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const original = plainText.slice(start, end);
      const modal = m[1].toLowerCase();
      const alt = modal.startsWith('couldn')
        ? 'was not able to'
        : modal.startsWith('won')
          ? 'will not be able to'
          : 'cannot';
      const alt2 = modal.startsWith('couldn')
        ? "couldn't"
        : modal.startsWith('won')
          ? "won't be able to"
          : 'am not able to';
      issues.push(
        makeIssue(
          'ModalVerbForm',
          'Grammar',
          start,
          end,
          original,
          `Avoid pairing "${m[1]}" directly with "able to".`,
          [matchCase(original, alt), matchCase(original, alt2)],
        ),
      );
    }

    const doPastRe = /\b(didn['’]?t|doesn['’]?t|don['’]?t|did|does)\s+([A-Za-z]+)\b/gi;
    while ((m = doPastRe.exec(text)) !== null) {
      const aux = m[1];
      const verb = m[2];
      const vLower = verb.toLowerCase();
      const base = DID_PAST_VERB_TO_BASE[vLower] ?? PLURAL_BASE_VERB_FIX[vLower];
      if (!base || base === vLower) continue;
      // Avoid flagging "did well/good/bad" or "don't want to" (already base)
      const vStart = m.index + m[0].length - verb.length;
      const vEnd = vStart + verb.length;
      const originalVerb = plainText.slice(vStart, vEnd);
      issues.push(
        makeIssue(
          'ModalVerbForm',
          'Grammar',
          vStart,
          vEnd,
          originalVerb,
          `Use the base verb "${base}" after "${aux}".`,
          [matchCase(originalVerb, base)],
        ),
      );
    }

    const beAgreeRe = /\b(am|is|are|was|were)\s+(agree|disagree|belong|consist|depends)\b/gi;
    while ((m = beAgreeRe.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const original = plainText.slice(start, end);
      const aux = m[1].toLowerCase();
      const v = m[2].toLowerCase();
      const cleanVerb =
        (aux === 'is' && v !== 'depends') ? `${v}s` : v === 'depends' ? 'depends' : v;
      issues.push(
        makeIssue(
          'ModalVerbForm',
          'Grammar',
          start,
          end,
          original,
          `Do not combine "${m[1]}" with "${m[2]}".`,
          [matchCase(original, cleanVerb)],
        ),
      );
    }

    const havePartRe = /\b(have|has|had)\s+([A-Za-z]+)\b/gi;
    while ((m = havePartRe.exec(text)) !== null) {
      const part = m[2];
      const fix = HAVE_WRONG_PARTICIPLE_FIX[part.toLowerCase()];
      if (!fix) continue;
      const vStart = m.index + m[0].length - part.length;
      const vEnd = vStart + part.length;
      const original = plainText.slice(vStart, vEnd);
      issues.push(
        makeIssue(
          'ModalVerbForm',
          'Grammar',
          vStart,
          vEnd,
          original,
          `Use past participle "${fix}" after "${m[1]}".`,
          [matchCase(original, fix)],
        ),
      );
    }

    const modalOfRe = /\b(could|would|should|might|must)\s+of\b/gi;
    while ((m = modalOfRe.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const original = plainText.slice(start, end);
      const fix = `${m[1]} have`;
      issues.push(
        makeIssue(
          'ModalVerbForm',
          'Word Choice',
          start,
          end,
          original,
          `Did you mean "${fix}" instead of "${original}"?`,
          [matchCase(original, fix)],
        ),
      );
    }
  }

  // 6. Missing apostrophe contractions
  if (isRuleEnabled('MissingApostrophe', userOverrides)) {
    const apoRe = /\b([A-Za-z]+)\b/g;
    let m: RegExpExecArray | null;
    while ((m = apoRe.exec(text)) !== null) {
      const token = m[1];
      const lower = token.toLowerCase();
      const entry = MISSING_APOSTROPHE_MAP[lower];
      if (!entry) continue;
      // Only flag "cant" when not used as architectural/sloped noun ("cant of")
      if (lower === 'cant') {
        const after = text.slice(m.index + token.length, m.index + token.length + 5).toLowerCase();
        if (/^\s+of\b/.test(after)) continue;
      }
      const start = m.index;
      const end = start + token.length;
      const original = plainText.slice(start, end);
      const replacement = entry.alwaysCase ? entry.fixed : matchCase(original, entry.fixed);
      issues.push(
        makeIssue(
          'MissingApostrophe',
          'Punctuation',
          start,
          end,
          original,
          `Missing apostrophe in contraction: use "${replacement}".`,
          [replacement],
        ),
      );
    }
  }

  // 7. Common Confusables ("your welcome", "their is", "its a", "better then", "alot", "loose")
  if (isRuleEnabled('CommonConfusables', userOverrides)) {
    let m: RegExpExecArray | null;

    const yourToYoureRe = /\b(your)\s+(welcome|right|wrong|amazing|awesome|late|early|ready|the\s+best|correct|mistaken|kidding)\b/gi;
    while ((m = yourToYoureRe.exec(text)) !== null) {
      const yStart = m.index;
      const yEnd = yStart + m[1].length;
      const original = plainText.slice(yStart, yEnd);
      issues.push(
        makeIssue(
          'CommonConfusables',
          'Word Choice',
          yStart,
          yEnd,
          original,
          `Did you mean the contraction "you're" (you are)?`,
          [matchCase(original, "you're")],
        ),
      );
    }

    const theirThereRe = /\b(their)\s+(is|are|was|were|isn't|aren't|wasn't|weren't)\b/gi;
    while ((m = theirThereRe.exec(text)) !== null) {
      const tStart = m.index;
      const tEnd = tStart + m[1].length;
      const original = plainText.slice(tStart, tEnd);
      issues.push(
        makeIssue(
          'CommonConfusables',
          'Word Choice',
          tStart,
          tEnd,
          original,
          `Use "there" instead of possessive "their" before "${m[2]}".`,
          [matchCase(original, 'there')],
        ),
      );
    }

    const itsToContrRe = /\b(its)\s+(a|an|not|going\s+to|gonna|been|worth\s+it)\b/gi;
    while ((m = itsToContrRe.exec(text)) !== null) {
      const iStart = m.index;
      const iEnd = iStart + m[1].length;
      const original = plainText.slice(iStart, iEnd);
      issues.push(
        makeIssue(
          'CommonConfusables',
          'Word Choice',
          iStart,
          iEnd,
          original,
          `Did you mean "it's" (it is / it has)?`,
          [matchCase(original, "it's")],
        ),
      );
    }

    const thenThanRe = /\b(more|better|worse|rather|less|faster|slower|bigger|smaller|higher|lower|older|younger|greater|other|different|sooner|later|easier|harder)\s+(then)\b/gi;
    while ((m = thenThanRe.exec(text)) !== null) {
      const tStart = m.index + m[0].length - m[2].length;
      const tEnd = tStart + m[2].length;
      const original = plainText.slice(tStart, tEnd);
      issues.push(
        makeIssue(
          'CommonConfusables',
          'Word Choice',
          tStart,
          tEnd,
          original,
          `Use "than" for comparisons after "${m[1]}".`,
          [matchCase(original, 'than')],
        ),
      );
    }

    const spacedRe = /\b(alot|infact|eachother|aswell)\b/gi;
    const spacedMap: Record<string, string> = {
      alot: 'a lot',
      infact: 'in fact',
      eachother: 'each other',
      aswell: 'as well',
    };
    while ((m = spacedRe.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const original = plainText.slice(start, end);
      const fix = spacedMap[m[1].toLowerCase()];
      issues.push(
        makeIssue(
          'CommonConfusables',
          'Grammar',
          start,
          end,
          original,
          `"${fix}" should be written as two words.`,
          [matchCase(original, fix)],
        ),
      );
    }

    const looseRe = /\b(will|to|don['’]?t|doesn['’]?t|didn['’]?t|can['’]?t|might|may|would|could)\s+(loose)\b/gi;
    while ((m = looseRe.exec(text)) !== null) {
      const lStart = m.index + m[0].length - m[2].length;
      const lEnd = lStart + m[2].length;
      const original = plainText.slice(lStart, lEnd);
      issues.push(
        makeIssue(
          'CommonConfusables',
          'Word Choice',
          lStart,
          lEnd,
          original,
          `Did you mean the verb "lose" instead of adjective "loose"?`,
          [matchCase(original, 'lose')],
        ),
      );
    }

    // Time-expression real-word confusable: "last weak" / "next weak" / "this weak" -> "week"
    const weakTimeRe =
      /\b(?:(last|next)\s+(weak)(?=\s*(?:[,.;!?]|$|\b(?:and|but|or|so|for|when|while|before|after|since|until|as|at|on|in|i|we|you|they|he|she|it|there|here|that|which|is|was|has|had|will|would)\b))|this\s+(weak)(?=\s*(?:[,.;!?]|$|\b(?:and|but|or|so|i|we|you|they|he|she|it)\b))|(?:once|twice|\d+\s+times)\s+a\s+(weak)\b)/gi;
    while ((m = weakTimeRe.exec(text)) !== null) {
      const matchedWeak = m[2] ?? m[3] ?? m[4];
      if (!matchedWeak) continue;
      // Avoid flagging "the last weak <noun>" (noun check above already excludes following nouns)
      const beforeChunk = text.slice(Math.max(0, m.index - 8), m.index).toLowerCase();
      if (m[1] && /\bthe\s+$/.test(beforeChunk)) continue;
      const wStart = m.index + m[0].lastIndexOf(matchedWeak);
      const wEnd = wStart + matchedWeak.length;
      const original = plainText.slice(wStart, wEnd);
      issues.push(
        makeIssue(
          'CommonConfusables',
          'Word Choice',
          wStart,
          wEnd,
          original,
          `Did you mean "week" (time period) instead of "weak"?`,
          [matchCase(original, 'week')],
        ),
      );
    }

    // Real-word typo: "think abut" / "talk abut" / "abut me/them/..." -> "about"
    const abutBeforeVerbRe =
      /\b(think|thinking|thought|talk|talking|talked|know|knew|knowing|care|caring|cared|worry|worried|worrying|dream|dreaming|dreamed|dreamt|wonder|wondering|wondered|learn|learning|learned|hear|hearing|heard|read|reading|write|writing|wrote|ask|asking|asked|complain|complaining|complained|brag|bragging|bragged|joke|joking|joked|lie|lying|lied|argue|arguing|argued|speak|speaking|spoke|chat|chatting|chatted|excited|nervous|anxious|happy|sad|angry|upset|mad|curious|serious|sure|certain|sorry|passionate|all|how|what|nothing|something|everything|anything)\s+(abut)\b/gi;
    const matchedAbutStarts = new Set<number>();
    while ((m = abutBeforeVerbRe.exec(text)) !== null) {
      const aStart = m.index + m[0].length - m[2].length;
      const aEnd = aStart + m[2].length;
      matchedAbutStarts.add(aStart);
      const original = plainText.slice(aStart, aEnd);
      issues.push(
        makeIssue(
          'CommonConfusables',
          'Word Choice',
          aStart,
          aEnd,
          original,
          `Did you mean "about" instead of "abut"?`,
          [matchCase(original, 'about')],
        ),
      );
    }

    const abutObjRe =
      /\b(?:(?:tell|told|ask|asked|remind|reminded|warn|warned|inform|informed|teach|taught)\s+(?:me|you|him|her|us|them|someone|everyone|anyone|people|friends?)\s+(abut)\b|(abut)\s+(?:me|you|him|her|us|them|myself|yourself|himself|herself|ourselves|themselves|what|how|why|\d+\s+(?:seconds|minutes|hours|days|weeks|months|years|percent))\b)/gi;
    while ((m = abutObjRe.exec(text)) !== null) {
      const matched = m[1] ?? m[2];
      if (!matched) continue;
      const aStart = m[1] ? m.index + m[0].length - matched.length : m.index;
      if (matchedAbutStarts.has(aStart)) continue;
      const aEnd = aStart + matched.length;
      const original = plainText.slice(aStart, aEnd);
      issues.push(
        makeIssue(
          'CommonConfusables',
          'Word Choice',
          aStart,
          aEnd,
          original,
          `Did you mean "about" instead of "abut"?`,
          [matchCase(original, 'about')],
        ),
      );
    }
  }

  // 8. Redundancy, Double Comparatives & Double Negatives
  if (isRuleEnabled('GrammarRedundancy', userOverrides)) {
    let m: RegExpExecArray | null;

    const dblCompRe =
      /\bmore\s+(better|worse|taller|faster|slower|easier|harder|smarter|stronger|bigger|smaller|higher|lower|older|younger|cheaper|closer)\b/gi;
    while ((m = dblCompRe.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const original = plainText.slice(start, end);
      const fix = m[1];
      issues.push(
        makeIssue(
          'GrammarRedundancy',
          'Redundancy',
          start,
          end,
          original,
          `Remove redundant "more" before comparative "${fix}".`,
          [matchCase(original, fix)],
        ),
      );
    }

    const dblSupRe = /\bmost\s+(best|worst|tallest|fastest|easiest|hardest|biggest|smallest)\b/gi;
    while ((m = dblSupRe.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const original = plainText.slice(start, end);
      const fix = m[1];
      issues.push(
        makeIssue(
          'GrammarRedundancy',
          'Redundancy',
          start,
          end,
          original,
          `Remove redundant "most" before superlative "${fix}".`,
          [matchCase(original, fix)],
        ),
      );
    }

    const dblNegRe =
      /\b(?:don['’]?t|doesn['’]?t|didn['’]?t|can['’]?t|won['’]?t|isn['’]?t|aren['’]?t|wasn['’]?t|weren['’]?t|never)\s+(?:[A-Za-z]+\s+){0,2}(nothing|nobody|nowhere)\b/gi;
    const dblNegAlt: Record<string, string> = {
      nothing: 'anything',
      nobody: 'anybody',
      nowhere: 'anywhere',
    };
    while ((m = dblNegRe.exec(text)) !== null) {
      const neg = m[1];
      const start = m.index + m[0].length - neg.length;
      const end = start + neg.length;
      const original = plainText.slice(start, end);
      const fix = dblNegAlt[neg.toLowerCase()];
      issues.push(
        makeIssue(
          'GrammarRedundancy',
          'Grammar',
          start,
          end,
          original,
          `Avoid double negative: use "${fix}" instead of "${original}".`,
          [matchCase(original, fix)],
        ),
      );
    }

    const pleonasmRe = /\b(return\s+back|repeat\s+again|revert\s+back|very\s+unique)\b/gi;
    const pleonasmFix: Record<string, string> = {
      'return back': 'return',
      'repeat again': 'repeat',
      'revert back': 'revert',
      'very unique': 'unique',
    };
    while ((m = pleonasmRe.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const original = plainText.slice(start, end);
      const key = m[1].toLowerCase().replace(/\s+/g, ' ');
      const fix = pleonasmFix[key];
      if (!fix) continue;
      issues.push(
        makeIssue(
          'GrammarRedundancy',
          'Redundancy',
          start,
          end,
          original,
          `"${original}" is redundant — "${fix}" alone is clearer.`,
          [matchCase(original, fix)],
        ),
      );
    }
  }

  return issues;
}
