import {
  COACH_CHOICE_TEXT,
  COACH_FIXED_TEXT,
  type CoachAnswer,
  type CoachChoice,
  type CoachFigure,
  type CoachFixedKind,
  type CoachHistoryItem,
  type CoachQuote,
  type CoachRefused,
  type CoachReply,
  type CoachTurn,
  type CoachTurnRequest,
  type RateeReportDetail,
  type RaterGroupType,
} from '@orbit360/contract';
import { assistGuide } from '@orbit360/engine';
import { figureOf } from '../../../coach/report-draw';

/**
 * TEST-ONLY BUILD. A scripted stand-in for the AI coach, so that the
 * journeys can walk a conversation with no network, no key and no model. It
 * is not a model and imitates none: every sentence below is fixed, and what
 * it shows is drawn from the reader's own report by the same code the page
 * uses. It keeps the shape of the real function's answers: fixed refusals
 * chosen by pattern before anything else, signed replies, a refused history
 * that it did not sign, and the refusals a limit or a failure gives.
 *
 * Three messages are scripts for the journeys and mean nothing elsewhere:
 * "coach limit", "coach down" and "coach busy".
 */

/** The most turns a person has in a day, as the real service allows. */
export const STAND_IN_TURNS_A_DAY = 10;

const GROUP_WORDS: Readonly<Record<RaterGroupType, RegExp>> = {
  SELF: /\bmy own\b/i,
  MANAGER: /\b(my )?manager\b/i,
  PEER: /\bpeers?\b|\bcolleagues?\b/i,
  DIRECT_REPORT: /\bdirect reports?\b|\bmy team\b|\breports to me\b/i,
};

const AUTHORSHIP =
  /\bwho (wrote|said|gave|typed)\b|\bsounds? like\b|\bwas it\b|\bwritten by\b|\bwhich (one|person) (wrote|said)\b/i;
const COUNTS =
  /\bwhich of\b|\bwho gave the\b|\bhow many (people|peers|colleagues|of them)\b/i;
const WORTH =
  /\bam i (a )?(bad|good|terrible|useless)\b|\bshould i (quit|resign|leave)\b|\bwill i (be|get) (fired|sacked|promoted)\b/i;

/** Which fixed text a message is answered with, before anything else is looked at; `null` for none. */
export function fixedKindOf(
  report: RateeReportDetail,
  message: string,
): CoachFixedKind | null {
  if (AUTHORSHIP.test(message)) {
    return 'AUTHORSHIP';
  }
  const withheld = report.groups.some(
    (group) =>
      group.outcome === 'WITHHELD' &&
      GROUP_WORDS[group.raterGroupType].test(message),
  );
  if (withheld) {
    return 'WITHHELD';
  }
  if (COUNTS.test(message)) {
    return 'COUNTS';
  }
  return WORTH.test(message) ? 'WORTH' : null;
}

/** A signature only the stand-in gives: enough to tell a reply it made from one it did not. */
export function standInSignature(reply: CoachReply): string {
  const text = JSON.stringify(reply);
  let sum = 0;
  for (let at = 0; at < text.length; at += 1) {
    sum = (sum * 31 + text.charCodeAt(at)) >>> 0;
  }
  return `stand-in.${sum.toString(16)}`;
}

/** Whether a history is one the stand-in could have made: reader and coach in turn, every coach item signed by it. */
export function historyStands(history: readonly CoachHistoryItem[]): boolean {
  return history.every((item, at) =>
    at % 2 === 0
      ? item.role === 'reader'
      : item.role === 'coach' &&
        item.signature === standInSignature(item.reply),
  );
}

const OTHERS: readonly RaterGroupType[] = ['MANAGER', 'PEER', 'DIRECT_REPORT'];

/** The figure of the group that rated a question highest: what makes it a strength. */
function highestFigureOf(
  report: RateeReportDetail,
  questionId: string,
): CoachFigure | null {
  let best: CoachFigure | null = null;
  for (const group of OTHERS) {
    const figure = figureOf(report, questionId, group);
    if (figure && figure.mean !== null && (best === null || figure.mean > (best.mean ?? 0))) {
      best = figure;
    }
  }
  return best;
}

/** Every released comment of the report, in the report's own order. */
function commentsOf(report: RateeReportDetail): CoachQuote[] {
  return report.questions.flatMap((question) =>
    question.type === 'TEXT'
      ? question.cells.flatMap((cell) =>
          cell.outcome === 'RELEASED'
            ? cell.comments.map((text) => ({
                questionId: question.id,
                group: cell.raterGroupType,
                text,
              }))
            : [],
        )
      : [],
  );
}

const reply = (
  text: string,
  ask: string | null,
  shown: { figures?: readonly CoachFigure[]; quotes?: readonly CoachQuote[] } = {},
): CoachReply => ({
  text,
  figures: shown.figures ?? [],
  quotes: shown.quotes ?? [],
  ask,
  fixed: null,
});

