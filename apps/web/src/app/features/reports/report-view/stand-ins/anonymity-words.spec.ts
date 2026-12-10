import {
  MANAGER_IS_NAMED,
  NOT_AN_ERROR,
  NOT_SHOWN,
  noResponse,
  notIncluded,
  notShownReason,
  shownOnlyAsAGroup,
} from './anonymity-words';

describe('the anonymity sentences', () => {
  it('a group that is not shown, with the cycle’s own minimum as a word', () => {
    expect(notShownReason('PEER', 'TOO_FEW_RESPONSES', 3)).toBe(
      'Fewer than three peers responded, so nothing from this group is shown.',
    );
    expect(notShownReason('DIRECT_REPORT', 'TOO_FEW_RESPONSES', 3)).toBe(
      'Fewer than three direct reports responded, so nothing from this group is shown.',
    );
  });

  it('the same sentence for a minimum of five', () => {
    expect(notShownReason('PEER', 'TOO_FEW_RESPONSES', 5)).toBe(
      'Fewer than five peers responded, so nothing from this group is shown.',
    );
  });

  it('a question that is not shown for a shown group', () => {
    expect(notShownReason('PEER', 'TOO_FEW_ANSWERS', 3)).toBe(
      'Fewer than three peers answered this question.',
    );
    expect(notShownReason('DIRECT_REPORT', 'TOO_FEW_ANSWERS', 5)).toBe(
      'Fewer than five direct reports answered this question.',
    );
  });

  it('the words that stand in the result’s place, and what the first notice among the comments adds', () => {
    expect(NOT_SHOWN).toBe('Not shown');
    expect(NOT_AN_ERROR).toBe(
      'This is not an error, and nothing is missing from the report.',
    );
  });

  it('a combined figure that leaves a group out', () => {
    expect(notIncluded('PEER')).toBe('Peers are not included.');
    expect(notIncluded('DIRECT_REPORT')).toBe(
      'Direct reports are not included.',
    );
    expect(notIncluded('MANAGER')).toBe('The manager is not included.');
  });

  it('an identified group without a response', () => {
    expect(noResponse('SELF')).toBe('No self-assessment was submitted.');
    expect(noResponse('MANAGER')).toBe("No manager's feedback was submitted.");
  });

  it('how anonymity works, for the anonymous groups the cycle uses and its minimum', () => {
    expect(shownOnlyAsAGroup(['PEER', 'DIRECT_REPORT'], 3)).toBe(
      'Feedback from peers and from direct reports is shown only as a group, and only when at least three people in the group respond.',
    );
    expect(shownOnlyAsAGroup(['PEER'], 5)).toBe(
      'Feedback from peers is shown only as a group, and only when at least five people in the group respond.',
    );
    expect(MANAGER_IS_NAMED).toBe(
      "A manager's feedback is always shown with the manager's name.",
    );
  });

  it('no sentence uses a word the interface never says, or any number but the minimum', () => {
    const sentences = [
      notShownReason('PEER', 'TOO_FEW_RESPONSES', 3),
      notShownReason('DIRECT_REPORT', 'TOO_FEW_ANSWERS', 4),
      NOT_SHOWN,
      NOT_AN_ERROR,
      notIncluded('PEER'),
      noResponse('SELF'),
      shownOnlyAsAGroup(['PEER', 'DIRECT_REPORT'], 3),
      MANAGER_IS_NAMED,
    ];

    for (const sentence of sentences) {
      expect(sentence).not.toMatch(/withheld|suppressed|threshold/i);
      expect(sentence).not.toMatch(/\d/);
    }
  });
});
