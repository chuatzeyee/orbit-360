import type { DesignBlock, DesignPage, ReportDesign } from '@orbit360/contract';
import { DESIGN_LIMITS } from '@orbit360/contract';
import { releasedOf } from '../calc/released';
import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import { at, pageOf, queryOf } from '../defaults/make';
import { STARTING_DESIGNS_BY_NAME } from '../defaults/starting-designs';
import { resolveDesign } from '../resolve/resolve-design';
import { cycleWith, reportWith } from '../testing/reports';
import { designFitProblems } from './design-fit';
import {
  designWeight,
  shapeOfReleased,
  shapeOfSurvey,
  weightProblems,
  type DesignShape,
} from './design-weight';

/** A questionnaire of twelve sections of five questions and ten questions for comments. */
const WIDE: DesignShape = {
  sections: Array.from({ length: 12 }, (_, index) => ({
    key: `s${index}`,
    questions: 5,
  })),
  questions: 60,
  commentQuestions: 10,
  groups: 4,
  scaleValues: 5,
};

const table = (id: string, more: Partial<DesignBlock> = {}): DesignBlock =>
  ({
    ...at(id, 1, 12),
    kind: 'TABLE',
    query: queryOf({ source: 'QUESTIONS', of: 'ALL' }, 'MEAN_OF_OTHERS', {
      series: { kind: 'RATER_GROUPS', groups: null },
    }),
    extraColumns: [],
    style: 'ROWS',
    headers: true,
    bandSchemeKey: null,
    perPage: null,
    ...more,
  }) as DesignBlock;

function withPages(pages: readonly DesignPage[]): ReportDesign {
  return {
    ...BLANK_REPORT_DESIGN,
    pages: [...BLANK_REPORT_DESIGN.pages, ...pages],
  };
}

const repeating = (count: number): ReportDesign =>
  withPages([
    pageOf(
      'heavy',
      'Heavy',
      'PAPER',
      Array.from({ length: count }, (_, index) =>
        table(`t${index}`, { repeat: 'SECTION' } as Partial<DesignBlock>),
      ),
    ),
  ]);

describe('what a design draws for a questionnaire', () => {
  it('counts a table as its rows by its columns', () => {
    const before = designWeight(BLANK_REPORT_DESIGN, WIDE);
    const after = designWeight(
      withPages([pageOf('p', 'P', 'PAPER', [table('t')])]),
      WIDE,
    );
    // 60 questions, a column for each of 4 groups.
    expect(after.cells - before.cells).toBe(240);
    expect(after.blocks - before.blocks).toBe(1);
  });

  it('takes a limit and a pick as the most rows there can be', () => {
    const limited = table('t', {
      query: { ...(table('x') as { query: object }).query, limit: 5 },
    } as Partial<DesignBlock>);
    const before = designWeight(BLANK_REPORT_DESIGN, WIDE);
    const after = designWeight(
      withPages([pageOf('p', 'P', 'PAPER', [limited])]),
      WIDE,
    );
    expect(after.cells - before.cells).toBe(20);
  });

  it('multiplies a repeating block by what it repeats over', () => {
    const before = designWeight(BLANK_REPORT_DESIGN, WIDE);
    const after = designWeight(repeating(1), WIDE);
    expect(after.cells - before.cells).toBe(12 * 240);
    expect(after.blocks - before.blocks).toBe(12);
  });

  it('counts a repeating page whose table takes its section once over, not twelve times', () => {
    const page: DesignPage = {
      ...pageOf('each', '{SUBJECT}', 'PAPER', [
        table('t', {
          query: {
            ...(table('x') as { query: object }).query,
            rows: { source: 'QUESTIONS', of: 'SUBJECT' },
          },
        } as Partial<DesignBlock>),
      ]),
      repeat: { over: 'SECTION', whenNone: 'SKIP', alternate: null },
    };
    const before = designWeight(BLANK_REPORT_DESIGN, WIDE);
    const after = designWeight(withPages([page]), WIDE);
    expect(after.cells - before.cells).toBe(240);
    expect(after.blocks - before.blocks).toBe(12);
  });

  it('is never less than what the resolver makes of a real report', () => {
    const report = reportWith('NONE');
    for (const design of [
      ...Object.values(STARTING_DESIGNS_BY_NAME),
      repeating(3),
    ]) {
      const shape = shapeOfReleased(releasedOf(report, design.data));
      const weight = designWeight(design, shape);
      const resolved = resolveDesign(design, report);
      const blocks = resolved.pages.reduce(
        (sum, page) => sum + page.blocks.length,
        0,
      );
      const cells = resolved.pages
        .flatMap((page) => page.blocks)
        .reduce(
          (sum, block) =>
            block.kind === 'TABLE' || block.kind === 'FIGURE'
              ? sum +
                block.rows.reduce((inner, row) => inner + row.cells.length, 0)
              : sum,
          0,
        );
      expect(weight.blocks).toBeGreaterThanOrEqual(blocks);
      expect(weight.cells).toBeGreaterThanOrEqual(cells);
    }
  });

  it('reads the same shape from a questionnaire as from a report of it', () => {
    const survey = cycleWith('NONE', []).definition;
    const fromSurvey = shapeOfSurvey(BLANK_REPORT_DESIGN, survey, null);
    const fromReport = shapeOfReleased(
      releasedOf(reportWith('NONE'), BLANK_REPORT_DESIGN.data),
    );
    expect(fromSurvey.sections).toEqual(fromReport.sections);
    expect(fromSurvey.questions).toBe(fromReport.questions);
    expect(fromSurvey.commentQuestions).toBe(fromReport.commentQuestions);
    expect(fromSurvey.groups).toBeGreaterThanOrEqual(fromReport.groups);
    expect(fromSurvey.scaleValues).toBeGreaterThanOrEqual(
      fromReport.scaleValues,
    );
  });
});