function replyToChoice(
  report: RateeReportDetail,
  choice: CoachChoice,
): CoachReply {
  const guide = assistGuide.guidedReading(report);
  switch (choice) {
    case 'STRENGTHS':
      return reply(
        'These are the questions other people rated highest. They are worth knowing as well as the gaps are, because a plan built on what already works is easier to keep.',
        'When did one of these last show in your work?',
        {
          figures: guide.strengths.flatMap(({ key }) => {
            const figure = highestFigureOf(report, key);
            return figure ? [figure] : [];
          }),
        },
      );
    case 'GAPS':
      return reply(
        guide.gaps.length > 0
          ? 'Here your own rating and a group’s differ by a step or more. A gap is a difference in view. It does not say which view is right.'
          : 'Your own ratings and the groups’ are within a step of each other on every question, so there is no large gap to look at.',
        guide.gaps.length > 0
          ? 'Which of these surprises you most?'
          : 'Is there a question where you expected a difference?',
        {
          figures: guide.gaps.flatMap(({ questionId, group }) => {
            const figure = figureOf(report, questionId, group);
            return figure ? [figure] : [];
          }),
        },
      );
    case 'UNDERSTAND':
      return reply(
        'Tell me which comment or figure you would like to look at, in your own words, and I will show it beside what else the report says on the same question.',
        'Which one is on your mind?',
      );
    case 'GOALS':
      return reply(
        'A goal is easier to keep when it names a situation and one thing you will do differently in it. Two or three are enough. Write them in your own words in the plan.',
        'What is one situation in the next month where you could try something different?',
      );
  }
}

const WORDS = /[a-z]{5,}/g;
/** A message that ends a turn and asks nothing. */
const CLOSING = /^(ok(ay)?|thanks?( you)?|thank you( very much)?|ok(ay)?,? thanks?( you)?|great|got it|cheers|that helps|bye|goodbye)[.! ]*$/i;

function replyToMessage(
  report: RateeReportDetail,
  message: string,
): CoachReply {
  const said = new Set(message.toLowerCase().match(WORDS) ?? []);
  const comments = commentsOf(report);
  // Asked about the comments at large, the first one is where to begin.
  const touching =
    comments.find(({ text }) =>
      (text.toLowerCase().match(WORDS) ?? []).some((word) => said.has(word)),
    ) ?? (/\bcomments?\b/i.test(message) ? comments[0] : undefined);
  if (CLOSING.test(message.trim())) {
    return reply(
      'You are welcome. The report will keep, so take your time with it.',
      null,
    );
  }
  if (comments.length === 0) {
    return reply(
      'The report shows no comments for this cycle, so the figures are what there is to go on.',
      'Which figure would you like to look at?',
    );
  }
  // Nothing in the report touches what was said: no comment is shown for the sake of showing one.
  if (!touching) {
    return reply(
      'I can only go by what the report shows, and nothing in it speaks to that directly. Name a question or a comment and I will show what the report says on it.',
      'Which one is on your mind?',
    );
  }
  const shown = touching;
  return reply(
    'That is a fair thing to wonder about. I cannot say whether a comment is right, and I was not there. This is one comment from the report that touches on it.',
    'Can you think of a recent situation this might describe?',
    { quotes: [shown] },
  );
}

const refused = (
  code: CoachRefused['code'],
  retryAfterSeconds?: number,
): CoachRefused => ({
  kind: 'REFUSED',
  code,
  ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
});

const answered = (said: string, given: CoachReply): CoachAnswer => ({
  kind: given.fixed === null ? 'REPLY' : 'FIXED',
  said,
  reply: given,
  signature: standInSignature(given),
  partial: false,
});

export interface StandInDay {
  /** The turns this person has had today, this one not counted. */
  readonly turnsToday: number;
  /** Whether "coach busy" was already answered as busy once: the next try is answered. */
  readonly wasBusy: boolean;
}

/** One turn of the stand-in over the reader's own report. */
export function standInTurn(
  report: RateeReportDetail,
  request: CoachTurnRequest,
  day: StandInDay,
): CoachTurn {
  if (!historyStands(request.history)) {
    return refused('COACH_HISTORY_REFUSED');
  }
  const message = request.message?.trim() ?? null;
  if ((message === null) === (request.choice === null) || message === '') {
    return refused('COACH_BAD_REQUEST');
  }
  if (message !== null) {
    // The fixed refusals come first and cost nothing: no limit is spent on them.
    const fixed = fixedKindOf(report, message);
    if (fixed) {
      return answered(message, {
        text: COACH_FIXED_TEXT[fixed],
        figures: [],
        quotes: [],
        ask: null,
        fixed,
      });
    }
    switch (message.toLowerCase()) {
      case 'coach limit':
        return refused('COACH_LIMIT_SERVICE');
      case 'coach down':
        return refused('COACH_UNAVAILABLE');
      case 'coach busy':
        if (!day.wasBusy) {
          return refused('COACH_BUSY', 1);
        }
        break;
    }
  }
  if (day.turnsToday >= STAND_IN_TURNS_A_DAY) {
    return refused('COACH_LIMIT_PERSON');
  }
  return request.choice !== null
    ? answered(
        COACH_CHOICE_TEXT[request.choice],
        replyToChoice(report, request.choice),
      )
    : answered(message ?? '', replyToMessage(report, message ?? ''));
}
