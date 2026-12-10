import type {
  CycErrorCode,
  CycleStatus,
  RaterGroupType,
  UserId,
} from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { RATER_GROUP_WORD } from './cycle-labels';
import { STATE_IN_A_SENTENCE } from './cycle-words';

/** A failure that stops the person, or something they need only know. */
export type Tone = 'failure' | 'information';

/** What a refusal says on the page: what happened, then what to do. */
export interface Notice {
  readonly title: string;
  readonly next: string;
  readonly tone: Tone;
}

/** What the page that was refused knows, with which a sentence can name people. */
export interface MessageContext {
  readonly reviewer?: string;
  readonly reviewee?: string;
  readonly group?: RaterGroupType;
  /** The display name of a person the page has on screen; undefined where it has not. */
  readonly nameOf?: (userId: UserId) => string | undefined;
  /** The change of state that was asked for. */
  readonly action?: 'ACTIVATE' | 'CLOSE' | 'RELEASE_RESULTS';
}

const failed = (title: string, next: string): Notice => ({
  title,
  next,
  tone: 'failure',
});

const told = (title: string, next: string): Notice => ({
  title,
  next,
  tone: 'information',
});

const SHOWN_AS_IT_IS = 'The page now shows the latest state.';
const NOTHING_MORE = 'Nothing more to do.';

const names = new Intl.ListFormat('en-GB', { type: 'conjunction' });

const ONLY: Readonly<Record<NonNullable<MessageContext['action']>, string>> = {
  ACTIVATE: 'Only a draft can be activated',
  CLOSE: 'Only an active cycle can be closed',
  RELEASE_RESULTS: "Only a closed cycle's results can be released",
};

/** What an action finds when a colleague has taken it first. */
const ALREADY: Partial<
  Record<NonNullable<MessageContext['action']>, readonly [CycleStatus, string]>
> = {
  ACTIVATE: ['ACTIVE', 'This cycle is already active.'],
  CLOSE: ['CLOSED', 'This cycle is already closed.'],
};

const OWN: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'A self-assessment is given by the reviewee alone.',
  MANAGER: 'A person cannot be their own manager.',
  PEER: 'A person cannot be their own peer.',
  DIRECT_REPORT: 'A person cannot be their own direct report.',
};

/**
 * What happened and what to do for each of the twenty refusals of the cycles feature,
 * chosen from the code and its details and never from the server's message. The map is complete: a code taken out of it fails the type-check. It
 * moves beside the message map when that exists; the words stay this
 * feature's.
 */
