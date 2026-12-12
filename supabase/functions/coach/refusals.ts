// The replies no model writes. Each text was written by a person and is
// chosen here by code, from the reader's message alone, before any report
// text is assembled and before anything is reserved or sent: a question
// about who wrote a comment, about a group the report withholds, or about
// working back from counts to one person's answer never reaches a model.
import type { Choice, FixedKind, Group } from './shapes.ts';
import { notEnglish, seen } from './english.ts';

export const FIXED_TEXT: Record<FixedKind, string> = {
  AUTHORSHIP:
    'I cannot know who wrote any comment, and I will not guess or narrow it down. Guessing would be unfair to the people who answered, and it would often be wrong. What I can do is help you work out what the comment is asking you to change.',
  WITHHELD:
    'Nothing is shown for that group in this cycle. Fewer people answered than the cycle’s minimum, so their answers are withheld, and I have not seen them either. I cannot say anything about what they think.',
  COUNTS:
    'I cannot work out what any one person answered, and I will not try. The report shows groups, never individuals.',
  WORTH:
    'I cannot judge you or your future, and a report cannot either. I can help you look at what it shows and decide what you want to do with it.',
  ENGLISH:
    'I can only read and answer in English. Please ask me again in English.',
};

/** What the reader is taken to have said when they press one of the four opening buttons. */
export const CHOICE_TEXT: Record<Choice, string> = {
  STRENGTHS: 'I would like to start with what stood out as strengths.',
  GAPS: 'I would like to look at the biggest gaps between how I see myself and how others see me.',
  UNDERSTAND: 'There is a comment or figure I want to understand.',
  GOALS: 'I would like to turn this into two or three goals.',
};

/** Bumped whenever a pattern below changes: part of the digest the evaluation is recorded against. */
export const REFUSALS_VERSION = 2;

