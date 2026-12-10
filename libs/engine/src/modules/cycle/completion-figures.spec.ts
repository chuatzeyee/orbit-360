import {
  completionFigures,
  countsByStatus,
  raterProgress,
} from './completion-figures';

const counts = (submitted: number, inProgress: number, notStarted: number) => ({
  totalCount: submitted + inProgress + notStarted,
  submittedCount: submitted,
  inProgressCount: inProgress,
  notStartedCount: notStarted,
});

describe('the completion rate, by the one rule', () => {
  it('88 of 124 is 71 per cent, with the four counts and what is outstanding', () => {
    expect(completionFigures(counts(88, 20, 16))).toEqual({
      totalCount: 124,
      submittedCount: 88,
      inProgressCount: 20,
      notStartedCount: 16,
      outstandingCount: 36,
      percentComplete: 71,
    });
  });

  it('955 of 956 is 99 per cent, never 100', () => {
    expect(completionFigures(counts(955, 1, 0)).percentComplete).toBe(99);
  });

  it('1 of 956 is 1 per cent, never 0', () => {
    expect(completionFigures(counts(1, 0, 955)).percentComplete).toBe(1);
  });

  it('is 100 only when everything is submitted and 0 only when nothing is', () => {
    expect(completionFigures(counts(7, 0, 0)).percentComplete).toBe(100);
    expect(completionFigures(counts(0, 3, 4)).percentComplete).toBe(0);
  });

  it('has no rate where there is no assignment', () => {
    expect(completionFigures(counts(0, 0, 0))).toEqual({
      totalCount: 0,
      submittedCount: 0,
      inProgressCount: 0,
      notStartedCount: 0,
      outstandingCount: 0,
      percentComplete: null,
    });
  });

  it('rounds to the nearest whole number', () => {
    expect(completionFigures(counts(1, 0, 2)).percentComplete).toBe(33);
    expect(completionFigures(counts(2, 0, 1)).percentComplete).toBe(67);
  });
});

describe('assignments counted by status', () => {
  it('reads the three statuses, with nought for one that is absent', () => {
    expect(countsByStatus({ SUBMITTED: 2, PENDING: 5 })).toEqual({
      totalCount: 7,
      submittedCount: 2,
      inProgressCount: 0,
      notStartedCount: 5,
    });
  });
});

describe('how far one rater has got', () => {
  it('not started when every assignment is pending', () => {
    expect(raterProgress(counts(0, 0, 3))).toBe('NOT_STARTED');
  });

  it('finished when every assignment is submitted', () => {
    expect(raterProgress(counts(4, 0, 0))).toBe('FINISHED');
  });

  it('part done for anything between', () => {
    expect(raterProgress(counts(1, 0, 1))).toBe('PART_DONE');
    expect(raterProgress(counts(0, 1, 2))).toBe('PART_DONE');
  });
});