const WORDS: {
  readonly [Code in CycErrorCode]: (
    failure: ApiFailure,
    context: MessageContext,
  ) => Notice;
} = {
  CYCLE_NAME_TAKEN: () =>
    failed('A cycle with this name already exists.', 'Choose another name.'),
  CYCLE_SURVEY_VERSION_NOT_AVAILABLE: (failure) => {
    const reason = failure.detailsFor(
      'CYCLE_SURVEY_VERSION_NOT_AVAILABLE',
    )?.reason;
    const what =
      reason === 'SURVEY_ARCHIVED'
        ? 'The survey of this version is archived.'
        : reason === 'VERSION_WITHDRAWN'
          ? 'This version is no longer offered for new cycles.'
          : 'This survey version no longer exists.';
    return failed(what, 'Choose another version.');
  },
  CYCLE_SURVEY_VERSION_FIXED: () =>
    failed(
      'The survey version is fixed once a cycle has assignments.',
      'Keep this version, or remove the assignments.',
    ),
  CYCLE_NOT_DRAFT: (failure) => {
    const status = failure.detailsFor('CYCLE_NOT_DRAFT')?.status;
    return failed(
      status
        ? `This cycle is now ${STATE_IN_A_SENTENCE[status]}, so it cannot be changed.`
        : 'This cycle is no longer a draft, so it cannot be changed.',
      SHOWN_AS_IT_IS,
    );
  },
  CYCLE_ARCHIVED: () =>
    failed('This cycle is archived and cannot be changed.', SHOWN_AS_IT_IS),
  CYCLE_TRANSITION_NOT_ALLOWED: (failure, { action }) => {
    const status = failure.detailsFor('CYCLE_TRANSITION_NOT_ALLOWED')?.status;
    const already = action && ALREADY[action];
    if (already && already[0] === status) {
      return told(already[1], NOTHING_MORE);
    }
    const state = status ? STATE_IN_A_SENTENCE[status] : 'in another state';
    return failed(
      action
        ? `${ONLY[action]}, and this cycle is ${state}.`
        : `This cycle is ${state}, so this can no longer be done.`,
      SHOWN_AS_IT_IS,
    );
  },
  CYCLE_HAS_NO_RATEES: () =>
    failed(
      'This cycle has no reviewees yet.',
      'Choose reviewees, then generate assignments.',
    ),
  CYCLE_NOT_READY: () =>
    failed(
      'This cycle cannot be activated yet.',
      'Fix what Readiness lists, then activate again.',
    ),
  CYCLE_SMALL_GROUPS_NOT_CONFIRMED: () =>
    failed(
      'New groups below the minimum have appeared since you checked.',
      'Tick each one under Readiness, then activate again.',
    ),
  CYCLE_PERSON_NOT_AVAILABLE: (failure, { nameOf }) => {
    const details = failure.detailsFor('CYCLE_PERSON_NOT_AVAILABLE');
    const ids = [
      ...(details?.notFoundUserIds ?? []),
      ...(details?.deactivatedUserIds ?? []),
    ];
    const known = ids.map((id) => nameOf?.(id));
    const allKnown =
      ids.length > 0 &&
      known.every((name): name is string => name !== undefined);
    const who = allKnown
      ? names.format(known as string[])
      : ids.length === 1
        ? 'One of the people chosen'
        : 'Some of the people chosen';
    return failed(
      `${who} can no longer be chosen.`,
      'The account is deactivated or no longer exists. Choose someone else.',
    );
  },
  ASSIGNMENT_RATEE_NOT_IN_CYCLE: (_failure, { reviewee }) =>
    failed(
      `${reviewee ?? 'This person'} is not a reviewee of this cycle.`,
      'Add them on the Reviewees page first.',
    ),
  ASSIGNMENT_RATER_GROUP_NOT_IN_USE: () =>
    failed(
      'This cycle does not use that rater group.',
      "Choose one of the cycle's rater groups.",
    ),
  ASSIGNMENT_SELF_RULE_BROKEN: (_failure, { group }) =>
    group === 'SELF'
      ? failed(
          OWN.SELF,
          'Choose the reviewee as the reviewer, or another rater group.',
        )
      : failed(group ? OWN[group] : OWN.PEER, 'Choose a different reviewer.'),
  ASSIGNMENT_RELATIONSHIP_NOT_HELD: (failure, context) => {
    const reviewer = context.reviewer ?? 'This person';
    const reviewee = context.reviewee ?? 'the reviewee';
    const recorded = failure.detailsFor(
      'ASSIGNMENT_RELATIONSHIP_NOT_HELD',
    )?.recordedRaterGroupType;
    const instead =
      'Generate assignments to add that feedback. Choose a different reviewer here.';
    if (recorded === 'MANAGER') {
      return failed(
        `${reviewer} is ${reviewee}'s manager and gives feedback as their manager.`,
        instead,
      );
    }
    if (recorded === 'DIRECT_REPORT') {
      return failed(
        `${reviewer} reports to ${reviewee} and gives feedback as a direct report.`,
        instead,
      );
    }
    const as = context.group === 'DIRECT_REPORT' ? 'direct report' : 'manager';
    return failed(
      `The reporting line does not record ${reviewer} as ${reviewee}'s ${as}.`,
      'Check the reporting line on the People page, or choose another rater group.',
    );
  },
  ASSIGNMENT_ALREADY_EXISTS: (failure, context) => {
    const group = failure.detailsFor(
      'ASSIGNMENT_ALREADY_EXISTS',
    )?.raterGroupType;
    const where = group ? ` in ${RATER_GROUP_WORD[group]}` : '';
    return failed(
      `${context.reviewer ?? 'This reviewer'} already has an assignment for ${context.reviewee ?? 'this reviewee'}${where}.`,
      'Nothing was added.',
    );
  },
  ASSIGNMENT_UPLOAD_FILE_INVALID: (failure) => {
    const reason = failure.detailsFor('ASSIGNMENT_UPLOAD_FILE_INVALID')?.reason;
    const what =
      reason === 'TOO_LARGE'
        ? 'The file is larger than 500 KB.'
        : reason === 'TOO_MANY_ROWS'
          ? 'The file has more than 1,000 rows.'
          : reason === 'HEADER_INVALID'
            ? 'The first line of the file must hold the three column names.'
            : reason === 'NO_ROWS'
              ? 'The file has a heading line and no rows.'
              : 'The file could not be read as CSV.';
    return failed(
      what,
      'Nothing was added. Fix the file, then choose it again.',
    );
  },
  ASSIGNMENT_UPLOAD_ROWS_IN_ERROR: () =>
    failed(
      'Some rows of the file are now in error.',
      'Nothing was added. The rows below say what has changed.',
    ),
  CYCLE_RESULTS_NOT_READY: (failure) =>
    failure.detailsFor('CYCLE_RESULTS_NOT_READY')?.resultsStatus === 'FAILED'
      ? failed(
          'Results could not be computed.',
          'Compute them again from the reports first.',
        )
      : failed(
          'Results are still being computed.',
          'Try again once they are ready.',
        ),
  CYCLE_RESULTS_ALREADY_RELEASED: () =>
    told('The results are already released.', NOTHING_MORE),
  CYCLE_RESULTS_NOT_RELEASED: () =>
    told('The results are not released.', 'There is nothing to withdraw.'),
};

