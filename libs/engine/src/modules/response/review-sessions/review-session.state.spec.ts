import {
  ASSIGNMENT_STATUSES,
  type AssignmentStatus,
  type IsoDateTime,
  type ReviewSessionState,
} from '@orbit360/contract';
import { lastOf, stateOf } from './review-session.state';

const moment = (text: string) => text as IsoDateTime;

/** The rule, written out again so that the table is checked against it and not against the code. */
function byRule6(statuses: readonly AssignmentStatus[]): ReviewSessionState {
  const submitted = statuses.filter((status) => status === 'SUBMITTED').length;
  if (submitted === statuses.length) {
    return 'SUBMITTED';
  }
  if (submitted > 0) {
    return 'PARTLY_SUBMITTED';
  }
  return statuses.includes('IN_PROGRESS') ? 'IN_PROGRESS' : 'NOT_STARTED';
}

/** Every mix of the three statuses over a number of members. */
function everyMix(members: number): AssignmentStatus[][] {
  return members === 0
    ? [[]]
    : everyMix(members - 1).flatMap((rest) =>
        ASSIGNMENT_STATUSES.map((status) => [status, ...rest]),
      );
}

describe('the state of a review session, worked out from its members', () => {
  it.each<[AssignmentStatus[], ReviewSessionState]>([
    [['PENDING', 'PENDING', 'PENDING', 'PENDING'], 'NOT_STARTED'],
    [['PENDING', 'IN_PROGRESS', 'PENDING', 'PENDING'], 'IN_PROGRESS'],
    [['IN_PROGRESS', 'IN_PROGRESS'], 'IN_PROGRESS'],
    [['SUBMITTED', 'SUBMITTED', 'IN_PROGRESS', 'PENDING'], 'PARTLY_SUBMITTED'],
    [['SUBMITTED', 'PENDING'], 'PARTLY_SUBMITTED'],
    [['SUBMITTED', 'SUBMITTED', 'SUBMITTED', 'SUBMITTED'], 'SUBMITTED'],
  ])('members %j give %s', (statuses, state) => {
    expect(stateOf(statuses)).toBe(state);
  });

  it('every mix of the three statuses, for two to five members, gives the state of the rule', () => {
    for (const members of [2, 3, 4, 5]) {
      for (const statuses of everyMix(members)) {
        expect({ statuses, state: stateOf(statuses) }).toEqual({
          statuses,
          state: byRule6(statuses),
        });
      }
    }
  });

  it('two of four submitted is partly submitted, whatever the other two are', () => {
    expect(stateOf(['SUBMITTED', 'SUBMITTED', 'PENDING', 'PENDING'])).toBe(
      'PARTLY_SUBMITTED',
    );
  });
});

describe('the latest of several moments', () => {
  it('the time of the last submission is the latest of the members’ times', () => {
    expect(
      lastOf([
        moment('2026-11-26T02:42:00.000Z'),
        moment('2026-11-27T09:00:00.000Z'),
        moment('2026-11-26T23:59:59.999Z'),
      ]),
    ).toBe('2026-11-27T09:00:00.000Z');
  });

  it('a member with no time is passed over', () => {
    expect(lastOf([null, moment('2026-11-26T02:42:00.000Z'), null])).toBe(
      '2026-11-26T02:42:00.000Z',
    );
  });

  it('no time at all gives none', () => {
    expect(lastOf([null, null])).toBeNull();
    expect(lastOf([])).toBeNull();
  });
});
