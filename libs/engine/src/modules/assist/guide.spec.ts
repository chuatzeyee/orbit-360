import type { RateeReportDetail } from '@orbit360/contract';
import {
  HIDDEN_ONE,
  HIDDEN_OTHER,
  SENTINEL,
  reportWith,
} from '../report-design/testing/reports';
import {
  GUIDE_LIMITS,
  PLAN_LIMITS,
  REFLECTION,
  guidedReading,
  planText,
} from './guide';

/** Every comment the report holds, word for word. */
function commentsOf(report: RateeReportDetail): string[] {
  return report.questions.flatMap((question) =>
    question.type === 'TEXT'
      ? question.cells.flatMap((cell) =>
          cell.outcome === 'RELEASED' ? [...cell.comments] : [],
        )
      : [],
  );
}

describe('the guided reading and a group that is not shown', () => {
  describe.each(['PEER', 'DIRECT_REPORT'] as const)(
    'with %s under its minimum',
    (group) => {
      const one = reportWith(group, HIDDEN_ONE);
      const other = reportWith(group, HIDDEN_OTHER);

      it('is the same whatever the hidden group answered', () => {
        expect(guidedReading(one)).toEqual(guidedReading(other));
      });

      it('says the group is not shown and nothing else of it', () => {
        const reading = guidedReading(one);
        expect(reading.withheld).toEqual([group]);
        expect(reading.gaps.map((gap) => gap.group)).not.toContain(group);
        expect(reading.spread.map((spread) => spread.group)).not.toContain(
          group,
        );
        for (const { groups } of reading.comments) {
          expect(groups).not.toContain(group);
        }
        expect(JSON.stringify(reading)).not.toContain(SENTINEL);
      });
    },
  );

  it('differs once the group is shown, so it does read the answers', () => {
    expect(guidedReading(reportWith('NONE'))).not.toEqual(
      guidedReading(reportWith('PEER')),
    );
  });
});

