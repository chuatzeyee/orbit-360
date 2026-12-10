import {
  GROUP_NAMES,
  NOTHING_SUBMITTED,
  NOT_ANSWERED,
  QUESTION_TYPES,
  confidentialityNotice,
  howAnonymityWorks,
  withheldReason,
} from './words';

describe('the words written into a file', () => {
  it('names the rater groups and the question types as the interface does', () => {
    expect(GROUP_NAMES).toEqual({
      SELF: 'Self',
      MANAGER: 'Manager',
      PEER: 'Peers',
      DIRECT_REPORT: 'Direct reports',
    });
    expect(QUESTION_TYPES).toEqual({
      RATING: 'Rating',
      MCQ: 'Multiple choice',
      TEXT: 'Text',
    });
  });

  // Column 12
  // already says "No", so the reason stands without the words "Not shown."
  it('a group that is not shown: the direction’s sentence, for a minimum of three', () => {
    expect(withheldReason('PEER', 'TOO_FEW_RESPONSES', 3)).toBe(
      'Fewer than three peers responded, so nothing from this group is shown.',
    );
    expect(withheldReason('DIRECT_REPORT', 'TOO_FEW_RESPONSES', 3)).toBe(
      'Fewer than three direct reports responded, so nothing from this group is shown.',
    );
  });

  it('the sentence for a minimum of five says five', () => {
    expect(withheldReason('PEER', 'TOO_FEW_RESPONSES', 5)).toBe(
      'Fewer than five peers responded, so nothing from this group is shown.',
    );
    expect(withheldReason('DIRECT_REPORT', 'TOO_FEW_ANSWERS', 5)).toBe(
      'Fewer than five direct reports answered this question.',
    );
  });

  it('a question that is not shown for a group that is', () => {
    expect(withheldReason('DIRECT_REPORT', 'TOO_FEW_ANSWERS', 3)).toBe(
      'Fewer than three direct reports answered this question.',
    );
  });

  it('never states a number but the minimum, which is written as a word from three to ten', () => {
    expect(withheldReason('PEER', 'TOO_FEW_ANSWERS', 10)).toBe(
      'Fewer than ten peers answered this question.',
    );
  });

  it('an identified rater with nothing to show (stand-ins until reporting words them)', () => {
    expect(NOTHING_SUBMITTED).toEqual({
      SELF: 'No self-assessment was submitted.',
      MANAGER: 'The manager submitted no feedback.',
    });
    expect(NOT_ANSWERED).toBe('This question was not answered.');
  });

  it('how anonymity works: the report’s two sentences with the cycle’s minimum, and one more for a file', () => {
    expect(howAnonymityWorks(3)).toEqual([
      'Feedback from peers and from direct reports is shown only as a group, and only when at least three people in the group respond.',
      'A manager’s feedback is always shown with the manager’s name.',
      'A row marked as not shown holds nothing about that group.',
    ]);
    expect(howAnonymityWorks(5)[0]).toContain('at least five people');
  });

  it('with no anonymous group in the cycle, it says nothing of a minimum', () => {
    expect(howAnonymityWorks(null)).toEqual([
      'A manager’s feedback is always shown with the manager’s name.',
      'A row marked as not shown holds nothing about that group.',
    ]);
  });

  it('says that the file is confidential and kept for seven days', () => {
    expect(confidentialityNotice()).toBe(
      'This file is confidential. It is kept in Orbit 360 for seven days.',
    );
  });
});
