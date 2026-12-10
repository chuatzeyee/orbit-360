import type { IsoDateTime } from '@orbit360/contract';
import { actionsFor } from './cycle-actions';
import { aSummary } from './cycle.testing';

const COMPUTED_AT = '2026-12-22T06:07:00.000Z' as IsoDateTime;

describe('actionsFor', () => {
  it('a draft offers edit, activate and delete', () => {
    expect(actionsFor(aSummary({ status: 'DRAFT' }))).toEqual([
      'EDIT',
      'ACTIVATE',
      'DELETE',
    ]);
  });

  it('an active cycle offers completion, the end date and close', () => {
    expect(actionsFor(aSummary({ status: 'ACTIVE' }))).toEqual([
      'SEE_COMPLETION',
      'CHANGE_END_DATE',
      'CLOSE',
    ]);
  });

  it('a closed cycle whose results are ready offers release and archive', () => {
    const closed = aSummary({
      status: 'CLOSED',
      resultsStatus: 'COMPUTED',
      resultsComputedAt: COMPUTED_AT,
    });

    expect(actionsFor(closed)).toEqual(['RELEASE_RESULTS', 'ARCHIVE']);
  });

  it('a closed cycle whose results are released offers withdrawal in place of release', () => {
    const released = aSummary({
      status: 'CLOSED',
      resultsStatus: 'COMPUTED',
      resultsComputedAt: COMPUTED_AT,
      resultsReleased: true,
    });

    expect(actionsFor(released)).toEqual(['WITHDRAW_RESULTS', 'ARCHIVE']);
  });

  it.each(['NOT_COMPUTED', 'COMPUTING', 'FAILED'] as const)(
    'a closed cycle whose results are %s offers neither release nor archive',
    (resultsStatus) => {
      expect(actionsFor(aSummary({ status: 'CLOSED', resultsStatus }))).toEqual(
        [],
      );
    },
  );

  it('a release can be withdrawn while the results are being computed again', () => {
    const computingAgain = aSummary({
      status: 'CLOSED',
      resultsStatus: 'COMPUTING',
      resultsComputedAt: COMPUTED_AT,
      resultsReleased: true,
    });

    expect(actionsFor(computingAgain)).toEqual(['WITHDRAW_RESULTS']);
  });

  it('an archived cycle offers nothing that changes it', () => {
    const archived = aSummary({
      status: 'ARCHIVED',
      resultsStatus: 'COMPUTED',
      resultsComputedAt: COMPUTED_AT,
      resultsReleased: true,
    });

    expect(actionsFor(archived)).toEqual([]);
  });
});
