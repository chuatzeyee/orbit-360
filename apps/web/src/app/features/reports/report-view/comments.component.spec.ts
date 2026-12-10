import type { RateeReportDetail } from '@orbit360/contract';
import { CommentsComponent } from './comments.component';
import { reportOf } from './testing/report-builder';
import {
  AISHA_REPORT,
  AISHA_WITH_THREE_COMMENTS,
  GITA_REPORT,
  NOTHING_TO_SHOW_REPORT,
  TWO_SCALES_REPORT,
} from './testing/report-fixtures';
import { render, words, wordsOf } from './testing/render';

const comments = (report: RateeReportDetail) =>
  render(CommentsComponent, { report });

/** Each group under a question, as "name | caption | what stands in its place". */
const groups = (part: HTMLElement) =>
  Array.from(part.querySelectorAll('.cgroup'), (row) =>
    [
      words(row.querySelector('h4')),
      words(row.querySelector('.glab .small')),
      words(row.querySelector('.c')),
    ].join(' | '),
  );

const AS_WRITTEN =
  'Clear in 中文 and தமிழ், and in café talk.\nSee https://example.test/a?b=1 <b>bold</b> <script>alert(1)</script>';

describe('CommentsComponent', () => {
  it('sets the comments out by question and, under each, by rater group in the fixed order', () => {
    const part = comments(AISHA_WITH_THREE_COMMENTS);

    expect(wordsOf(part, 'h2')).toEqual(['Comments']);
    expect(wordsOf(part, 'h3')).toEqual([
      'What should this person do more of?',
    ]);
    expect(groups(part)).toEqual([
      "Self-assessment | Aisha Rahman's own comment | Make more time to coach the newer engineers.",
      'Manager | Farah Ismail, not anonymous | Share the reasoning behind a decision as well as the decision.',
      'Peers |  | Not shown Fewer than three peers responded, so nothing from this group is shown. This is not an error, and nothing is missing from the report.',
      'Direct reports | 3 comments, without names, in no particular order | Tell us sooner when priorities change. More time in the design reviews. Keep the weekly notes going. They save everyone a meeting.',
    ]);
  });

  it('never pools: two direct-report comments are not shown although four anonymous comments exist', () => {
    const part = comments(AISHA_REPORT);

    expect(part.querySelectorAll('.comment')).toHaveLength(2);
    expect(groups(part)[3]).toBe(
      'Direct reports |  | Not shown Fewer than three direct reports answered this question.',
    );
  });

  it('says only in the first notice that this is not an error', () => {
    const notices = wordsOf(comments(TWO_SCALES_REPORT), 'app-not-shown');

    expect(notices).toEqual([
      'Not shown Fewer than three direct reports responded, so nothing from this group is shown. This is not an error, and nothing is missing from the report.',
      'Not shown Fewer than three direct reports responded, so nothing from this group is shown.',
    ]);
  });

  it('shows a comment exactly as written, with its line break, and creates no element from it', () => {
    const report = reportOf({
      ratee: AISHA_REPORT.ratee,
      recordedManager: null,
      groups: [AISHA_REPORT.groups[1]],
      questions: [
        {
          type: 'TEXT',
          title: 'More of',
          text: 'What should this person do more of?',
          category: 'Communication',
          comments: { MANAGER: [AS_WRITTEN] },
        },
      ],
    });

    const part = comments(report);
    const comment = part.querySelector('.comment') as HTMLElement;

    expect(comment.textContent).toBe(AS_WRITTEN);
    expect(comment.children).toHaveLength(0);
    expect(part.querySelector('a, b, script')).toBeNull();
  });

  it('says of an identified group without a response that none was submitted', () => {
    expect(groups(comments(NOTHING_TO_SHOW_REPORT)).slice(0, 2)).toEqual([
      'Self-assessment |  | No self-assessment was submitted.',
      "Manager |  | No manager's feedback was submitted.",
    ]);
  });

  it('says "No answer" for an identified rater who left the question blank, and never "not shown"', () => {
    expect(groups(comments(GITA_REPORT)).slice(0, 2)).toEqual([
      'Self-assessment |  | No answer',
      'Manager |  | No answer',
    ]);
  });

  it('shows only the groups the block chooses and says the template leaves the others out, never that they are withheld', () => {
    const part = render(CommentsComponent, {
      report: AISHA_WITH_THREE_COMMENTS,
      block: {
        kind: 'COMMENTS',
        title: 'Remarks in their own words',
        beside: false,
        questionIds: AISHA_WITH_THREE_COMMENTS.questions
          .filter((question) => question.type === 'TEXT')
          .map(({ id }) => id),
        groups: ['MANAGER', 'PEER', 'DIRECT_REPORT'],
        leftOut: 'This report’s template leaves out comments from Self.',
      },
    });

    expect(wordsOf(part, 'h2')).toEqual(['Remarks in their own words']);
    expect(groups(part).map((line) => line.split(' | ')[0])).toEqual([
      'Manager',
      'Peers',
      'Direct reports',
    ]);
    expect(wordsOf(part, '.left-out')).toEqual([
      'This report’s template leaves out comments from Self.',
    ]);
  });
});
