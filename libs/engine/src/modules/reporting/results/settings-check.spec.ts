import { fourGroups } from '../testing/example-cycles';
import {
  ComputationRefused,
  REASONS,
  REASON_MAX_LENGTH,
} from './failure-reasons';
import { checkSettings, type GroupSetting } from './settings-check';

const reasonOf = (rows: readonly GroupSetting[]): string | undefined => {
  try {
    checkSettings(rows);
    return undefined;
  } catch (error) {
    if (error instanceof ComputationRefused) {
      return error.reason;
    }
    throw error;
  }
};
const withRow = (row: GroupSetting): GroupSetting[] =>
  fourGroups().map((valid) =>
    valid.groupType === row.groupType ? row : valid,
  );

describe('the settings check', () => {
  it('four valid rows pass, in the fixed order, each anonymous group with the cycle’s own minimum', () => {
    const rows = [...fourGroups(5)].reverse();

    expect(checkSettings(rows)).toEqual([
      { raterGroupType: 'SELF' },
      { raterGroupType: 'MANAGER' },
      { raterGroupType: 'PEER', minimum: 5 },
      { raterGroupType: 'DIRECT_REPORT', minimum: 5 },
    ]);
  });

  it('a cycle that uses only self and manager passes with those two', () => {
    expect(checkSettings(fourGroups().slice(0, 2))).toEqual([
      { raterGroupType: 'SELF' },
      { raterGroupType: 'MANAGER' },
    ]);
  });

  it.each<[string, GroupSetting, string]>([
    [
      'a peer minimum of 2',
      { groupType: 'PEER', isAnonymous: true, minResponses: 2 },
      'peer group is not a whole number of 3 or more',
    ],
    [
      'a direct-report group with no minimum',
      { groupType: 'DIRECT_REPORT', isAnonymous: true, minResponses: null },
      'direct-report group is not a whole number of 3 or more',
    ],
    [
      'a minimum that is not a whole number',
      { groupType: 'PEER', isAnonymous: true, minResponses: 3.5 },
      'peer group is not a whole number of 3 or more',
    ],
    [
      'a manager row recorded as anonymous',
      { groupType: 'MANAGER', isAnonymous: true, minResponses: 3 },
      'records the manager group as anonymous',
    ],
    [
      'a self row recorded as anonymous',
      { groupType: 'SELF', isAnonymous: true, minResponses: null },
      'records the self group as anonymous',
    ],
    [
      'a peer row recorded as identified',
      { groupType: 'PEER', isAnonymous: false, minResponses: null },
      'records the peer group as identified',
    ],
  ])('%s is refused by name', (_name, row, words) => {
    expect(reasonOf(withRow(row))).toContain(words);
  });

  it('a group that is not one of the four is refused', () => {
    expect(
      reasonOf([
        ...fourGroups(),
        { groupType: 'CUSTOMER', isAnonymous: true, minResponses: 3 },
      ]),
    ).toBe(REASONS.unknownGroup);
  });

  it('a reason never exceeds 500 characters, whatever a name holds', () => {
    const name = 'N'.repeat(600);

    expect(REASONS.moreThanOneResponse(name, 'MANAGER')).toHaveLength(
      REASON_MAX_LENGTH,
    );
    expect(REASONS.unexpected(name)).toHaveLength(REASON_MAX_LENGTH);
    for (const reason of [
      REASONS.interruptedByRestart,
      REASONS.surveyVersionUnreadable,
      REASONS.tookTooLong,
      REASONS.unknownGroup,
      REASONS.minimumTooLow('DIRECT_REPORT'),
      REASONS.recordedAsAnonymous('MANAGER'),
      REASONS.recordedAsIdentified('DIRECT_REPORT'),
    ]) {
      expect(reason.length).toBeLessThanOrEqual(REASON_MAX_LENGTH);
    }
  });

  it('the reason of an interruption holds the words "interrupted by restart"', () => {
    expect(REASONS.interruptedByRestart).toContain('interrupted by restart');
  });
});
