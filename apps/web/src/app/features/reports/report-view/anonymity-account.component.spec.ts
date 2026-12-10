import { AnonymityAccountComponent } from './anonymity-account.component';
import { AISHA_REPORT, TWO_GROUPS_REPORT } from './testing/report-fixtures';
import { render, words, wordsOf } from './testing/render';

describe('AnonymityAccountComponent', () => {
  it('carries the account of how anonymity works, with the cycle’s own minimum', () => {
    const account = render(AnonymityAccountComponent, {
      groups: AISHA_REPORT.groups,
    });

    expect(words(account)).toBe(
      "How anonymity works in this report Feedback from peers and from direct reports is shown only as a group, and only when at least three people in the group respond. A manager's feedback is always shown with the manager's name.",
    );
    expect(wordsOf(account, 'h2')).toEqual([
      'How anonymity works in this report',
    ]);
  });

  it('uses a minimum of five where the cycle records five', () => {
    const account = render(AnonymityAccountComponent, {
      groups: [
        {
          raterGroupType: 'PEER',
          outcome: 'WITHHELD',
          reason: 'TOO_FEW_RESPONSES',
          minimum: 5,
        },
      ],
    });

    expect(words(account)).toBe(
      'How anonymity works in this report Feedback from peers is shown only as a group, and only when at least five people in the group respond.',
    );
  });

  it('says nothing of peers or direct reports in a cycle that does not use them', () => {
    expect(
      words(
        render(AnonymityAccountComponent, { groups: TWO_GROUPS_REPORT.groups }),
      ),
    ).not.toMatch(/peers|direct reports/i);
  });
});
