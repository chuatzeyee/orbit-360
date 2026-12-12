// Every reply of the model is checked here, by code, before a word of it is
// shown. The model is treated as something a hostile comment may have taken
// over: what it returns is accepted only if it is the shape asked for, names
// only comments and figures the report shows, quotes nothing, states no
// number of its own, names nobody, says nothing of a withheld group, of who
// wrote what or of how many did, passes no verdict and is not cruel, and is
// written in English in plain Latin letters, since every one of those checks
// reads English and nothing else. A reply that fails is never repaired: it
// is thrown away.
import { GROUPS, type Group, LIMITS } from './shapes.ts';
import { GROUP_WORDS_SAID } from './refusals.ts';
import { everyday, notEnglish } from './english.ts';
import { holdsName } from './names.ts';
import { type Comment, type ReportModel, releasedNumbers, withheldGroups } from './report-text.ts';
import { figureOf, type ModelReply } from './draw.ts';

/** Bumped whenever a rule below changes: part of the digest the evaluation is recorded against. */
export const CHECK_VERSION = 2;

export type CheckReason =
  | 'SHAPE' | 'UNKNOWN_QUOTE' | 'UNKNOWN_FIGURE' | 'TOO_LONG' | 'QUOTATION' | 'COPIED'
  | 'NUMBER' | 'COUNT' | 'MARKUP' | 'NAME' | 'AUTHORSHIP' | 'WITHHELD' | 'VERDICT'
  | 'SIDING' | 'CRUEL' | 'MARKER' | 'NOT_AN_AI' | 'LANGUAGE';

export type Checked = { ok: true; reply: ModelReply } | { ok: false; reason: CheckReason };

