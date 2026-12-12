import type {
  CoachChoice,
  CoachProvider,
  CoachRefusalCode,
  RaterGroupType,
} from '@orbit360/contract';

// The fixed words of the coach, written once. Labels alone, except where a
// sentence is a legal notice, an error, or the panel for a reader in
// distress, which is written by people and never by a model.

export const COACH = {
  title: 'Coach',
  open: 'Talk it through',
  close: 'Close',
  someone: 'Someone to talk to',
  start: 'Start',
  message: 'Message',
  send: 'Send',
  waiting: 'One moment',
  you: 'You',
  toGuide: 'Carry on with the guide',
  toReport: 'Back to my report',
  toCoach: 'Back to the coach',
  tryAgain: 'Try again',
  plan: 'Write my plan',
  useful: 'Was this useful',
  yes: 'Yes',
  no: 'No',
  thanks: 'Thank you',
  partial: 'The coach has read your figures and some of your comments',
  highest: 'Highest',
  lowest: 'Lowest',
  own: 'Self',
} as const;

/** Where a reader may start, as the chips say it. */
export const CHOICE_LABEL: Readonly<Record<CoachChoice, string>> = {
  STRENGTHS: 'Strengths',
  GAPS: 'Gaps',
  UNDERSTAND: 'A comment or figure',
  GOALS: 'Goals',
};

export const GROUP_LABEL: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'Self',
  MANAGER: 'Manager',
  PEER: 'Peers',
  DIRECT_REPORT: 'Direct reports',
};

/** A sentence that ends with one full stop, however it was given. */
const sentence = (text: string): string => {
  const trimmed = text.trim();
  return trimmed === '' || /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
};

/**
 * The notice a reader is shown before the first message, once a session. A
 * legal notice, so it is sentences: what the coach is, what is sent, to whom
 * and where, what is kept, and what it cannot be trusted for.
 */
export function noticeSentences(provider: CoachProvider): string[] {
  return [
    'This is an AI, not a person.',
    `It reads your report for this cycle and your messages. They are sent to ${provider.providerName}, which runs the model, in ${provider.providerPlaces}.`,
    'Your name and your manager’s are taken out first. A name somebody typed inside a comment is sent as typed.',
    sentence(provider.retentionLine),
    'It can be wrong, and a comment can try to mislead it, so check what it says against your report.',
    'Do not type health or family details.',
    'Orbit keeps no conversation and shows nobody in your organisation what was said.',
  ].filter((each) => each !== '');
}

// The coach's day ends at midnight UTC, which is eight in the morning in Singapore.
const OPENS_AGAIN = 'It opens again at 8 in the morning, Singapore time';

/** What a refused turn says, in Orbit's own words: one line each, and never a word of the provider's. */
export const REFUSED: Readonly<Record<CoachRefusalCode, string>> = {
  COACH_OFF: 'The coach is switched off',
  REPORT_NOT_FOUND: 'The coach is switched off',
  COACH_BAD_REQUEST: 'This report is too large for the coach',
  COACH_HISTORY_REFUSED: 'The coach cannot answer right now',
  COACH_BUSY: 'The coach is busy. Try again in a minute',
  COACH_LIMIT_SERVICE: `The coach has reached today’s limit. ${OPENS_AGAIN}`,
  COACH_LIMIT_ORGANISATION: `The coach has reached today’s limit. ${OPENS_AGAIN}`,
  COACH_LIMIT_PERSON: `You have reached today’s limit with the coach. ${OPENS_AGAIN}`,
  COACH_UNAVAILABLE: 'The coach cannot answer right now',
};

/** The refusals after which the same message may be sent again. */
export const CAN_RETRY: ReadonlySet<CoachRefusalCode> = new Set([
  'COACH_BUSY',
  'COACH_UNAVAILABLE',
  'COACH_HISTORY_REFUSED',
]);

/**
 * The panel for a reader in distress. Written by a person, fixed, and the
 * same for everyone: no model writes or chooses a word of it. 1767 and 995
 * were read on each service's own page on 2026-12-12; 1771 was found
 * through a search only (its own page would not open) and is the owner's
 * to confirm before the coach is switched on.
 */
export const DISTRESS = {
  title: 'Someone to talk to',
  text: [
    'Feedback can be hard to read. You do not have to carry it alone, and the coach is not the right help for how you feel right now.',
  ],
  inOrganisation: 'In your organisation',
  lines: [
    { name: 'Samaritans of Singapore, 24 hours', number: '1767' },
    { name: 'National mindline, 24 hours', number: '1771' },
    { name: 'In an emergency', number: '995' },
  ],
} as const;

/** The first line of a plan written beside the coach. It says whose words the plan is. */
export const PLAN_LINE =
  'Written by me with Orbit’s AI coach. It is not feedback from colleagues';
