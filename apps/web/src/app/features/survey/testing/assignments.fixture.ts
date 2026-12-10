import type {
  Answer,
  AssignmentDetail,
  AssignmentEntry,
  AssignmentId,
  AssignmentSummary,
  CycleId,
  DateOnly,
  IsoDateTime,
  LandingPage,
  RaterCycle,
  ReviewSessionEntry,
  ReviewSessionId,
} from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';
import { ERROR_STATUS, type ErrorCode } from '@orbit360/contract';
import { progressOf } from '../form/progress';
import { NO_ANSWER, valueOf } from '../form/answers';
import { VERSION } from './version.fixture';

// Assignments and a landing page as the contract sends them, for this feature's specs.
// The people are those of the worked example. Test sources only.

export function assignmentId(n: number): AssignmentId {
  return `d0000000-0000-4000-8000-${String(n).padStart(12, '0')}` as AssignmentId;
}

export const BEN = assignmentId(1);
export const TODAY = '2026-11-26' as DateOnly;
export const DUE = '2026-12-04' as DateOnly;
export const AT_14_30 = '2026-12-02T06:30:00.000Z' as IsoDateTime;

export const YEAR_END: RaterCycle = {
  id: 'e0000000-0000-4000-8000-000000000001' as CycleId,
  name: 'Year-end 360 review 2026',
  dueDate: DUE,
  status: 'ACTIVE',
};

/** Aisha's assignment to rate Ben, who reports to her; not started. */
export function aSummary(
  extra: Partial<AssignmentSummary> = {},
): AssignmentSummary {
  return {
    id: BEN,
    cycle: YEAR_END,
    surveyTitle: VERSION.title,
    ratee: { displayName: 'Ben Thorne', jobTitle: null, division: null },
    raterGroupType: 'MANAGER',
    anonymity: { isAnonymous: false, minimum: null },
    status: 'PENDING',
    submittedAt: null,
    isOverdue: false,
    progress: progressOf(VERSION, () => NO_ANSWER),
    ...extra,
  };
}

/** The same assignment opened: the version, the stored answers and the save counter. */
export function aDetail(
  extra: Partial<AssignmentDetail> = {},
): AssignmentDetail {
  const answers: readonly Answer[] = extra.answers ?? [];
  const survey = extra.survey ?? VERSION;
  const stored = new Map(answers.map((a) => [a.questionId, valueOf(a)]));
  return {
    ...aSummary({
      status: answers.length > 0 ? 'IN_PROGRESS' : 'PENDING',
      progress: progressOf(survey, (id) => stored.get(id) ?? NO_ANSWER),
    }),
    saveCounter: answers.length,
    survey,
    answers,
    // No pictures unless a test gives some.
    images: [],
    ...extra,
  };
}

/** As a peer, in a cycle whose minimum is three. */
export const AS_PEER: Partial<AssignmentSummary> = {
  ratee: { displayName: 'Aisha Redfern', jobTitle: null, division: null },
  raterGroupType: 'PEER',
  anonymity: { isAnonymous: true, minimum: 3 },
};

/** As a direct report, rating one's own manager. */
export const AS_DIRECT_REPORT: Partial<AssignmentSummary> = {
  ratee: { displayName: 'Aisha Redfern', jobTitle: null, division: null },
  raterGroupType: 'DIRECT_REPORT',
  anonymity: { isAnonymous: true, minimum: 3 },
};

/** The self-assessment: the ratee's name is the rater's own. */
export const AS_SELF: Partial<AssignmentSummary> = {
  ratee: { displayName: 'Aisha Redfern', jobTitle: null, division: null },
  raterGroupType: 'SELF',
  anonymity: { isAnonymous: false, minimum: null },
};

export const SUBMITTED: Partial<AssignmentSummary> = {
  status: 'SUBMITTED',
  submittedAt: AT_14_30,
};

export function anEntry(
  extra: Partial<AssignmentSummary> = {},
): AssignmentEntry {
  return { kind: 'ASSIGNMENT', assignment: aSummary(extra) };
}

/** A review session of two members, as the entry will be sent. */
export function aReviewSession(
  extra: Partial<ReviewSessionEntry['reviewSession']> = {},
): ReviewSessionEntry {
  return {
    kind: 'REVIEW_SESSION',
    reviewSession: {
      id: 'f0000000-0000-4000-8000-000000000001' as ReviewSessionId,
      cycle: YEAR_END,
      surveyTitle: VERSION.title,
      state: 'IN_PROGRESS',
      isOverdue: false,
      progress: {
        answered: 2,
        required: 6,
        answeredCount: 3,
        questionCount: 14,
      },
      lastSubmittedAt: null,
      lastSavedAt: null,
      members: [],
      ...extra,
    },
  };
}

export function aLandingPage(
  items: LandingPage['items'],
  today: DateOnly = TODAY,
): LandingPage {
  return { items, today };
}

/** A refusal as the access layer hands it over. The message is the same for every code. */
export function refused(
  code: ErrorCode,
  details?: unknown,
  requestId: string | null = 'req-0042',
): ApiFailure {
  return new ApiFailure(
    ERROR_STATUS[code],
    code,
    'A sentence from the server.',
    details,
    requestId,
  );
}