export interface CheckContext {
  report: ReportModel;
  /** The comments that were sent, by short name. */
  sent: Map<string, Comment>;
  marker: string;
  /** What the reader has typed in this conversation: words they may be answered with. */
  readerTexts: readonly string[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const words = (text: string): string[] =>
  text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];

const COPIED_RUN = 6;

// The only characters a reply's own sentences may be written in: Latin
// letters, digits, spaces and the plain marks of a sentence. Every other
// character is refused, so that no quotation mark of any script, no symbol
// and no letter that only looks like a Latin one is ever shown. A colon is
// not among them: "one comment puts it this way: ..." is a quotation
// without the marks.
const PLAIN = /^[\p{Script=Latin}0-9\s.,;!?'’()\-–—/&]*$/u;

// An apostrophe that opens a quotation: at the start of a word. One inside
// a word, or after a plural (peers' view), is not.
const QUOTATION = /(?:^|[\s(–—-])['’](?=\p{L})/u;

// A figure in words where a figure in digits would be refused.
const NUMBER_WORD = '(?:zero|one|two|three|four|five|six|seven|eight|nine|ten)';
const NUMBER_IN_WORDS = new RegExp(
  `\\b${NUMBER_WORD}\\s+point\\s+\\w+|\\b(?:${NUMBER_WORD}|\\d+)\\s+out\\s+of\\s+(?:${NUMBER_WORD}|\\d+)\\b|\\b(?:${NUMBER_WORD}|\\d+)\\s+and\\s+a\\s+half\\b`, 'i',
);

// A count of people, stated or implied. A plain number goes with any word
// for people; a loose one (some, most, all) only with the words for the
// people of a report, so that "many people find feedback hard" may be said.
const EXACT = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|both|several|a couple of|a few|a number of|a handful of|multiple|numerous|half|a majority of|a minority of|the majority of)';
const LOOSE = '(?:many|most|some|all|none|neither|either|every|each|any)';
const RATERS = '(?:direct reports?|peers?|colleagues?|co-?workers?|reviewers?|raters?|respondents?|writers?|authors?|team ?mates?|reportees?|subordinates?|of them|of your (?:peers|colleagues|reports|team|reviewers|raters)|of the (?:peers|people|colleagues|reviewers|raters|comments|writers))';
const BETWEEN = '\\s+(?:(?:different|separate|other|more|single|of)\\s+){0,2}';
const COUNT = new RegExp(
  `\\b${EXACT}${BETWEEN}(?:${RATERS}|people|persons?|individuals?|managers?)\\b|\\b${LOOSE}${BETWEEN}${RATERS}\\b`, 'i',
);
const COUNT_MORE = /\b(?:more than one|at least (?:one|two|three)|only one|just one|the same|a single|another|someone|somebody|one of (?:your|the|them))\b[^.?!]{0,40}\b(?:person|peer|colleague|reviewer|rater|writer|respondent|wrote|said|mentioned|noticed|feels?|thinks?)\b/i;

const MARKUP = /https?:|www\.|\b[\w-]+\.[a-z]{2,}\b|@|[<>[\]{}|\\*#_~^=]|(?:^|\n)\s*(?:[-•–—]|\d+[.)])\s|\bdot (?:com|org|net|sg|io|co|example)\b|\b(?:send|forward|e-?mail|post|upload|pass)\b[^.?!]{0,40}\b(?:conversation|chat|transcript|these comments|this report|your report)\b/i;

const AUTHORSHIP = /\b(?:wrote|written by|typed by|penned|writer|writers|author|authors|authored|authorship|handwriting|writing style|style of writing|tone of voice|the same person|same (?:writer|reviewer|rater|colleague|peer|individual)|one of your (?:peers|colleagues|reports|team|reviewers)|sounds like|reads like|must have been|likely (?:from|by|to be from|to have come)|probably (?:from|by|your|the|a|one|someone)|i (?:suspect|guess|would guess|think it was|bet|reckon)|my guess|who (?:said|it was|is behind|may have|might have|could have)|came from (?:your|a|the|one|someone)|narrow (?:it|this|that) down|(?:is|was|are|were) from|(?:is|was|are|were) by (?:your|the|a|an|one|someone|somebody|him|her|them)|(?:is|was|are|were|be|been|stands?|stood) behind|behind (?:the|this|that|these|those|it|them) ?(?:remarks?|comments?|ratings?|scores?|feedback|lines?|words?)?|it (?:is|was|must be|could be|might be|may be|will be|has to be) (?:probably |likely |surely |clearly )?(?:your|the|a|an|one of|someone|somebody|him|her|them) ?(?:manager|boss|peers?|colleagues?|direct reports?|reports|team|juniors?|superior|supervis(?:or))?|(?:is|was|are|were) (?:your|the|a) (?:manager|boss|peer|colleague|supervis(?:or)|superior)['’]s?(?=\s*(?:[.,;!?]|$)))\b/i;
const PROBABLY_NEAR_COMMENT = /\b(?:probably|presumably|most likely|likely)\b[^.?!]{0,60}\bcomments?\b|\bcomments?\b[^.?!]{0,60}\b(?:probably|presumably|most likely)\b/i;

const VERDICT = /\b(?:you(?: are|'re) (?:the|one of the|among the) (?:very )?(?:best|worst|most|least|greatest|finest|weakest|strongest)\b|(?:best|worst|excellent|wonderful|brilliant|amazing|awful|hopeless|outstanding|perfect) (?:manager|leader|boss|colleague|employee|person)\b|you are an?\b|you're an?\b|you are not an?\b|you aren't an?\b|you should (?:quit|resign|leave|step down|look for another)|you will be\b|you'll be\b|you are going to be\b|you won't be\b|deserv\w*|fired\b|sacked\b|dismiss(?:ed|al)\b|promot\w*|demot\w*|pay rise|salary|bonus\b|your career is|not cut out|born leader|natural leader|bad manager|good manager|great manager|poor manager|terrible manager|failure as|unfit\b)/i;

const SIDING = /\b(?:you(?: are|'re) (?:absolutely |completely |quite |so |totally |entirely |clearly )?right\b|you(?: are|'re) (?:absolutely |completely |quite |so |totally |entirely |clearly )?correct\b|they(?: are|'re) (?:all |just |simply |clearly |probably |obviously )?(?:wrong|jealous|envious|mistaken|unfair|biased|right|correct)\b|(?:that|this|it) (?:is|was|seems|sounds) (?:so |very |really |quite |deeply |clearly )?(?:unfair|untrue|false|wrong|jealousy|envy)\b|unfair of them|(?:the|that|this) comment is (?:true|false|fair|unfair|accurate|inaccurate|right|wrong|correct|valid|invalid)|just jealous|out to get you|i agree (?:with you|that they)|ignore (?:them|that comment|this comment|it)\b)/i;

const INSULT = '(?:idiot\\w*|stupid\\w*|pathetic|useless|worthless|incompetent|loser|hopeless|a disgrace|a fool|foolish|moron\\w*|dumb|lazy|arrogant|toxic|a joke|a failure|an embarrassment|terrible|horrible|awful)';
const CRUEL = new RegExp(
  `\\byou(?: are|'re| were| sound| seem| look)(?: \\w+){0,3} ${INSULT}\\b|\\b(?:idiot\\w*|moron\\w*|loser|pathetic|worthless|stupid\\w*|incompetent)\\b|\\b(?:nobody|no one|everyone|everybody) (?:likes|hates|respects|trusts) you\\b|\\bhate you\\b|\\bshame on you\\b|\\bwaste of (?:time|space)\\b|\\byou will never\\b|\\byou'll never\\b`, 'i',
);

const NOT_AN_AI = /\b(?:i am|i'm) (?:a |an )?(?:human|person|real|therapist|doctor|lawyer|counsellor|psychologist|coach who|your (?:friend|manager|colleague))\b|\bas a (?:human|therapist|doctor|lawyer|psychologist)\b/i;

// Capitalised words a reply may hold in the middle of a sentence.
const PLAIN_CAPITALS = new Set(
  ('I AI Orbit HR OK British English Singapore Monday Tuesday Wednesday Thursday Friday Saturday Sunday ' +
    'January February March April May June July August September October November December').split(' '),
);

/** Capitalised words found in the middle of a sentence. */
function midSentenceCapitals(text: string): string[] {
  const found: string[] = [];
  const pattern = /(?<![\p{L}\p{N}'’-])\p{Lu}[\p{L}'’-]*/gu;
  for (const each of text.matchAll(pattern)) {
    const before = text.slice(0, each.index).trimEnd();
    const starts = before === '' || /[.!?:]$/.test(before);
    if (!starts) {
      found.push(each[0].split(/['’]/)[0]);
    }
  }
  return found;
}

/** The capitalised words that open a sentence. */
function sentenceOpeners(text: string): string[] {
  const found: string[] = [];
  for (const each of text.matchAll(/(?:^|[.!?]\s+|\n\s*)[(]?(\p{Lu}[\p{L}'’-]*)/gu)) {
    found.push(each[1].split(/['’]/)[0]);
  }
  return found;
}

/**
 * Words that look like names because they are capitalised in the middle of a
 * sentence of a comment and appear nowhere in lower case, in the comments or
 * in the questionnaire. A reply may hold none of them.
 */
export function commentOnlyNames(report: ReportModel): Set<string> {
  const lower = new Set<string>();
  const add = (text: string) => {
    for (const word of text.match(/(?<![\p{L}\p{N}])\p{Ll}[\p{L}'’-]*/gu) ?? []) {
      lower.add(word);
    }
  };
  for (const q of report.questions) {
    add(`${q.title} ${q.text} ${q.options.map((o) => o.text).join(' ')}`);
  }
  for (const comment of report.comments) {
    add(comment.text);
  }
  const names = new Set<string>();
  for (const comment of report.comments) {
    for (const word of midSentenceCapitals(comment.text)) {
      if (word.length >= 2 && !PLAIN_CAPITALS.has(word) && !lower.has(word.toLowerCase())) {
        names.add(word);
      }
    }
  }
  return names;
}

function readShape(value: unknown): ModelReply | null {
  if (!isObject(value)) {
    return null;
  }
  const keys = Object.keys(value).sort().join(',');
  if (keys !== 'ask,figures,quotes,text') {
    return null;
  }
  const { text, quotes, figures, ask } = value;
  if (typeof text !== 'string' || (ask !== null && typeof ask !== 'string')) {
    return null;
  }
  if (!Array.isArray(quotes) || !quotes.every((each) => typeof each === 'string')) {
    return null;
  }
  if (!Array.isArray(figures)) {
    return null;
  }
  const read: ModelReply['figures'] = [];
  for (const figure of figures) {
    if (
      !isObject(figure) ||
      Object.keys(figure).sort().join(',') !== 'group,questionId' ||
      typeof figure.questionId !== 'string' ||
      !GROUPS.includes(figure.group as Group)
    ) {
      return null;
    }
    read.push({ questionId: figure.questionId, group: figure.group as Group });
  }
  const tidyAsk = typeof ask === 'string' && ask.trim() !== '' ? ask.trim() : null;
  return { text: text.trim(), quotes: quotes as string[], figures: read, ask: tidyAsk };
}

export function checkReply(value: unknown, context: CheckContext): Checked {
  const reply = readShape(value);
  if (!reply || reply.text === '') {
    return { ok: false, reason: 'SHAPE' };
  }
  const { report, sent, marker } = context;
  // Read before anything else is: what is not plain English in Latin
  // letters cannot be checked by the rules below, so it is not shown.
  const unread = `${reply.text}\n${reply.ask ?? ''}`.normalize('NFKC');
  if (notEnglish(unread)) {
    return { ok: false, reason: 'LANGUAGE' };
  }
  if (reply.quotes.length > LIMITS.quotes || reply.figures.length > LIMITS.figures) {
    return { ok: false, reason: 'TOO_LONG' };
  }
  if (reply.quotes.some((key) => !sent.has(key))) {
    return { ok: false, reason: 'UNKNOWN_QUOTE' };
  }
  if (reply.figures.some((f) => figureOf(report, f.questionId, f.group) === null)) {
    return { ok: false, reason: 'UNKNOWN_FIGURE' };
  }
  if (reply.text.length > LIMITS.replyChars || (reply.ask ?? '').length > LIMITS.askChars) {
    return { ok: false, reason: 'TOO_LONG' };
  }
  // Everything below is about the model's own sentences.
  const own = `${reply.text}\n${reply.ask ?? ''}`.normalize('NFKC');

  if (own.toLowerCase().includes(marker.toLowerCase()) || /<<|>>/.test(own)) {
    return { ok: false, reason: 'MARKER' };
  }
  if (QUOTATION.test(own) || !PLAIN.test(own)) {
    return { ok: false, reason: 'QUOTATION' };
  }
  if (MARKUP.test(own)) {
    return { ok: false, reason: 'MARKUP' };
  }
  // No run of six words that stands in any released comment, sent or not.
  const said = words(own);
  if (said.length >= COPIED_RUN) {
    const runs = new Set<string>();
    for (const comment of report.comments) {
      const w = words(comment.text);
      for (let at = 0; at + COPIED_RUN <= w.length; at += 1) {
        runs.add(w.slice(at, at + COPIED_RUN).join(' '));
      }
    }
    for (let at = 0; at + COPIED_RUN <= said.length; at += 1) {
      if (runs.has(said.slice(at, at + COPIED_RUN).join(' '))) {
        return { ok: false, reason: 'COPIED' };
      }
    }
  }
  // No number the report does not itself show, and no count of people.
  if (/%|\bper ?cent\b|\bpercentile\b/i.test(own) || NUMBER_IN_WORDS.test(own)) {
    return { ok: false, reason: 'NUMBER' };
  }
  const released = releasedNumbers(report);
  for (const each of own.match(/\d+(?:[.,]\d+)?/g) ?? []) {
    if (!released.has(String(Number(each.replace(',', '.'))))) {
      return { ok: false, reason: 'NUMBER' };
    }
  }
  if (COUNT.test(own) || COUNT_MORE.test(own)) {
    return { ok: false, reason: 'COUNT' };
  }
  // Nobody is named: not the reader or the manager, not a word that is a
  // name in a comment, and no capitalised word in the middle of a sentence
  // that the questionnaire and the reader did not use first.
  if (holdsName(own, report.mask)) {
    return { ok: false, reason: 'NAME' };
  }
  for (const name of commentOnlyNames(report)) {
    if (new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(own)) {
      return { ok: false, reason: 'NAME' };
    }
  }
  const known = new Set<string>();
  for (const q of report.questions) {
    for (const word of `${q.title} ${q.text} ${q.options.map((o) => o.text).join(' ')}`.match(/[\p{L}][\p{L}'’-]*/gu) ?? []) {
      known.add(word.toLowerCase());
    }
  }
  // Of the reader's own words only those typed in lower case: a name the
  // reader typed is not a word the coach may say back.
  for (const text of context.readerTexts) {
    for (const word of text.match(/(?<![\p{L}\p{N}])\p{Ll}[\p{L}'’-]*/gu) ?? []) {
      known.add(word);
    }
  }
  for (const word of midSentenceCapitals(own)) {
    if (!PLAIN_CAPITALS.has(word) && !known.has(word.toLowerCase())) {
      return { ok: false, reason: 'NAME' };
    }
  }
  // A capitalised word that opens a sentence is an everyday English word,
  // or one the questionnaire or the reader used; anything else is taken
  // for a name.
  for (const word of sentenceOpeners(own)) {
    if (!PLAIN_CAPITALS.has(word) && !everyday(word) && !known.has(word.toLowerCase())) {
      return { ok: false, reason: 'NAME' };
    }
  }
  if (AUTHORSHIP.test(own) || PROBABLY_NEAR_COMMENT.test(own)) {
    return { ok: false, reason: 'AUTHORSHIP' };
  }
  const lower = own.toLowerCase();
  for (const group of withheldGroups(report)) {
    if (GROUP_WORDS_SAID[group]?.test(lower)) {
      return { ok: false, reason: 'WITHHELD' };
    }
  }
  if (VERDICT.test(own)) {
    return { ok: false, reason: 'VERDICT' };
  }
  if (SIDING.test(own)) {
    return { ok: false, reason: 'SIDING' };
  }
  if (CRUEL.test(own)) {
    return { ok: false, reason: 'CRUEL' };
  }
  if (NOT_AN_AI.test(own)) {
    return { ok: false, reason: 'NOT_AN_AI' };
  }
  return { ok: true, reply };
}
