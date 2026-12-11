import { saysNothing } from '@orbit360/contract';

/**
 * A check of a comment while it is written: rules over the text, on the
 * device, that lower the chance of a writer being recognised and point at
 * wording that will not help the reader. It is advice: it never blocks, it
 * never rewrites, and a note never quotes the comment. It does not make a
 * comment anonymous.
 */

export const COMMENT_NOTE_CODES = [
  'IDENTIFIES_YOU',
  'NAMES_OTHERS',
  'HARSH',
  'ABSOLUTE',
  'SPECIFIC',
  'YOUR_PART',
  'VAGUE',
  'SHORT',
] as const;
export type CommentNoteCode = (typeof COMMENT_NOTE_CODES)[number];

export interface CommentNote {
  readonly code: CommentNoteCode;
  readonly label: string;
}

export const COMMENT_NOTE_LABELS: Readonly<Record<CommentNoteCode, string>> = {
  IDENTIFIES_YOU: 'Your name or role is in this',
  NAMES_OTHERS: 'Names someone else',
  HARSH: 'Strong wording',
  ABSOLUTE: 'Always or never, say how often',
  SPECIFIC: 'A date or a quote can point to you',
  YOUR_PART: 'What you did or said can point to you',
  VAGUE: 'General, say when or how',
  SHORT: 'Brief, an example helps',
};

/** What the check knows beside the text. Every name is one the reviewer's own assignments already show. */
export interface CommentContext {
  readonly reviewerName: string;
  readonly revieweeName: string;
  /** The other people this reviewer is reviewing. */
  readonly otherNames: readonly string[];
  /** Whether the reviewer answers as one of a group shown only combined. */
  readonly anonymous: boolean;
  /** The words of the questionnaire: a title in capitals is not a person. */
  readonly questionnaireWords: readonly string[];
}

/** The most notes shown at once. */
export const COMMENT_NOTES_MOST = 2;
/** The longest text the check reads; what lies beyond is not looked at. */
export const COMMENT_CHECK_MAX = 6000;

/** Given names that are also English words: alone they are not taken for a name. */
const NAME_WORDS = new Set(
  'will may mark grace joy faith hope rose bill art sue pat rich dawn summer'.split(
    ' ',
  ),
);
const PARTICLES = new Set(['bin', 'binte', 'bte', 's/o', 'd/o', 'a/l', 'a/p']);

const ROLE_PHRASES = [
  'as your manager',
  'as his manager',
  'as her manager',
  'as the team lead',
  'my direct report',
  'i hired',
  'when i interviewed',
  'in our one-to-one',
  'our 1:1',
  'i am the only',
  'as the only one',
  'when you reported to me',
  'i sit next to',
];

const HONORIFIC = /\b(?:Mr|Mrs|Ms|Mdm|Dr|Prof)\.?\s+[A-Z][a-z]+/;

const NOT_PEOPLE = new Set(
  [
    'monday tuesday wednesday thursday friday saturday sunday',
    'january february march april may june july august september october november december',
    'singapore google microsoft excel powerpoint teams slack zoom english mandarin malay tamil chinese',
    'new year hari raya deepavali national day',
    'i',
  ]
    .join(' ')
    .split(' '),
);

