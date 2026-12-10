import type {
  FigureSet,
  RateeReportDetail,
  RatingQuestionResults,
  ReleasedComments,
} from '@orbit360/contract';
import {
  anonymityAccount,
  commentCaption,
  coverageNote,
  figureNotes,
  headLede,
  offScaleSentence,
  othersTogether,
  responded,
  resultsComputed,
  spreadSentence,
} from './report-sentences';
import {
  AISHA_REPORT,
  AISHA_WITH_THREE_COMMENTS,
  BEN_REPORT,
  GITA_REPORT,
  NOTHING_TO_SHOW_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
  TWO_SCALES_REPORT,
} from './testing/report-fixtures';

const EVERY_REPORT = [
  AISHA_REPORT,
  AISHA_WITH_THREE_COMMENTS,
  BEN_REPORT,
  GITA_REPORT,
  NOTHING_TO_SHOW_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
  TWO_SCALES_REPORT,
];

/** Dates are printed with no-break spaces; the specs compare them as plain ones. */
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

const overall = (report: RateeReportDetail): FigureSet => {
  if (!report.combined) {
    throw new Error('the report has no combined figures');
  }
  return report.combined.overall;
};

describe('the head', () => {
  it('gives the job title and the Division, the cycle and the date it closed', () => {
    expect(plain(headLede(AISHA_REPORT))).toBe(
      'Engineering Manager, Human Resources (HRD), Mid-year 360 review 2026, closed 26 Jun 2026',
    );
  });

  it('leaves out what the directory does not hold', () => {
    expect(plain(headLede(NOTHING_TO_SHOW_REPORT))).toBe(
      'Mid-year 360 review 2026, closed 26 Jun 2026',
    );
  });

  it('says when the results were computed, in product time on the 24-hour clock', () => {
    expect(plain(resultsComputed(AISHA_REPORT.resultsComputedAt))).toBe(
      'Results computed 26 Jun 2026, 14:32',
    );
  });
});

describe('the overall average', () => {
  // Whom it covers, the self-rating and who is not included are the summary block's
  // sentences, sent by the server (layout-words.ts and its specs).
  it('a question on another scale is reported on its own, with both ends of its scale', () => {
    const twelfth = TWO_SCALES_REPORT.questions[11] as RatingQuestionResults;

    expect(offScaleSentence(twelfth, '8.3')).toBe(
      'On the 1 to 10 question, “How likely are you to choose to work with this person on a demanding project?”, the manager and peers answered 8.3 on average.',
    );
  });

  it('says which groups are together in the others’ average', () => {
    expect(othersTogether(overall(TWO_SCALES_REPORT))).toBe(
      'The manager and peers together, beside the self-rating.',
    );
    expect(othersTogether(overall(AISHA_REPORT))).toBe(
      'The manager and direct reports together, beside the self-rating.',
    );
    expect(othersTogether(overall(GITA_REPORT))).toBe(
      'The manager, beside the self-rating.',
    );
    expect(othersTogether(overall(SELF_ONLY_REPORT))).toBe('');
  });
});

describe('a figure for a set of questions', () => {
  it('says how many of the questions a group’s figure covers, where it does not cover them all', () => {
    const [category] = BEN_REPORT.combined?.categories ?? [];
    const [, manager, peers] = category.groups;

    expect(coverageNote(peers, category.questionCount)).toBe(
      'One of two questions',
    );
    expect(coverageNote(manager, category.questionCount)).toBe('');
  });

  it('beside a category’s figure: the questions covered and any group left out of it alone', () => {
    const [category] = BEN_REPORT.combined?.categories ?? [];

    expect(figureNotes(category, overall(BEN_REPORT))).toEqual([
      "Peers' answers cover one of the two questions.",
    ]);
    expect(figureNotes(overall(AISHA_REPORT), overall(AISHA_REPORT))).toEqual(
      [],
    );
  });
});

describe('the spread of ratings', () => {
  it('says whose ratings they are, and how many', () => {
    expect(spreadSentence(overall(AISHA_REPORT))).toBe(
      'All 5 ratings from the manager and direct reports.',
    );
    expect(spreadSentence(overall(TWO_SCALES_REPORT))).toBe(
      'All 77 ratings from the manager and peers.',
    );
    expect(spreadSentence(overall(GITA_REPORT))).toBe(
      'The one rating from the manager.',
    );
  });
});

