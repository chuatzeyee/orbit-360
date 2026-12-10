import type { IdentifiedGroupType, RaterGroupType } from '@orbit360/contract';

/**
 * The closed set of sentences a failed computation may record as its reason.
 * Each is plain words, names no rater
 * of an anonymous group and quotes no answer. None is ever built from the
 * text of an error: the database client prints the arguments of a failed
 * call, and those can be answers.
 */

/** The greatest length of `cycles.results_failure_reason`. */
export const REASON_MAX_LENGTH = 500;

/** A computation that stops for a reason of the closed set: a setting that breaks the rule, the time limit, or a cycle whose survey version is gone. */
export class ComputationRefused extends Error {
  constructor(
    readonly reason: string,
    readonly kind:
      | 'SETTINGS'
      | 'TIME_LIMIT'
      | 'SURVEY_VERSION_UNREADABLE' = 'SETTINGS',
  ) {
    super(reason);
    this.name = 'ComputationRefused';
  }
}

/** A ratee with two responses in a group that has at most one. The runner names the ratee. */
export class MoreThanOneIdentifiedResponse extends Error {
  constructor(
    readonly rateeId: string,
    readonly raterGroupType: IdentifiedGroupType,
  ) {
    super('A ratee has more than one response in an identified group.');
    this.name = 'MoreThanOneIdentifiedResponse';
  }
}

const GROUP_WORDS: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'self',
  MANAGER: 'manager',
  PEER: 'peer',
  DIRECT_REPORT: 'direct-report',
};

const fit = (reason: string): string =>
  reason.length <= REASON_MAX_LENGTH
    ? reason
    : `${reason.slice(0, REASON_MAX_LENGTH - 1)}…`;

export const REASONS = {
  /** the words "interrupted by restart" are fixed. */
  interruptedByRestart:
    'The computation was interrupted by restart. Compute the results again.',
  surveyVersionUnreadable:
    'The survey version this cycle uses could not be read.',
  tookTooLong: 'The computation took longer than 15 minutes.',
  minimumTooLow: (group: RaterGroupType): string =>
    `The minimum this cycle records for the ${GROUP_WORDS[group]} group is not a whole number of 3 or more.`,
  recordedAsAnonymous: (group: RaterGroupType): string =>
    `This cycle records the ${GROUP_WORDS[group]} group as anonymous; it is always identified.`,
  recordedAsIdentified: (group: RaterGroupType): string =>
    `This cycle records the ${GROUP_WORDS[group]} group as identified; it is always anonymous.`,
  unknownGroup: 'This cycle records a rater group that is not one of the four.',
  moreThanOneResponse: (
    displayName: string,
    group: IdentifiedGroupType,
  ): string =>
    fit(`${displayName} has more than one ${GROUP_WORDS[group]} response.`),
  unexpected: (reference: string): string =>
    fit(
      `The computation stopped because of an unexpected error. Quote reference ${reference}.`,
    ),
} as const;