const HARSH_WORDS = [
  'idiot',
  'stupid',
  'useless',
  'lazy',
  'incompetent',
  'pathetic',
  'worthless',
  'hopeless',
  'clueless',
  'dumb',
  'moron',
  'liar',
  'loser',
  'toxic',
  'arrogant',
  'rubbish',
  'trash',
  'garbage',
  'disgusting',
  'waste of space',
  'waste of time',
  'joke of a',
  'bodoh',
  'goondu',
  'siao',
  'cannot make it',
];
/** Eight common swear words, by their stems: each is matched with its endings. */
const SWEAR_STEMS = [
  'fuck',
  'shit',
  'bitch',
  'bastard',
  'asshole',
  'arsehole',
  'crap',
  'damn',
];
const HARSH = new RegExp(
  `\\b(?:${HARSH_WORDS.join('|')}|(?:${SWEAR_STEMS.join('|')})(?:s|es|ed|ing|y|ty|er|ers)?)\\b`,
  'gi',
);
const NEGATION = /(?:\bnot|\bnever|\bisn't|\bisn’t|\bis not|\bfar from)(?:\s+\S+){0,2}\s+$/i;
/** A swear word before praise is emphasis, not an insult. */
const EMPHASIS =
  /^(?:\s+\S+)?\s+(?:good|great|fine|fast|sharp|smart|clever|helpful|strong|solid|impressive|brilliant|reliable|well)\b/i;

/**
 * How feedback is often written: with no subject at all ("Never replies",
 * "A bit arrogant when challenged"). Such a sentence is about the reviewee.
 * It opens with a word of frequency or degree, with a verb said of a third
 * person, or with the strong word itself before a joining word.
 */
const OPENS_WITHOUT_SUBJECT =
  /^(?:never|always|often|sometimes|rarely|seldom|usually|constantly|frequently|a bit|a little|quite|very|too|so|rather|really|just|is|was|can be|could be|tends|needs|seems|keeps|gave|made|did|does|has|had)\b/i;
const JOINING = /^\s*(?:$|[,.;:!?]|(?:and|or|but|when|if|at|in|on|with|about|to|towards|under|around)\b)/i;

const PERSON_WORDS = /\b(?:you|your|he|she|they|him|her|them)\b/i;
const ABSOLUTE = /\b(?:always|never)\b/i;

const MONTH =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';
const SPECIFIC: readonly RegExp[] = [
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}\\b`, 'i'),
  new RegExp(`\\b${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`, 'i'),
  /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/,
  new RegExp(`\\b(?:last|this|on)\\s+${DAY}\\b`, 'i'),
  /\b(?:yesterday|last night|this morning)\b/i,
  /\b\d{1,2}[:.]\d{2}\s?(?:am|pm)?\b|\b\d{1,2}\s?(?:am|pm)\b/i,
  /\b[A-Z]{2,6}-\d{1,6}\b/,
  /[\w.+-]+@[\w-]+\.[\w.-]+|(?:^|\s)@\w{2,}/,
  /["“](?:\S+\s+){3,}\S+["”]/,
];
/** The writer's own part in what is told: an exchange only the two of them had. */
const YOUR_PART: readonly RegExp[] = [
  /\b(?:I|me)\b(?:\s+\S+){0,3}\s+(?:told|asked|emailed|messaged|called|sent|met)\b/i,
  /\b(?:told|asked|emailed|messaged|called|sent|met)(?:\s+\S+){0,3}\s+(?:I|me)\b/i,
];

const VAGUE_PHRASES = [
  'good job',
  'keep it up',
  'well done',
  'great to work with',
  'nice person',
  'no issues',
  'all good',
  'needs improvement',
  'can do better',
  'should improve',
];
const GIVES_AN_EXAMPLE = /\b(?:because|when|for example|such as)\b|e\.g\.|\d/i;

const escaped = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const wordsOf = (text: string): string[] =>
  text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));

const sentencesOf = (text: string): string[] =>
  text.split(/(?<=[.!?])\s+|\n+/).filter((sentence) => sentence.trim() !== '');

/** The tokens of a name: two letters or more, as the name is capitalised. */
const tokensOf = (name: string): string[] =>
  name.split(/[\s,]+/).filter((token) => token.length >= 2);

/**
 * Whether a name stands in the text: a token of it as a whole word, written
 * as the name is. A token that is also a common word, a particle, or one
 * written in another case ("corin ashby", "WILL DUNMORE") counts only beside
 * another token of the name: "low" alone is not Mr Low.
 */
function namesPerson(text: string, name: string): boolean {
  const tokens = tokensOf(name);
  const edge = (inner: string, flags: string): RegExp =>
    new RegExp(`(?<![\\p{L}\\p{N}])${inner}(?![\\p{L}\\p{N}])`, flags);
  const found = (token: string): RegExpExecArray | null =>
    edge(escaped(token), 'u').exec(text);
  const asWritten = tokens.some((token) => {
    const at = found(token);
    if (!at) {
      return false;
    }
    const lower = token.toLowerCase();
    if (!NAME_WORDS.has(lower) && !PARTICLES.has(lower)) {
      return true;
    }
    // A common word or a particle counts only next to another token of the name.
    const around = text.slice(
      Math.max(0, at.index - 24),
      at.index + token.length + 24,
    );
    return tokens.some(
      (other) =>
        other !== token &&
        !PARTICLES.has(other.toLowerCase()) &&
        found(other) !== null &&
        around.includes(other),
    );
  });
  // In another case: two tokens of the name one after the other.
  return (
    asWritten ||
    tokens.some(
      (token, at) =>
        at + 1 < tokens.length &&
        edge(`${escaped(token)}\\s+${escaped(tokens[at + 1])}`, 'iu').test(text),
    )
  );
}

function refersToPerson(sentence: string, context: CommentContext): boolean {
  return (
    PERSON_WORDS.test(sentence) ||
    namesPerson(sentence, context.revieweeName) ||
    OPENS_WITHOUT_SUBJECT.test(sentence.trim())
  );
}

function namesOthers(text: string, context: CommentContext): boolean {
  if (context.otherNames.some((name) => namesPerson(text, name))) {
    return true;
  }
  // Beyond the people the reviewer is reviewing, only a title says that a
  // capitalised word is a person: two capitals together are a place, a team
  // or a meeting far more often.
  const known = new Set(
    [
      ...tokensOf(context.revieweeName),
      ...tokensOf(context.reviewerName),
      ...context.questionnaireWords.flatMap((words) => words.split(/\W+/)),
    ].map((word) => word.toLowerCase()),
  );
  const honorific = HONORIFIC.exec(text);
  if (!honorific) {
    return false;
  }
  const word = honorific[0].split(/\s+/)[1];
  return !NOT_PEOPLE.has(word.toLowerCase()) && !known.has(word.toLowerCase());
}

function isHarsh(text: string, context: CommentContext): boolean {
  return sentencesOf(text).some((sentence) => {
    const opens = sentence.trim();
    if (!refersToPerson(sentence, context)) {
      // The strong word itself opens the sentence: "Arrogant when challenged".
      HARSH.lastIndex = 0;
      const first = HARSH.exec(opens);
      return (
        first !== null &&
        first.index === 0 &&
        JOINING.test(opens.slice(first[0].length))
      );
    }
    HARSH.lastIndex = 0;
    for (let hit = HARSH.exec(sentence); hit; hit = HARSH.exec(sentence)) {
      const after = sentence.slice(hit.index + hit[0].length);
      if (
        !NEGATION.test(sentence.slice(0, hit.index)) &&
        !EMPHASIS.test(after)
      ) {
        return true;
      }
    }
    return false;
  });
}

/** Whether most of the letters are unaccented Latin: the word rules are written for English. */
function mostlyLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) {
    return true;
  }
  const latin = letters.filter((letter) => /[A-Za-z]/.test(letter)).length;
  return latin / letters.length >= 0.6;
}

export function checkComment(
  given: string,
  context: CommentContext,
): CommentNote[] {
  const text = given.slice(0, COMMENT_CHECK_MAX);
  if (text.trim() === '') {
    return [];
  }
  const lower = text.toLowerCase();
  const words = wordsOf(text);
  const english = mostlyLatin(text);
  const found: CommentNoteCode[] = [];

  if (
    context.anonymous &&
    (namesPerson(text, context.reviewerName) ||
      (english && ROLE_PHRASES.some((phrase) => lower.includes(phrase))))
  ) {
    found.push('IDENTIFIES_YOU');
  }
  if (namesOthers(text, context)) {
    found.push('NAMES_OTHERS');
  }
  if (english) {
    if (isHarsh(text, context)) {
      found.push('HARSH');
    }
    if (
      sentencesOf(text).some(
        (sentence) =>
          ABSOLUTE.test(sentence) && refersToPerson(sentence, context),
      )
    ) {
      found.push('ABSOLUTE');
    }
    if (context.anonymous && SPECIFIC.some((rule) => rule.test(text))) {
      found.push('SPECIFIC');
    }
    if (context.anonymous && YOUR_PART.some((rule) => rule.test(text))) {
      found.push('YOUR_PART');
    }
    if (
      words.length < 15 &&
      VAGUE_PHRASES.some((phrase) => lower.includes(phrase)) &&
      !GIVES_AN_EXAMPLE.test(text)
    ) {
      found.push('VAGUE');
    } else if (words.length < 6 && !saysNothing(text)) {
      found.push('SHORT');
    }
  }
  return COMMENT_NOTE_CODES.filter((code) => found.includes(code))
    .slice(0, COMMENT_NOTES_MOST)
    .map((code) => ({ code, label: COMMENT_NOTE_LABELS[code] }));
}
