import type { CyclePurpose, RaterGroupType } from '@orbit360/contract';

/**
 * The fixed words Orbit offers for telling people about a cycle: five
 * messages an administrator copies into their own e-mail (Orbit sends
 * none), and the notice a reviewer and a reviewee read in the product. The
 * purpose and who-reads sentences come from one place, so the page and the
 * e-mail cannot disagree.
 */

/** The purpose of a cycle, as the contract names it. */
export type CyclePurposeWord = CyclePurpose;

export const PURPOSE_SENTENCES: Readonly<Record<CyclePurposeWord, string>> = {
  DEVELOPMENT: 'The feedback is for each person’s own development.',
  APPRAISAL: 'The feedback is used in performance appraisal.',
  BOTH: 'The feedback is for each person’s development and is used in performance appraisal.',
};

export interface NoticeGroup {
  readonly raterGroupType: RaterGroupType;
  readonly isAnonymous: boolean;
  readonly minimum: number | null;
}

const AS: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'yourself',
  MANAGER: 'a manager',
  PEER: 'a peer',
  DIRECT_REPORT: 'a direct report',
};
const FROM: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'yourself',
  MANAGER: 'your manager',
  PEER: 'your peers',
  DIRECT_REPORT: 'your direct reports',
};

function listed(items: readonly string[], last: 'and' | 'or'): string {
  return items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`;
}

/** Who reads the answers, by the groups the cycle uses. */
export function whoReads(
  organisation: string,
  groups: readonly NoticeGroup[],
): string {
  const anonymous = groups.filter(
    (group) => group.isAnonymous && group.minimum !== null,
  );
  const minimums = [...new Set(anonymous.map(({ minimum }) => minimum))];
  const combined = minimums.map((minimum) => {
    const these = anonymous
      .filter((group) => group.minimum === minimum)
      .map(({ raterGroupType }) => AS[raterGroupType]);
    return `Answers given as ${listed(these, 'or')} are shown only combined with the others of that group, and only when at least ${minimum} people answer.`;
  });
  const named = groups
    .filter((group) => !group.isAnonymous)
    .map(({ raterGroupType }) => raterGroupType);
  const identified =
    named.includes('MANAGER') && named.includes('SELF')
      ? 'Answers given as a manager, and a person’s answers about themselves, are shown with the name.'
      : named.includes('MANAGER')
        ? 'Answers given as a manager are shown with the name.'
        : named.includes('SELF')
          ? 'A person’s answers about themselves are shown with the name.'
          : null;
  return [
    ...combined,
    ...(combined.length > 0
      ? ['Comments are shown word for word, without a name.']
      : []),
    ...(identified ? [identified] : []),
    `Administrators of ${organisation} can see who has submitted.`,
    'The person who operates Orbit, and its database host, can read stored answers.',
  ].join(' ');
}

/** Who runs the AI coach's model, as the operator recorded it. */
export interface CoachFacts {
  readonly providerName: string;
  readonly providerPlaces: string;
  /** One sentence on what the provider keeps. */
  readonly retentionLine: string;
}

const sentence = (text: string): string => {
  const trimmed = text.trim();
  return trimmed === '' || /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
};

/**
 * What a reviewer is told, before the first answer, of a cycle whose readers
 * may use the AI coach: that their answers may be sent to the model's
 * provider, where, how they are labelled and what is kept. Empty for a cycle
 * without the coach. The words are fixed: a model writes none of them.
 */
export function coachSentences(
  coach: CoachFacts | null | undefined,
  groups: readonly NoticeGroup[],
): string[] {
  if (!coach) {
    return [];
  }
  const anonymous = groups
    .filter((group) => group.isAnonymous)
    .map(({ raterGroupType }) => AS[raterGroupType]);
  const named = groups
    .filter((group) => !group.isAnonymous)
    .map(({ raterGroupType }) => raterGroupType);
  const labelled =
    named.includes('MANAGER') && named.includes('SELF')
      ? 'Answers given as a manager are labelled as the manager’s, and a person’s answers about themselves as their own.'
      : named.includes('MANAGER')
        ? 'Answers given as a manager are labelled as the manager’s.'
        : named.includes('SELF')
          ? 'A person’s answers about themselves are labelled as their own.'
          : null;
  return [
    'After release, the person you are reviewing may talk their report through with an AI coach.',
    anonymous.length > 0
      ? `Your answers as ${listed(anonymous, 'or')}, without your name, would then be sent to ${coach.providerName} in ${coach.providerPlaces}.`
      : `Your answers would then be sent to ${coach.providerName} in ${coach.providerPlaces}.`,
    ...(labelled ? [labelled] : []),
    sentence(coach.retentionLine),
    'Names you type inside a comment are sent as typed, except the reviewee’s and their manager’s.',
  ].filter((each) => each !== '');
}

/** What every message is filled from. Dates are given as the text to show. */
export interface MessageFacts {
  readonly organisation: string;
  /** The organisation's address in Orbit. */
  readonly address: string;
  readonly cycle: string;
  readonly endDate: string;
  readonly groups: readonly NoticeGroup[];
  readonly purpose: CyclePurposeWord;
  /** Months a closed cycle is kept. */
  readonly months: number;
  readonly officer: string;
  readonly officerContact: string;
  /** Who runs the AI coach's model, where the cycle has the coach. Left out: no coach. */
  readonly coach?: CoachFacts | null;
}

export const MESSAGE_KINDS = [
  'INVITATION',
  'REVIEWERS',
  'REVIEWEES',
  'REMINDER',
  'REPORT_READY',
] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const MESSAGE_NAMES: Readonly<Record<MessageKind, string>> = {
  INVITATION: 'Invitation',
  REVIEWERS: 'To reviewers',
  REVIEWEES: 'To reviewees',
  REMINDER: 'Reminder',
  REPORT_READY: 'Report ready',
};

export interface Message {
  readonly subject: string;
  readonly body: string;
}

/** The retention sentence, the same in every message and in the notice. */
/**
 * How long: the day deletion is due, not a promise that it has happened by
 * then. A shorter period the organisation chooses later applies, deletion
 * waits for a request about personal data, and it runs when Orbit is next used.
 */
export const keptFor = (months: number): string =>
  `Answers and reports are due for deletion ${months} months after the cycle closes, or sooner if the period is shortened. An open request about personal data holds deletion until it is answered.`;

export function messageFor(kind: MessageKind, facts: MessageFacts): Message {
  const { organisation, address, cycle, endDate, officer, officerContact } =
    facts;
  const purpose = PURPOSE_SENTENCES[facts.purpose];
  const who = whoReads(organisation, facts.groups);
  const kept = keptFor(facts.months);
  const ask = `Questions about your personal data go to ${officer}, ${officerContact}.`;
  const coach = coachSentences(facts.coach, facts.groups).join(' ');
  const withCoach = coach === '' ? '' : ` ${coach}`;
  switch (kind) {
    case 'INVITATION':
      return {
        subject: `${organisation} on Orbit`,
        body: `${organisation} has added you to Orbit, a service for 360 peer reviews. To join, open ${address} and sign in with the Google account for this address, then accept the invitation. Orbit holds your name, work e-mail address, job title and manager, as ${organisation} entered them. ${ask}`,
      };
    case 'REVIEWERS':
      return {
        subject: `${cycle}: your feedback by ${endDate}`,
        body: `You are asked to give feedback in ${cycle}, open until ${endDate}. Open ${address} and sign in; your reviews are under My feedback. ${purpose} ${who} ${kept}${withCoach} ${ask}`,
      };
    case 'REVIEWEES':
      return {
        subject: `${cycle}: feedback about you`,
        body: `${organisation} is collecting feedback about you in ${cycle}, from ${listed(
          facts.groups.map(({ raterGroupType }) => FROM[raterGroupType]),
          'and',
        )}, until ${endDate}. ${purpose} Your report is read by you and your manager once it is released, and by the administrators of ${organisation}. ${who} ${kept} You may ask ${officer}, ${officerContact}, for access to your personal data or for a correction.`,
      };
    case 'REMINDER':
      return {
        subject: `${cycle} closes on ${endDate}`,
        body: `${cycle} closes on ${endDate}. Your reviews are at ${address}, under My feedback.`,
      };
    case 'REPORT_READY':
      return {
        subject: `${cycle}: your report`,
        body: `Your report for ${cycle} is ready at ${address}, under My reports. Guide, on that page, helps you turn it into a plan for your manager.`,
      };
  }
}

/** The sentences of the notice a person reads before answering, and as a reviewee. */
export function noticeSentences(facts: {
  readonly organisation: string;
  readonly groups: readonly NoticeGroup[];
  /** Null for a cycle started before purposes were kept: the notice then says nothing of one. */
  readonly purpose: CyclePurposeWord | null;
  readonly months: number;
  readonly officer: string | null;
  readonly officerContact: string | null;
  /** Who runs the AI coach's model, where the cycle has the coach and the reader of the notice is a reviewer. */
  readonly coach?: CoachFacts | null;
}): string[] {
  const coach = coachSentences(facts.coach, facts.groups).join(' ');
  return [
    ...(facts.purpose ? [PURPOSE_SENTENCES[facts.purpose]] : []),
    whoReads(facts.organisation, facts.groups),
    keptFor(facts.months),
    ...(coach === '' ? [] : [coach]),
    ...(facts.officer && facts.officerContact
      ? [
          `You may ask ${facts.officer}, ${facts.officerContact}, for access to your personal data or for a correction.`,
        ]
      : []),
  ];
}
