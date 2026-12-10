import type { DesignBlock, ReportDesign } from '@orbit360/contract';
import { questionId } from '../../reporting/report/examples/example-cycles';
import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import { at, queryOf } from '../defaults/make';
import { STARTING_DESIGNS_BY_NAME } from '../defaults/starting-designs';
import { showsEveryComment } from '../resolve/comments-shown';
import { cycleWith } from '../testing/reports';
import {
  designCompleteness,
  designPublicationProblems,
} from './design-completeness';
import { designFitProblems, namesAQuestionnaire } from './design-fit';

const SURVEY = cycleWith('NONE', []).definition;

function withFirst(blocks: readonly DesignBlock[]): ReportDesign {
  const [first, ...rest] = BLANK_REPORT_DESIGN.pages;
  return { ...BLANK_REPORT_DESIGN, pages: [{ ...first, blocks }, ...rest] };
}

const table = (
  rows: Parameters<typeof queryOf>[0],
  bandSchemeKey: string | null = null,
): DesignBlock => ({
  ...at('table', 1, 12),
  kind: 'TABLE',
  query: queryOf(rows, 'MEAN_OF_OTHERS'),
  extraColumns: [],
  style: 'ROWS',
  headers: true,
  bandSchemeKey,
  perPage: null,
});

const comments = (questions: 'ALL' | readonly string[]): DesignBlock => ({
  ...at('said', 1, 12),
  kind: 'COMMENTS',
  questions: questions as never,
  groups: null,
  perPage: null,
});

const paths = (design: ReportDesign, scope: 'GENERAL' | 'SURVEY' = 'GENERAL') =>
  designCompleteness(design, scope).map(({ path }) => path);

describe('what a design needs before it is published', () => {
  it.each(Object.entries(STARTING_DESIGNS_BY_NAME))(
    'is all there in the %s design, for any questionnaire',
    (_name, design) => {
      expect(designCompleteness(design, 'GENERAL')).toEqual([]);
      expect(designPublicationProblems(design, 'GENERAL', null)).toEqual([]);
      expect(namesAQuestionnaire(design)).toBe(false);
    },
  );

  it('must hold the account of how anonymity works', () => {
    const [first] = BLANK_REPORT_DESIGN.pages;
    const without = { ...BLANK_REPORT_DESIGN, pages: [first] };
    expect(paths(without)).toEqual(['pages']);
    const notice: ReportDesign = {
      ...without,
      pages: [
        {
          ...first,
          blocks: [
            { ...at('notice', 1, 12), kind: 'ANONYMITY', variant: 'NOTICE' },
          ],
        },
      ],
    };
    expect(paths(notice)).toEqual(['pages']);
  });

  it('must name only band schemes it has', () => {
    expect(paths(withFirst([table({ source: 'OVERALL' }, 'missing')]))).toEqual(
      ['pages.0.blocks.0.bandSchemeKey'],
    );
  });

  it('may name a section or a question only where it is for one questionnaire', () => {
    const named = withFirst([
      table({ source: 'SECTIONS', keys: ['Communication'] }),
    ]);
    expect(namesAQuestionnaire(named)).toBe(true);
    expect(paths(named)).toEqual(['pages.0.blocks.0.query.rows.keys.0']);
    expect(paths(named, 'SURVEY')).toEqual([]);
  });

  it('is held to version 1’s rules for its data settings, under data', () => {
    const design: ReportDesign = {
      ...BLANK_REPORT_DESIGN,
      data: {
        ...BLANK_REPORT_DESIGN.data,
        shortLabels: [{ questionId: questionId(1), label: 'Clear' }],
      },
    };
    const found = designPublicationProblems(design, 'GENERAL', null);
    expect(found.length).toBeGreaterThan(0);
    found.forEach(({ path }) => expect(path).toMatch(/^data/));
  });
});

describe('whether a design fits a questionnaire', () => {
  const target = { survey: SURVEY, checkedAgainst: null, groupsInUse: null };

  it.each(Object.entries(STARTING_DESIGNS_BY_NAME))(
    'does, for the %s design',
    (_name, design) => {
      expect(designFitProblems(design, target)).toEqual([]);
    },
  );

  it('does not where it names a section the questionnaire has not', () => {
    expect(
      designFitProblems(
        withFirst([table({ source: 'SECTIONS', keys: ['Planning', 'Gone'] })]),
        target,
      ),
    ).toEqual([
      {
        path: 'pages.0.blocks.0.query.rows.keys.1',
        message: 'The questionnaire has no section "Gone".',
      },
    ]);
  });

  it('does not where it asks for comments on a question that has none to give', () => {
    const found = designFitProblems(
      withFirst([comments([questionId(6), questionId(1), questionId(99)])]),
      target,
    );
    expect(found.map(({ path }) => path)).toEqual([
      'pages.0.blocks.0.questions.1',
      'pages.0.blocks.0.questions.2',
    ]);
    expect(found[0].message).toBe(
      '"Communicates clearly" is not a question for comments.',
    );
  });
});

describe('whether a design shows every comment', () => {
  it('does where a comments block takes every question and every group', () => {
    expect(showsEveryComment(STARTING_DESIGNS_BY_NAME.REEL)).toBe(true);
    expect(showsEveryComment(STARTING_DESIGNS_BY_NAME.STANDARD)).toBe(true);
  });

  it('does not where it has no comments block, or one that leaves some out', () => {
    expect(showsEveryComment(BLANK_REPORT_DESIGN)).toBe(false);
    expect(showsEveryComment(withFirst([comments([questionId(6)])]))).toBe(
      false,
    );
    expect(
      showsEveryComment(
        withFirst([{ ...comments('ALL'), groups: ['MANAGER'] } as DesignBlock]),
      ),
    ).toBe(false);
  });
});