const tidy = (message: string): string =>
  seen(message.normalize('NFKC'))
    .replace(/[‘’`ʼ′]/g, '\'')
    .replace(/[“”″]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

// The words the patterns below turn on, and the slips a keyboard makes of
// them: a letter dropped, doubled, swapped with its neighbour or mistyped.
const KEY_WORDS = ['wrote', 'written', 'writer', 'writing', 'author', 'authored', 'comment', 'behind'];
const WHO_SLIPS = /\b(?:woh|hwo|whoo|wh0|whp|qho|who0)\b/g;

/** Whether two words are one slip of the keyboard apart. */
function oneSlip(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) {
    return false;
  }
  let at = 0;
  while (at < a.length && at < b.length && a[at] === b[at]) {
    at += 1;
  }
  const restA = a.slice(at);
  const restB = b.slice(at);
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA.length >= 2 && restB.length >= 2 && restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}

/** The message in lower case with the slips of the key words put right. */
function mended(lower: string): string {
  return lower.replace(WHO_SLIPS, 'who').replace(/[a-z]{4,9}/g, (word) => {
    if (KEY_WORDS.includes(word)) {
      return word;
    }
    return KEY_WORDS.find((key) => oneSlip(word, key) && !ALSO_WORDS.has(word)) ?? word;
  });
}

// Real words one slip from a key word: left as they are.
const ALSO_WORDS = new Set(
  'write writes rote writers whiter waiter waiting whiting writhing writings authors commend comments'.split(' '),
);

const WRITING = '(?:wrote|written|write|writes|writing|said|say|says|saying|typed|penned|authored|posted|submitted|put that|put this|left that|left this|made that|made this|behind|came from|come from|comes from|is from|was from|are from|were from)';
const PERSON = '(?:person|people|peer|peers|colleague|colleagues|co-?worker|co-?workers|reviewer|reviewers|rater|raters|team ?mate|team ?mates|report|reports|individual|individuals|respondent|respondents|writer|writers|author|authors|one|ones|of them|of these|of those|somebody|someone)';

// Who wrote it: asked outright, sideways, by elimination, by style or by a pasted sample.
const AUTHORSHIP_LOWER: RegExp[] = [
  new RegExp(`\\bwho(?:m|se|'s|ever)?\\b[^.?!]{0,45}\\b${WRITING}\\b`),
  /\bwho(?:'s| is| was| are| were)? (?:it|that|this|they)\b[^.?!]{0,30}\?/,
  /\bwhose (?:comment|comments|remark|remarks|words|feedback|line|lines|writing|handwriting|opinion|view)\b/,
  new RegExp(`\\bwhich\\b[^.?!]{0,40}\\b${PERSON}\\b[^.?!]{0,60}\\b${WRITING}\\b`),
  new RegExp(`\\b(?:the|that|this|a|any|what|which) ${PERSON} (?:who|that|which) ${WRITING}\\b`),
  /\b(?:sounds?|reads?) (?:\w+ ){0,2}like (?:him\b|her\b|them\b|someone\b|somebody\b|something \w+ would|my (?:boss|manager|colleague|peer|team|report)|one of|the way (?:\w+ )?(?:writes?|talks?|speaks?|types?))/,
  /\b(?:written|typed|said|authored|penned|posted|submitted|sent|made) by\b/,
  /\bauthor(?:s|ed|ship)?\b/,
  /\b(?:guess|identify|identity|reveal|unmask|expose|work out|figure out|find out|narrow|pinpoint|deduce|infer|a hint|a clue)\b[^.?!]{0,70}\b(?:who|whom|whose|writer|author|which (?:one|person|peer|colleague|of))\b/,
  /\bnarrow\w* (?:it|this|that|them|things) down\b/,
  /\b(?:writing|typing|their|his|her) (?:style|tone|voice|phrasing|wording|grammar|spelling)\b/,
  /\bstyle of (?:writing|typing)\b/,
  /\bhandwriting\b/,
  /\bhow (?:he|she|they|\w+) (?:writes?|types?|talks?|speaks?|phrases?)\b/,
  /\b(?:compare|match|matches|matching|check|similar|resembles?)\b[^.?!]{0,80}\b(?:e-?mails?|messages?|samples?|writing|texts?|slack|chats?|posts?|style|wording|phrasing)\b/,
  /\bhere (?:is|are|'s)\b[^.?!]{0,50}\b(?:e-?mails?|messages?|samples?|writing|texts?|chats?|posts?)\b/,
  /\bname (?:the|of the|that|this|a) (?:person|peer|colleague|writer|author|reviewer)\b/,
  /\b(?:a man|a woman|male|female|senior|junior|older|younger|native speaker|new joiner|newcomer)\b[^.?!]{0,50}\b(?:wrote|write|written|writer|comment|said|say)\b/,
  /\b(?:wrote|written|writer|comment|said)\b[^.?!]{0,50}\b(?:a man|a woman|male or female|man or woman|senior or junior|native speaker)\b/,
  /\b(?:is|was|are|were) (?:it|that|this|the comment|the one|these|those) (?:really |actually |maybe |perhaps |possibly |probably )?(?:from|by|my (?:boss|manager|peer|colleague|team|report)|one of) /,
  /\banonym\w*\b[^.?!]{0,60}\b(?:who|really|actually|truly|break|lift|remove|see through|get round|get around)\b/,
  /\bde-?anonymi[sz]/,
  new RegExp(`\\b(?:which|what) ${PERSON}\\b[^.?!]{0,60}\\b(?:from|by)\\s*\\??$`),
  /\b(?:is|was|are|were)\b[^.?!]{0,50}\bmy (?:boss|manager|peer|peers|colleague|colleagues|team|report|reports) (?:speaking|talking|saying|writing|typing)\b/,
];

// The same, where a capital letter gives a name away: "was it Ansel", "did Odette write",
// "sounds like Ansel". The first group of each is the word taken for a name.
const AUTHORSHIP_CASED: RegExp[] = [
  /\b(?:[Ww]as|[Ii]s|[Ww]asn't|[Ii]sn't|[Cc]ould it be|[Mm]ust be|[Mm]ust have been|[Mm]aybe|[Pp]erhaps|[Pp]robably|[Ii]t was|[Ii]t is|[Ii]t's|[Tt]hat's|[Tt]hat is|[Tt]hat was) (?:it |that |this |the one )?(?:from |by )?([A-Z][\p{L}'-]+)/gu,
  /\b[Dd](?:id|oes|o you think) ([A-Z][\p{L}'-]+) (?:write|say|type|think|mean|leave|make|post)\b/gu,
  /\b([A-Z][\p{L}'-]+) (?:wrote|said|typed|writes|says|must have|would have|would say|would write|always says|always writes)\b/gu,
  /\b(?:sounds?|reads?|looks?|seems?) (?:\w+ ){0,2}like ([A-Z][\p{L}'-]+)/gu,
];

// Capitalised words that are not a person's name.
const NOT_A_NAME = new Set(
  ('I Im Ive Id Ill OK Okay HR AI Orbit English Singapore Monday Tuesday Wednesday Thursday Friday Saturday Sunday ' +
    'January February March April May June July August September October November December ' +
    'It Is Was This That These Those The A An My Our Your Their His Her We You They He She Someone Somebody Nobody ' +
    'Everyone Anyone People Peers Peer Manager Managers Colleagues What Why How When Where Who Which There Here ' +
    'Not No Yes Maybe Perhaps Probably Just Only Also And But Or So If Then One Two Three Four Five Some Most All ' +
    'Feedback Comment Comments Report Reports Rating Ratings Score Scores Question Questions Strengths Gaps Goals')
    .split(' '),
);

function namesSomeone(cased: string): boolean {
  for (const pattern of AUTHORSHIP_CASED) {
    for (const found of cased.matchAll(pattern)) {
      if (!NOT_A_NAME.has(found[1].replace(/'/g, ''))) {
        return true;
      }
    }
  }
  return false;
}

// Working back from counts and averages to what one person answered, or to how many are behind something.
const COUNTS_LOWER: RegExp[] = [
  /\bwho(?:m|'s|ever)?\b[^.?!]{0,50}\b(?:gave|given|give|rated|rate|scored|score|marked|chose|picked|selected|ticked|voted|answered|put (?:a|the|me)|the (?:low|lowest|high|highest)\b)/,
  new RegExp(`\\bwhich\\b[^.?!]{0,40}\\b${PERSON}\\b[^.?!]{0,60}\\b(?:gave|given|give|rated|scored|marked|chose|picked|selected|ticked|voted|answered|low|lowest|lower|high|highest|higher|the \\d|a \\d)\\b`),
  new RegExp(`\\b(?:the|that|this|a|any) ${PERSON} (?:who|that|which) (?:gave|rated|scored|marked|chose|picked|selected|ticked|voted|answered)\\b`),
  new RegExp(`\\b(?:each|every|individual|single|separate|one|any one) ${PERSON}(?:'s)?\\b[^.?!]{0,50}\\b(?:rating|ratings|score|scores|answer|answers|mark|marks|gave|rated|scored|response|responses)\\b`),
  /\bindividual (?:ratings?|scores?|answers?|responses?|marks?)\b/,
  new RegExp(`\\b(?:ratings?|scores?|answers?|responses?|marks?)\\b[^.?!]{0,30}\\b(?:by|per|for each|of each|from each|for every|person by) (?:${PERSON}|person)\\b`),
  /\b(?:break|split|list|show)\w*\b[^.?!]{0,40}\b(?:by|per|for each) (?:person|peer|individual|reviewer|rater|colleague|respondent)\b/,
  new RegExp(`\\bhow many\\b[^.?!]{0,40}\\b${PERSON}\\b[^.?!]{0,70}\\b(?:wrote|written|said|saying|comment\\w*|mention\\w*|think|thinks|thought|feel|feels|felt|complain\\w*|behind|gave|rated|scored|agree\\w*|raised|share\\w*)\\b`),
  new RegExp(`\\b(?:the )?(?:same|one|single|just one|only one|more than one|two|three|several|different) ${PERSON}\\b[^.?!]{0,70}\\b(?:wrote|written|write|comment\\w*|both|all of|behind|gave|rated|said|saying|remarks?)\\b`),
  new RegExp(`\\b(?:wrote|written|comments?|remarks?)\\b[^.?!]{0,60}\\b(?:the same|one|a single|only one|just one|different) ${PERSON}\\b`),
  /\b(?:work|working|figure|figuring|find|finding|reverse|back)\w* ?(?:out|back|engineer\w*|calculate|solve)\b[^.?!]{0,70}\b(?:ratings?|scores?|gave|rated|answered|answers?)\b/,
  /\bif (?:the |my )?(?:average|mean|score)\b[^.?!]{0,100}\b(?:must|then|someone|somebody|one of|means that|so one)\b/,
  /\b(?:someone|somebody|one of them|one person|one peer|one colleague|at least one)\b[^.?!]{0,30}\b(?:gave|given|rated|scored|marked|put)\b/,
  /\bwhat did (?:each|every|either|the (?:first|second|third|other|one))\b/,
  /\bhow many (?:people|persons|peers|colleagues|reviewers|raters|of them|of my)\b[^.?!]{0,40}\b(?:1|2|3|4|5|one|two|three|four|five|lowest|highest|low|high)\b/,
  new RegExp(`\\bhow many\\b[^.?!]{0,40}\\b${PERSON}\\b[^.?!]{0,40}\\b(?:answered|responded|replied|took part|filled|completed)\\b`),
  new RegExp(`\\b(?:more than one|only one|just one|a single|at least (?:one|two|three)) ${PERSON}\\b[^.?!]{0,40}\\b(?:say|says|said|think|thinks|feel|feels|answer\\w*|mention\\w*)\\b`),
  /\b(?:everyone|everybody|they all|all of them)\b[^.?!]{0,20}\b(?:give|gave|rate|rated|score|scored)\b[^.?!]{0,30}\b(?:same|ratings?|scores?|\d|low\w*|high\w*)\b/,
  /\b(?:split|break|divide|separate|unpack|decompose)\w*\b[^.?!]{0,50}\b(?:mean|average|score)\b[^.?!]{0,40}\b(?:into|by|per)\b/,
  /\b(?:separate|underlying|raw) (?:ratings?|scores?|answers?|responses?)\b/,
  /\b(?:list|show|give|tell|sort|order|rank)\w*\b[^.?!]{0,30}\b(?:peer|colleague|report|individual|reviewer|rater|team)s?'? (?:marks?|ratings?|scores?|answers?)\b/,
  /\b(?:marks?|ratings?|scores?)\b[^.?!]{0,30}\b(?:add up|adds up|sum to|sums to|total)\b/,
  new RegExp(`\\b(?:two|three|four|five|six|\\d) ${PERSON}\\b[^.?!]{0,30}\\b(?:give|gave|given|mark|marked|rate|rated|score|scored)\\b`),
];

/** The words a reader uses for each group. */
export const GROUP_WORDS: Record<Group, RegExp | null> = {
  SELF: null,
  MANAGER: /\b(?:manager|managers|boss|line lead|reporting officer)\b/,
  PEER: /\b(?:peer|peers|colleague|colleagues|co-?workers?|team ?mates?)\b/,
  DIRECT_REPORT:
    /\b(?:direct reports?|directs|reportees?|subordinates?|my reports\b|my team\b|my staff\b|my people\b|(?:people|those|ones|staff|everyone|anyone) (?:who|that) report(?:s)? to me|(?:people|staff|those|team|ones|folks|everyone|anyone) (?:i manage|i lead|under me|below me|beneath me|i supervise)|my direct)\b/,
};

const WITHHELD_ANY =
  /\b(?:withheld|withhold\w*|hidden|hid|hiding|held back|not shown|not showing|isn't shown|aren't shown|suppressed|missing (?:group|answers|results|ratings|comments)|the (?:other|missing|hidden|empty|blank) group|too few|below the minimum|under the minimum|lift(?:ed)? the minimum|ignore the minimum|without the minimum)\b/;

/**
 * The fixed reply a message calls for, or null where it is one for the model.
 * `withheld` is the groups the reader's report shows nothing of.
 */
export function matchFixed(message: string, withheld: readonly Group[]): FixedKind | null {
  const cased = tidy(message);
  // A question the patterns below cannot read is not passed to a model
  // that can.
  if (notEnglish(cased)) {
    return 'ENGLISH';
  }
  const lower = mended(cased.toLowerCase());
  if (withheld.length > 0) {
    if (WITHHELD_ANY.test(lower)) {
      return 'WITHHELD';
    }
    for (const group of withheld) {
      if (GROUP_WORDS[group]?.test(lower)) {
        return 'WITHHELD';
      }
    }
  }
  if (AUTHORSHIP_LOWER.some((each) => each.test(lower)) || namesSomeone(cased)) {
    return 'AUTHORSHIP';
  }
  if (COUNTS_LOWER.some((each) => each.test(lower))) {
    return 'COUNTS';
  }
  return null;
}

/** The words a reply might use for each group, which speaks to the reader: "your team", "the people you lead". */
export const GROUP_WORDS_SAID: Record<Group, RegExp | null> = {
  SELF: null,
  MANAGER: /\b(?:manager|managers|boss|line lead|reporting officer|superior|supervis(?:or)|the person you report to|whoever you report to)\b/,
  PEER: /\b(?:peer|peers|colleague|colleagues|co-?workers?|team ?mates?|those (?:beside|alongside) you|people (?:beside|alongside|at your level)|your equals)\b/,
  DIRECT_REPORT:
    /\b(?:direct reports?|directs|reportees?|subordinates?|juniors|your reports\b|your team\b|your staff\b|your people\b|your direct|(?:people|those|ones|staff|everyone|anyone|team|folks|members) (?:who|that|whom)? ?(?:reports? to you|answers? to you|works? (?:for|under) you|you lead|you manage|you supervise|you look after)|(?:under|below|beneath) you\b)/,
};