describe('the guided reading', () => {
  const report = reportWith('NONE');
  const reading = guidedReading(report);

  it('holds no comment of the report', () => {
    const text = JSON.stringify(reading);
    const comments = commentsOf(report);
    expect(comments.length).toBeGreaterThan(4);
    for (const comment of comments) {
      expect(text).not.toContain(comment);
    }
  });

  it('names no person', () => {
    const text = JSON.stringify(reading);
    expect(text).not.toContain(report.ratee.displayName);
    for (const group of report.groups) {
      if ('rater' in group) {
        expect(text).not.toContain(group.rater.displayName);
      }
    }
  });

  it('keeps each list within its limit and no question in both ends', () => {
    expect(reading.strengths.length).toBeLessThanOrEqual(
      GUIDE_LIMITS.highlights,
    );
    expect(reading.gaps.length).toBeLessThanOrEqual(GUIDE_LIMITS.gaps);
    expect(reading.spread.length).toBeLessThanOrEqual(GUIDE_LIMITS.spread);
  });

  it('shows a gap only where self and the group differ by a step or more, largest first', () => {
    expect(reading.hasSelf).toBe(true);
    expect(reading.gaps.length).toBeGreaterThan(0);
    const sizes = reading.gaps.map((gap) =>
      Math.abs(Number(gap.self) - Number(gap.other)),
    );
    for (const size of sizes) {
      expect(size).toBeGreaterThanOrEqual(1);
    }
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
    for (const gap of reading.gaps) {
      expect(gap.direction).toBe(
        Number(gap.self) > Number(gap.other) ? 'HIGHER' : 'LOWER',
      );
    }
  });

  it('shows spread one group at a time, at least half the scale wide', () => {
    for (const spread of reading.spread) {
      const question = report.questions.find(
        ({ id }) => id === spread.questionId,
      );
      expect(question?.type).toBe('RATING');
      if (question?.type === 'RATING') {
        const { min, max } = question.scale;
        expect(spread.highest - spread.lowest).toBeGreaterThanOrEqual(
          (max - min) / 2,
        );
      }
      expect(['PEER', 'DIRECT_REPORT']).toContain(spread.group);
    }
  });

  it('lists the text questions that have released comments', () => {
    expect(reading.comments).toHaveLength(2);
    expect(reading.comments[0].groups).toEqual(
      expect.arrayContaining(['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT']),
    );
  });

  it('carries the fixed questions', () => {
    expect(reading.questions).toBe(REFLECTION);
  });

  it('names questions as its highest and lowest, never the sections the report already shows as highlights', () => {
    const ids = new Set(report.questions.map(({ id }) => id as string));
    for (const item of [...reading.strengths, ...reading.lowest]) {
      expect(ids.has(item.key)).toBe(true);
    }
  });

  it('asks about situations where ratings are spread, never about who gave them', () => {
    for (const ask of REFLECTION.spread) {
      expect(ask).not.toMatch(/\bwho(m)?\b/i);
    }
    expect(REFLECTION.spread[0]).toBe('In which situations does this go well?');
  });

  it('has no gap without a self rating', () => {
    const noSelf: RateeReportDetail = {
      ...report,
      questions: report.questions.map((question) =>
        question.type === 'RATING'
          ? {
              ...question,
              cells: question.cells.filter(
                ({ raterGroupType }) => raterGroupType !== 'SELF',
              ),
            }
          : question,
      ),
    };
    const without = guidedReading(noSelf);
    expect(without.hasSelf).toBe(false);
    expect(without.gaps).toEqual([]);
  });

  it('falls back to the questions rated highest and lowest where the report has no highlights', () => {
    const bare: RateeReportDetail = {
      ...report,
      layout: {
        ...report.layout,
        blocks: report.layout.blocks.filter(
          ({ kind }) => kind !== 'HIGHLIGHTS',
        ),
      },
    };
    const fallen = guidedReading(bare);
    // Three questions on the main scale: one at each end, none in both.
    expect(fallen.strengths).toHaveLength(1);
    expect(fallen.lowest).toHaveLength(1);
    expect(fallen.strengths[0].key).not.toEqual(fallen.lowest[0].key);
    const question = bare.questions.find(
      ({ id }) => id === fallen.strengths[0].key,
    );
    expect(
      question?.type === 'RATING' ? question.others?.basis.shown : null,
    ).toEqual(fallen.strengths[0].figure);
  });

  it('names no lowest where every question is rated the same', () => {
    const level: RateeReportDetail = {
      ...report,
      layout: {
        ...report.layout,
        blocks: report.layout.blocks.filter(
          ({ kind }) => kind !== 'HIGHLIGHTS',
        ),
      },
      questions: report.questions.map((question) =>
        question.type === 'RATING' && question.others
          ? { ...question, others: { ...question.others, average: 4 } }
          : question,
      ),
    };
    const fallen = guidedReading(level);
    expect(fallen.strengths).toHaveLength(1);
    expect(fallen.lowest).toEqual([]);
  });

  it('puts a question rated like another at one end only', () => {
    const rated = report.questions.filter(
      (question) => question.type === 'RATING' && question.others,
    );
    const tied: RateeReportDetail = {
      ...report,
      layout: {
        ...report.layout,
        blocks: report.layout.blocks.filter(
          ({ kind }) => kind !== 'HIGHLIGHTS',
        ),
      },
      // The first is rated lowest, and every other alike above it.
      questions: report.questions.map((question) =>
        question.type === 'RATING' && question.others
          ? {
              ...question,
              others: {
                ...question.others,
                average: question.id === rated[0].id ? 2 : 4,
              },
            }
          : question,
      ),
    };
    const fallen = guidedReading(tied);
    expect(fallen.lowest.map(({ key }) => key)).toEqual([rated[0].id]);
    expect(fallen.strengths.map(({ key }) => key)).not.toContain(rated[0].id);
  });
});

describe('the plan as text', () => {
  it('holds the cycle, the date and what was typed, and nothing else', () => {
    const text = planText('Spring review', '11 Dec 2026', {
      goals: [' Ask for the agenda earlier ', ''],
      questions: ['Which project next?'],
    });
    expect(text).toBe(
      [
        'My plan, Spring review',
        '11 Dec 2026',
        '',
        'Goals',
        '1. Ask for the agenda earlier',
        '',
        'Questions for my manager',
        '1. Which project next?',
      ].join('\n'),
    );
  });

  it('keeps to the limits', () => {
    const text = planText('A', 'B', {
      goals: Array.from({ length: 9 }, () => 'x'.repeat(999)),
      questions: Array.from({ length: 9 }, () => 'y'),
    });
    expect(text.match(/x+/g)).toHaveLength(PLAN_LIMITS.goals);
    expect(text.match(/x+/g)?.[0]).toHaveLength(PLAN_LIMITS.characters);
    expect(text.match(/\d\. y/g)).toHaveLength(PLAN_LIMITS.questions);
  });
});
