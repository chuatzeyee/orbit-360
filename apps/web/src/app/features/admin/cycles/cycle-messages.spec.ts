import { CYC_ERROR_CODES, type CycErrorCode } from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { explain, leavesCycleStale } from './cycle-messages';
import {
  AISHA,
  FARAH,
  IMRAN,
  KUMAR,
  aReadiness,
  aRefusal,
} from './cycle.testing';

const GENERAL = 'The assignment could not be added.';
const PAIR = { reviewer: IMRAN.displayName, reviewee: AISHA.displayName };

/** Details that satisfy each code which carries some. */
const DETAILS: Partial<Record<CycErrorCode, unknown>> = {
  CYCLE_SURVEY_VERSION_NOT_AVAILABLE: { reason: 'VERSION_WITHDRAWN' },
  CYCLE_NOT_DRAFT: { status: 'ACTIVE' },
  CYCLE_TRANSITION_NOT_ALLOWED: { status: 'CLOSED' },
  CYCLE_NOT_READY: { readiness: aReadiness({ canActivate: false }) },
  CYCLE_SMALL_GROUPS_NOT_CONFIRMED: { smallGroups: [] },
  CYCLE_PERSON_NOT_AVAILABLE: {
    notFoundUserIds: [],
    deactivatedUserIds: [KUMAR.id],
  },
  ASSIGNMENT_RELATIONSHIP_NOT_HELD: { recordedRaterGroupType: 'MANAGER' },
  ASSIGNMENT_ALREADY_EXISTS: { assignmentId: 'a-1', raterGroupType: 'PEER' },
  ASSIGNMENT_UPLOAD_FILE_INVALID: { reason: 'HEADER_INVALID' },
  ASSIGNMENT_UPLOAD_ROWS_IN_ERROR: { preview: { rows: [] } },
  CYCLE_RESULTS_NOT_READY: { resultsStatus: 'COMPUTING' },
};

