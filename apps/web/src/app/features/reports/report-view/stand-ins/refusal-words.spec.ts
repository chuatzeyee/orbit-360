import {
  ERROR_CODES,
  RPT_ERROR_CODES,
  type ErrorCode,
} from '@orbit360/contract';
import type { Failure } from '../../data/loaded';
import { refusalWords } from './refusal-words';

const failure = (
  code: ErrorCode | null,
  details?: unknown,
  requestId: string | null = 'req-7',
): Failure => ({ code, details, requestId });

describe('refusalWords', () => {
  it('no such report: says so, with nothing to try again and no cycle to go to', () => {
    expect(refusalWords(failure('REPORT_NOT_FOUND'), 'report')).toEqual({
      title: 'No such report.',
      next: 'The cycle does not exist, or this person was not reviewed in it.',
      tryAgain: false,
      toCycleReports: false,
    });
  });

  it('a malformed identifier in the address reads as no such report', () => {
    expect(refusalWords(failure('VALIDATION_FAILED'), 'report').title).toBe(
      'No such report.',
    );
  });

  it('a cycle that is not closed', () => {
    expect(
      refusalWords(failure('REPORT_CYCLE_NOT_CLOSED'), 'report'),
    ).toMatchObject({
      title: 'Reports appear when the cycle is closed.',
      tryAgain: false,
    });
  });

  it.each([
    ['NOT_COMPUTED', 'The results have not been computed yet.'],
    ['COMPUTING', 'The results are being computed.'],
    ['FAILED', 'The results could not be computed.'],
  ] as const)(
    'results that are not ready, by their state: %s',
    (resultsStatus, title) => {
      const words = refusalWords(
        failure('REPORT_RESULTS_NOT_READY', { resultsStatus }),
        'report',
      );

      expect(words.title).toBe(title);
      expect(words.toCycleReports).toBe(true);
    },
  );

  it('results that failed can be computed again from the cycle’s reports page', () => {
    expect(
      refusalWords(
        failure('REPORT_RESULTS_NOT_READY', { resultsStatus: 'FAILED' }),
        'report',
      ).next,
    ).toBe("Compute them again from the cycle's reports.");
  });

  it('a report that has not been released', () => {
    expect(refusalWords(failure('REPORT_NOT_RELEASED'), 'report')).toEqual({
      title: 'This report has not been released yet.',
      next: 'You can read it once your administrators release the results.',
      tryAgain: false,
      toCycleReports: false,
    });
  });

  it('a report that is not the reader’s to read: the same words whatever the reason', () => {
    expect(refusalWords(failure('FORBIDDEN'), 'report')).toMatchObject({
      title: 'This report is not available to you.',
      next: '',
    });
  });

  it.each([
    ['DRAFT', 'This cycle is a draft.'],
    ['ACTIVE', 'This cycle is still active.'],
    ['ARCHIVED', 'This cycle is archived.'],
  ] as const)(
    'results that cannot be computed again, by the state of the cycle: %s',
    (cycleStatus, next) => {
      expect(
        refusalWords(
          failure('RESULTS_NOT_RECOMPUTABLE', { cycleStatus }),
          'reports',
        ),
      ).toMatchObject({
        title: 'Results can be computed only for a closed cycle.',
        next,
      });
    },
  );

  it('a computation already in progress', () => {
    expect(
      refusalWords(failure('RESULTS_COMPUTATION_IN_PROGRESS'), 'reports').title,
    ).toBe('The results are already being computed.');
  });

  it('a survey version that cannot be read, with the reference to quote', () => {
    expect(
      refusalWords(failure('SURVEY_VERSION_UNREADABLE'), 'report'),
    ).toMatchObject({
      title:
        'The report cannot be shown because its survey could not be loaded.',
      next: 'If you report it, quote this reference: req-7.',
    });
  });

  it('too many requests, with how long to wait', () => {
    expect(
      refusalWords(
        failure('RATE_LIMITED', { retryAfterSeconds: 42 }),
        'reports',
      ),
    ).toMatchObject({
      title: 'Too many requests.',
      next: 'Try again in 42 seconds.',
    });
    expect(
      refusalWords(failure('RATE_LIMITED', { retryAfterSeconds: 1 }), 'reports')
        .next,
    ).toBe('Try again in 1 second.');
  });

  it('a report that could not be loaded: what failed, the way forward and the request identifier', () => {
    expect(refusalWords(failure('INTERNAL_ERROR'), 'report')).toEqual({
      title: 'The report could not be loaded.',
      next: 'Try again. If it keeps happening, quote this reference: req-7.',
      tryAgain: true,
      toCycleReports: false,
    });
  });

  it('the reports of a cycle that could not be loaded', () => {
    expect(
      refusalWords(failure('SERVICE_UNAVAILABLE'), 'reports'),
    ).toMatchObject({
      title: 'The reports could not be loaded.',
      tryAgain: true,
    });
  });

  it('no answer at all: there is no reference to quote', () => {
    expect(refusalWords(failure(null, undefined, null), 'report')).toEqual({
      title: 'The report could not be loaded.',
      next: 'Orbit could not be reached. Check your connection and try again.',
      tryAgain: true,
      toCycleReports: false,
    });
  });

  it('the words are chosen by the code and never taken from the server’s message, for every code of the contract', () => {
    for (const code of ERROR_CODES) {
      const { title, next } = refusalWords(failure(code), 'report');

      expect(title).toMatch(/^[A-Z].*\.$/);
      expect(`${title} ${next}`).not.toMatch(
        /withheld|suppressed|threshold|[A-Z]{2,}_[A-Z]/,
      );
    }
  });

  it('gives every code of this feature words of its own', () => {
    const general = refusalWords(failure('INTERNAL_ERROR'), 'report').title;

    for (const code of RPT_ERROR_CODES) {
      expect(refusalWords(failure(code), 'report').title).not.toBe(general);
    }
  });
});
