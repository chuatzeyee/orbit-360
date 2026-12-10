import {
  RATER_GROUP_TYPES,
  type FeedbackAnonymity,
} from '@orbit360/contract';
import {
  ASSIGNMENT_STATUS_WORD,
  countWord,
  howShown,
  numberWord,
  outOf,
  relationship,
  whoSeesAComment,
} from './words';

const IDENTIFIED: FeedbackAnonymity = { isAnonymous: false, minimum: null };
const OF_THREE: FeedbackAnonymity = { isAnonymous: true, minimum: 3 };
const OF_FIVE: FeedbackAnonymity = { isAnonymous: true, minimum: 5 };

describe('the words held for the design system until its own exist', () => {
  it('an assignment has one shape and one word for each status', () => {
    expect(ASSIGNMENT_STATUS_WORD).toEqual({
      PENDING: { shape: 'hollow', word: 'Not started' },
      IN_PROGRESS: { shape: 'half', word: 'In progress' },
      SUBMITTED: { shape: 'filled', word: 'Submitted' },
    });
  });

  it('a number from one to ten is a word, and a figure above that', () => {
    expect(numberWord(3)).toBe('three');
    expect(countWord(2)).toBe('Two');
    expect(countWord(10)).toBe('Ten');
    expect(countWord(12)).toBe('12');
    // Bound with no-break spaces, so that the figure is never broken across two lines.
    expect(outOf(4, 12)).toBe('4\u00a0of\u00a012');
  });

  it('a peer’s answers are combined, and shown only when at least the cycle’s own minimum respond', () => {
    expect(howShown('PEER', OF_THREE)).toBe(
      'Your answers are combined with other peers’, and shown only when three or more of you respond.',
    );
    expect(howShown('PEER', OF_FIVE)).toContain('five or more of you respond');
  });

  it('a direct report’s answers are combined with other direct reports’', () => {
    expect(howShown('DIRECT_REPORT', OF_THREE)).toBe(
      'Your answers are combined with other direct reports’, and shown only when three or more of you respond.',
    );
  });

  it('a manager’s answers are shown with the manager’s name, and a self-assessment as the rater’s own', () => {
    expect(howShown('MANAGER', IDENTIFIED)).toBe(
      'Your answers are shown with your name.',
    );
    expect(howShown('SELF', IDENTIFIED)).toBe(
      'Your answers are shown as your own.',
    );
  });

  it('an identified group is never called combined, and an anonymous one is never said to carry the rater’s name', () => {
    for (const group of RATER_GROUP_TYPES) {
      expect(howShown(group, IDENTIFIED)).not.toContain('combined');
      expect(howShown(group, OF_THREE)).not.toContain('with your name');
      expect(howShown(group, OF_THREE)).not.toContain('as your own');
    }
  });

  it('says the relationship as the reviewer is told it', () => {
    expect(RATER_GROUP_TYPES.map(relationship)).toEqual([
      '',
      'Reports to you.',
      'Your peer.',
      'Your manager.',
    ]);
  });

  it('beside a comment box: word for word, without the name once enough have responded, and to leave out what would identify the rater', () => {
    expect(whoSeesAComment('PEER', OF_THREE, 'Aisha Redfern')).toBe(
      'Shown word for word in Aisha Redfern’s report, without your name, once three or more peers have responded. Leave out anything that would identify you.',
    );
    expect(whoSeesAComment('DIRECT_REPORT', OF_FIVE, 'Aisha Redfern')).toContain(
      'once five or more direct reports have responded',
    );
  });

  it('beside a manager’s comment box: word for word, with the name', () => {
    expect(whoSeesAComment('MANAGER', IDENTIFIED, 'Aisha Redfern')).toBe(
      'Shown word for word in Aisha Redfern’s report with your name. A manager’s feedback is not anonymous.',
    );
    expect(whoSeesAComment('SELF', IDENTIFIED, 'Aisha Redfern')).toBe(
      'Shown word for word in your own report, as yours.',
    );
  });

  it('no sentence promises more than the rule delivers, or uses a word the product does not', () => {
    const every = [
      ...RATER_GROUP_TYPES.flatMap((group) => [
        howShown(group, OF_THREE),
        howShown(group, IDENTIFIED),
        whoSeesAComment(group, OF_THREE, 'Aisha Redfern'),
        whoSeesAComment(group, IDENTIFIED, 'Aisha Redfern'),
      ]),
    ].join(' ');

    expect(every).not.toMatch(/withheld|suppressed|threshold|cannot be identified/i);
  });
});