describe('explain', () => {
  it.each(CYC_ERROR_CODES)(
    "%s gives what happened and what to do, in the interface's own words",
    (code) => {
      const notice = explain(aRefusal(code, DETAILS[code]), GENERAL, PAIR);

      expect(notice?.title).toMatch(/\.$/);
      expect(notice?.next).toMatch(/\.$/);
      const words = `${notice?.title} ${notice?.next}`;
      expect(words).not.toContain('A sentence from the server.');
      // Reviewer and reviewee; "rater group" is the one place the word stands.
      expect(words).not.toMatch(/\bratees?\b/i);
      expect(words.replace(/rater groups?/gi, '')).not.toMatch(/\braters?\b/i);
      // The product sends no e-mail, so nothing promises that anyone will be told.
      expect(words).not.toMatch(/notif|e-mail|will be told|remind/i);
    },
  );

  it('says who already has an assignment for whom, and in which rater group', () => {
    const refusal = aRefusal(
      'ASSIGNMENT_ALREADY_EXISTS',
      DETAILS.ASSIGNMENT_ALREADY_EXISTS,
    );

    expect(explain(refusal, GENERAL, PAIR)?.title).toBe(
      'Imran Hartwell already has an assignment for Aisha Redfern in Peers.',
    );
  });

  it('says that a person cannot be their own peer', () => {
    const notice = explain(aRefusal('ASSIGNMENT_SELF_RULE_BROKEN'), GENERAL, {
      ...PAIR,
      group: 'PEER',
    });

    expect(notice?.title).toBe('A person cannot be their own peer.');
  });

  it('says that a manager, or a direct report, gives feedback in that rater group instead', () => {
    const names = { reviewer: FARAH.displayName, reviewee: AISHA.displayName };
    const asManager = aRefusal('ASSIGNMENT_RELATIONSHIP_NOT_HELD', {
      recordedRaterGroupType: 'MANAGER',
    });
    const asReport = aRefusal('ASSIGNMENT_RELATIONSHIP_NOT_HELD', {
      recordedRaterGroupType: 'DIRECT_REPORT',
    });

    expect(explain(asManager, GENERAL, names)?.title).toBe(
      "Farah Inglis is Aisha Redfern's manager and gives feedback as their manager.",
    );
    expect(explain(asReport, GENERAL, names)?.title).toBe(
      'Farah Inglis reports to Aisha Redfern and gives feedback as a direct report.',
    );
  });

  it('says which relationship the reporting line does not record', () => {
    const refusal = aRefusal('ASSIGNMENT_RELATIONSHIP_NOT_HELD', {
      recordedRaterGroupType: null,
    });

    expect(
      explain(refusal, GENERAL, { ...PAIR, group: 'MANAGER' })?.title,
    ).toBe(
      "The reporting line does not record Imran Hartwell as Aisha Redfern's manager.",
    );
  });

  it('names the people who can no longer be chosen, where the page knows them', () => {
    const refusal = aRefusal(
      'CYCLE_PERSON_NOT_AVAILABLE',
      DETAILS.CYCLE_PERSON_NOT_AVAILABLE,
      400,
    );

    expect(
      explain(refusal, GENERAL, { nameOf: () => KUMAR.displayName })?.title,
    ).toBe('Kumar Penhale can no longer be chosen.');
    expect(explain(refusal, GENERAL)?.title).toBe(
      'One of the people chosen can no longer be chosen.',
    );
  });

  it('reads an activation that finds the cycle active as already done, not as a failure', () => {
    const refusal = aRefusal('CYCLE_TRANSITION_NOT_ALLOWED', {
      status: 'ACTIVE',
    });

    expect(explain(refusal, GENERAL, { action: 'ACTIVATE' })).toEqual({
      title: 'This cycle is already active.',
      next: 'Nothing more to do.',
      tone: 'information',
    });
  });

  it('says which state a cycle is in when it cannot be closed', () => {
    const refusal = aRefusal('CYCLE_TRANSITION_NOT_ALLOWED', {
      status: 'DRAFT',
    });

    expect(explain(refusal, GENERAL, { action: 'CLOSE' })?.title).toBe(
      'Only an active cycle can be closed, and this cycle is a draft.',
    );
  });

  it('tells results that are being computed from results that could not be', () => {
    const failed = aRefusal('CYCLE_RESULTS_NOT_READY', {
      resultsStatus: 'FAILED',
    });
    const computing = aRefusal('CYCLE_RESULTS_NOT_READY', {
      resultsStatus: 'COMPUTING',
    });

    expect(explain(failed, GENERAL)?.title).toBe(
      'Results could not be computed.',
    );
    expect(explain(computing, GENERAL)?.title).toBe(
      'Results are still being computed.',
    );
  });

  it('says nothing when the session has ended: the sign-in dialog is the message', () => {
    expect(
      explain(aRefusal('UNAUTHENTICATED', undefined, 401), GENERAL),
    ).toBeNull();
  });

  it('gives the wait of a rate limit in seconds', () => {
    const refusal = aRefusal('RATE_LIMITED', { retryAfterSeconds: 12 }, 429);

    expect(explain(refusal, GENERAL)?.next).toBe('Try again in 12 seconds.');
  });

  it('shows the request identifier of an unexpected failure, and says so when no answer came', () => {
    const unexpected = new ApiFailure(
      500,
      'INTERNAL_ERROR',
      'x',
      undefined,
      'req-42',
    );

    expect(explain(unexpected, GENERAL)).toEqual({
      title: GENERAL,
      next: 'Try again. If it keeps happening, quote this reference: req-42.',
      tone: 'failure',
    });
    expect(explain(new NoAnswer(), GENERAL)?.next).toBe(
      'Orbit 360 could not be reached. Check your connection and try again.',
    );
  });
});

describe('leavesCycleStale', () => {
  it('is true of every refusal that says the cycle is not as the page shows it', () => {
    const stale = CYC_ERROR_CODES.filter((code) =>
      leavesCycleStale(aRefusal(code, DETAILS[code])),
    );

    expect(stale).toEqual([
      'CYCLE_NOT_DRAFT',
      'CYCLE_ARCHIVED',
      'CYCLE_TRANSITION_NOT_ALLOWED',
      'CYCLE_HAS_NO_RATEES',
      'CYCLE_RESULTS_NOT_READY',
      'CYCLE_RESULTS_ALREADY_RELEASED',
      'CYCLE_RESULTS_NOT_RELEASED',
    ]);
    expect(leavesCycleStale(aRefusal('NOT_FOUND', undefined, 404))).toBe(true);
    expect(leavesCycleStale(new NoAnswer())).toBe(false);
  });
});