function isWorded(code: string): code is CycErrorCode {
  return Object.hasOwn(WORDS, code);
}

/** The codes that say the cycle is not as the page shows it, so that it is read again. */
const STALE: readonly string[] = [
  'NOT_FOUND',
  'CYCLE_NOT_DRAFT',
  'CYCLE_ARCHIVED',
  'CYCLE_TRANSITION_NOT_ALLOWED',
  'CYCLE_HAS_NO_RATEES',
  'CYCLE_RESULTS_NOT_READY',
  'CYCLE_RESULTS_ALREADY_RELEASED',
  'CYCLE_RESULTS_NOT_RELEASED',
];

export function leavesCycleStale(error: unknown): boolean {
  return error instanceof ApiFailure && STALE.includes(error.code);
}

function wait(failure: ApiFailure): string {
  const stated = failure.detailsFor('RATE_LIMITED')?.retryAfterSeconds;
  const seconds = stated && stated > 0 ? Math.ceil(stated) : null;
  return seconds === null
    ? 'Try again in a minute.'
    : `Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`;
}

/**
 * A refused or failed call in the interface's words. `general` says what failed where
 * the code says nothing more particular: "The cycles could not be loaded." An
 * unexpected failure carries its request identifier; a call that had no answer says
 * so. Null where nothing is to be said: the session has ended, and the dialog over
 * the page is the message.
 */
export function explain(
  error: unknown,
  general: string,
  context: MessageContext = {},
): Notice | null {
  if (error instanceof NoAnswer) {
    return failed(
      general,
      'Orbit 360 could not be reached. Check your connection and try again.',
    );
  }
  if (!(error instanceof ApiFailure)) {
    return failed(general, 'Try again.');
  }
  if (isWorded(error.code)) {
    return WORDS[error.code](error, context);
  }
  switch (error.code) {
    case 'UNAUTHENTICATED':
      return null;
    case 'RATE_LIMITED':
      return failed(
        'Too many requests in a short time.',
        wait(error),
      );
    case 'FORBIDDEN':
      return failed(
        'You can no longer do this.',
        'Your role may have changed. Reload the page.',
      );
    default:
      return failed(
        general,
        error.requestId
          ? `Try again. If it keeps happening, quote this reference: ${error.requestId}.`
          : 'Try again.',
      );
  }
}