describe('who responded', () => {
  it('Aisha: self, the manager by name, direct reports with their number, and peers with none', () => {
    expect(AISHA_REPORT.groups.map(responded)).toEqual([
      { name: 'Self', detail: '1 response', shown: true },
      { name: 'Manager', detail: '1 response, Farah Ismail', shown: true },
      { name: 'Peers', detail: 'Not shown', shown: false },
      { name: 'Direct reports', detail: '4 responses', shown: true },
    ]);
  });

  it('an identified group without a response says that none was submitted', () => {
    expect(NOTHING_TO_SHOW_REPORT.groups.map(responded).slice(0, 2)).toEqual([
      {
        name: 'Self',
        detail: 'No self-assessment was submitted.',
        shown: false,
      },
      {
        name: 'Manager',
        detail: "No manager's feedback was submitted.",
        shown: false,
      },
    ]);
  });

  it('gives no number for a group that is not shown', () => {
    for (const report of EVERY_REPORT) {
      for (const group of report.groups) {
        if (group.outcome === 'WITHHELD') {
          expect(responded(group).detail).not.toMatch(/\d/);
        }
      }
    }
  });
});

describe('how anonymity works', () => {
  it('the two sentences, with the cycle’s own minimum', () => {
    expect(anonymityAccount(AISHA_REPORT.groups)).toEqual([
      'Feedback from peers and from direct reports is shown only as a group, and only when at least three people in the group respond.',
      "A manager's feedback is always shown with the manager's name.",
    ]);
  });

  it('a cycle that uses only self and manager says nothing of peers or direct reports', () => {
    expect(anonymityAccount(TWO_GROUPS_REPORT.groups)).toEqual([
      "A manager's feedback is always shown with the manager's name.",
    ]);
  });
});

describe('the comments', () => {
  const captionOf = (report: RateeReportDetail, group: number) =>
    commentCaption(
      report.groups[group],
      report.questions[1].cells[group] as ReleasedComments,
      report.ratee,
    );

  it('the reviewee’s own comment is worded by name, never as "yours"', () => {
    expect(captionOf(AISHA_REPORT, 0)).toBe("Aisha Rahman's own comment");
  });

  it('the manager’s is named, and said not to be anonymous', () => {
    expect(captionOf(AISHA_REPORT, 1)).toBe(
      'Farah Ismail, not anonymous',
    );
  });

  it('an anonymous group’s: how many, without names, in no particular order', () => {
    expect(captionOf(AISHA_WITH_THREE_COMMENTS, 3)).toBe(
      '3 comments, without names, in no particular order',
    );
  });
});

describe('every sentence of every fixture', () => {
  const sentencesOf = (report: RateeReportDetail): readonly string[] => [
    headLede(report),
    resultsComputed(report.resultsComputedAt),
    report.layout.nothingToShow ?? '',
    ...(report.layout.blocks.find((block) => block.kind === 'SUMMARY')
      ?.sentences ?? []),
    othersTogether(overall(report)),
    spreadSentence(overall(report)),
    ...anonymityAccount(report.groups),
    ...report.groups.map((group) => responded(group).detail),
    ...(report.combined?.categories ?? []).flatMap((category) =>
      figureNotes(category, overall(report)),
    ),
  ];

  it('never says score, grade, rank or ranking', () => {
    for (const report of EVERY_REPORT) {
      expect(sentencesOf(report).join(' ')).not.toMatch(
        /\b(score|grade|rank|ranking)s?\b/i,
      );
    }
  });

  it('uses no pronoun, and names the reviewee in full or not at all', () => {
    for (const report of EVERY_REPORT) {
      expect(sentencesOf(report).join(' ')).not.toMatch(
        /\b(he|she|him|her|his|hers|himself|herself|you|your|yours)\b/i,
      );
    }
  });

  it('never says withheld, suppressed or threshold', () => {
    for (const report of EVERY_REPORT) {
      expect(sentencesOf(report).join(' ')).not.toMatch(
        /withheld|suppressed|threshold/i,
      );
    }
  });
});
