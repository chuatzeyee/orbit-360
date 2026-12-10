import {
  COMMENTS_SAYING_NOTHING_CHOICES,
  COMMENT_ANSWERS_SAYING_NOTHING,
  commentsSayingNothingOf,
  isCommentsSayingNothing,
  saysNothing,
} from './comments-saying-nothing';

// A comment "says nothing"
// when, once trimmed, lower-cased, its inner spaces made single and its
// surrounding punctuation removed, it is empty or one of the fixed list.

describe('comments that say nothing', () => {
  it('holds the fixed list, in its order', () => {
    expect([...COMMENT_ANSWERS_SAYING_NOTHING]).toEqual([
      '-',
      '--',
      'nil',
      'na',
      'n.a',
      'n/a',
      'none',
      'nothing',
      'no comment',
      'no comments',
      'not applicable',
      '.',
    ]);
  });

  it.each([...COMMENT_ANSWERS_SAYING_NOTHING])(
    'says nothing: "%s" as listed, in capitals and padded with spaces',
    (entry) => {
      expect(saysNothing(entry)).toBe(true);
      expect(saysNothing(entry.toUpperCase())).toBe(true);
      expect(saysNothing(`  ${entry}\t\n`)).toBe(true);
    },
  );

  it.each([
    ['NIL.', 'a full stop after'],
    ['Nil!', 'an exclamation mark after'],
    ['(none)', 'brackets around'],
    ['"N/A"', 'quotation marks around'],
    ['N.A.', 'a full stop after an inner one'],
    ['No  comments.', 'two spaces inside'],
    ['No\ncomment', 'a line break inside'],
    ['-nil-', 'dashes around'],
    ['...', 'only full stops'],
    ['---', 'only dashes'],
    ['?', 'a question mark alone'],
    ['', 'nothing at all'],
    ['   ', 'only spaces'],
    ['Ｎｉｌ', 'full-width letters'],
  ])('says nothing: %j (%s)', (comment) => {
    expect(saysNothing(comment)).toBe(true);
  });

  it.each([
    'nil needed',
    'none of the above is a problem',
    'No, but delegate more',
    'Nothing to add except thanks',
    'no comment on the budget, but more on hiring',
    'Not applicable to this year, though last year was hard',
    'n a',
    'n / a',
    'nil2',
    'Nope, keep going',
    // "No" and "Nope" can be a real reply to a question such as "Any
    // concerns about X's readiness?", so they are not on the list.
    'No.',
    'NO!',
    'nope',
    'Delegate more',
    'Good',
    '👍',
    'K',
  ])(
    'keeps "%s": it says something, or is not exactly on the list',
    (comment) => {
      expect(saysNothing(comment)).toBe(false);
    },
  );

  it('offers two choices, keeping first, with a guard that accepts only them', () => {
    expect([...COMMENTS_SAYING_NOTHING_CHOICES]).toEqual(['KEEP', 'LEAVE_OUT']);
    expect(isCommentsSayingNothing('KEEP')).toBe(true);
    expect(isCommentsSayingNothing('LEAVE_OUT')).toBe(true);
    expect(isCommentsSayingNothing('keep')).toBe(false);
    expect(isCommentsSayingNothing(null)).toBe(false);
  });

  it('reads a definition without the setting, written before an earlier decision, as KEEP', () => {
    expect(commentsSayingNothingOf({})).toBe('KEEP');
    expect(commentsSayingNothingOf({ commentsSayingNothing: 'KEEP' })).toBe(
      'KEEP',
    );
    expect(
      commentsSayingNothingOf({ commentsSayingNothing: 'LEAVE_OUT' }),
    ).toBe('LEAVE_OUT');
  });
});