describe('the bound on what a design may draw', () => {
  it.each(Object.entries(STARTING_DESIGNS_BY_NAME))(
    'lets the %s design through for a wide questionnaire',
    (_name, design) => {
      expect(weightProblems(design, WIDE)).toEqual([]);
    },
  );

  it('refuses a design whose repeating tables come to more figures than a report may hold', () => {
    // Five tables of every question, each drawn again for all twelve sections.
    expect(designWeight(repeating(5), WIDE).cells).toBeGreaterThan(
      DESIGN_LIMITS.resolvedCells,
    );
    const found = weightProblems(repeating(5), WIDE);
    expect(found.map(({ path }) => path)).toEqual(['pages']);
    expect(found[0].message).toContain('12,000');
  });

  it('is one of the reasons a design does not fit a questionnaire', () => {
    const survey = cycleWith('NONE', []).definition;
    const target = { survey, checkedAgainst: null, groupsInUse: null };
    // 24 tables of every question with four columns more, repeated for each section.
    const heavy = withPages(
      Array.from({ length: 12 }, (_, p) =>
        pageOf(
          `p${p}`,
          'Heavy',
          'PAPER',
          Array.from({ length: 24 }, (_, index) =>
            table(`t${p}x${index}`, {
              repeat: 'SECTION',
              extraColumns: ['GAP', 'GROUP_SPREAD', 'SELF', 'RESPONSE_COUNT'],
            } as Partial<DesignBlock>),
          ),
        ),
      ),
    );
    expect(designFitProblems(repeating(1), target)).toEqual([]);
    expect(designFitProblems(heavy, target).map(({ path }) => path)).toEqual([
      'pages',
    ]);
  });

  it('is kept by the resolver itself: a design past the bound resolves to one page that says so', () => {
    const report = reportWith('NONE');
    const heavy = withPages(
      Array.from({ length: 12 }, (_, p) =>
        pageOf(
          `p${p}`,
          'Heavy',
          'PAPER',
          Array.from({ length: 24 }, (_, index) =>
            table(`t${p}x${index}`, {
              repeat: 'SECTION',
              extraColumns: ['GAP', 'GROUP_SPREAD', 'SELF', 'RESPONSE_COUNT'],
            } as Partial<DesignBlock>),
          ),
        ),
      ),
    );
    const resolved = resolveDesign(heavy, report);
    expect(resolved.pages).toHaveLength(1);
    expect(resolved.pages[0].blocks.map(({ kind }) => kind)).toEqual([
      'STATEMENT',
    ]);
    expect(JSON.stringify(resolved).length).toBeLessThan(4000);
  });
});
