import {
  REPORT_EXAMPLES,
  type DesignBlock,
  type DesignBlockView,
  type RateeReportDetail,
  type ReportDesign,
  type ResolvedDesign,
} from '@orbit360/contract';
import { boundTemplateFrom } from '../../reporting/report/bound-template';
import { cycleWith, reportWith, type HiddenGroup } from '../testing/reports';
import {
  exampleReport,
  reportOfCycle,
} from '../../reporting/report/examples/example-report';
import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import { at, pageOf, queryOf } from '../defaults/make';
import { REEL_REPORT_DESIGN } from '../defaults/reel-design';
import { checkDesign } from '../check/check-design';
import { resolveDesign } from './resolve-design';

const IDENTITY = {
  templateId: 'template' as never,
  templateVersionId: 'version' as never,
  name: 'Reel',
  versionNumber: 1,
  isStandard: false,
};
const bound = (design: ReportDesign) => boundTemplateFrom(design, IDENTITY);
const REEL = bound(REEL_REPORT_DESIGN);

const pagesOf = (resolved: ResolvedDesign) =>
  resolved.pages.map(
    ({ key, name, chapter }) =>
      `${key} | ${name} | ${resolved.chapters[chapter].name}`,
  );

const blockOf = <Kind extends DesignBlockView['kind']>(
  resolved: ResolvedDesign,
  key: string,
  kind: Kind,
): Extract<DesignBlockView, { kind: Kind }> => {
  const found = resolved.pages
    .find((page) => page.key === key)
    ?.blocks.find((block) => block.kind === kind);
  if (found === undefined) throw new Error(`No ${kind} on ${key}.`);
  return found as Extract<DesignBlockView, { kind: Kind }>;
};

/** A design of the pages given, then the blank design's account of anonymity. */
const designOf = (...pages: ReportDesign['pages'][number][]): ReportDesign => ({
  ...BLANK_REPORT_DESIGN,
  pages: [...pages, BLANK_REPORT_DESIGN.pages[1]],
});

const resolved = (design: ReportDesign, hidden: HiddenGroup = 'NONE') =>
  reportWith(hidden, undefined, bound(design)).design;

/** A report in which the only answers are from a group under its minimum: nothing may be shown. */
function reportOfNothing(design: ReportDesign): RateeReportDetail {
  const cycle = cycleWith('PEER', [
    { ratings: [1, 1, 1], wide: 1, choice: 1, comment: 'Hidden' },
  ]);
  return reportOfCycle(
    {
      ...cycle,
      assignments: cycle.assignments.filter(({ group }) => group === 'PEER'),
    },
    'aisha',
    bound(design),
  );
}

describe('the reel resolved against a report', () => {
  // The keys, names and chapters the reel has always had for the three
  // examples, written out: the engine cannot ask the web for them.
  const EXPECTED: Readonly<Record<string, readonly string[]>> = {
    CYCLE_A: [
      'cover | Cover | Start',
      'how-to-read | How to read this | Start',
      'overall | The overall picture | The picture',
      'section-1 | Communication | By section',
      'standouts | Strengths and areas to grow | Standouts',
      'comments-1 | What should this person do more of? | In their words',
      'closing | Closing | ',
    ],
    CYCLE_B: [
      'cover | Cover | Start',
      'how-to-read | How to read this | Start',
      'overall | The overall picture | The picture',
      'section-1 | Developing people | By section',
      'standouts | Strengths and areas to grow | Standouts',
      'closing | Closing | ',
    ],
    TWO_SCALES: [
      'cover | Cover | Start',
      'how-to-read | How to read this | Start',
      'overall | The overall picture | The picture',
      'section-1 | Communication | By section',
      'section-2 | Planning | By section',
      'section-3 | Overall | By section',
      'standouts | Strengths and areas to grow | Standouts',
      'comments-none | Comments | In their words',
      'closing | Closing | ',
    ],
  };

  it.each(REPORT_EXAMPLES.filter((example) => example in EXPECTED))(
    'gives the pages, names and chapters the reel has for %s',
    (example) => {
      expect(pagesOf(exampleReport(example, REEL).design)).toEqual(
        EXPECTED[example],
      );
    },
  );

  it('turns the surfaces and the transitions of its repeating pages, page by page', () => {
    const { pages, chapters } = resolved(REEL_REPORT_DESIGN, 'PEER');
    expect(
      pages.map(
        ({ key, field, transition, align, auto }) =>
          `${key} ${field.role} ${transition} ${align}${auto ? '' : ' stops'}`,
      ),
    ).toEqual([
      'cover PAPER RISE STORY',
      'how-to-read ACCENT WIPE STORY',
      'overall DEEP RISE STORY',
      'section-1 RAISED WIPE TOP',
      'section-2 PAPER RISE TOP',
      'section-3 RAISED WIPE TOP',
      'standouts TINT SPLIT TOP',
      'comments-1 PAPER RISE TOP',
      'comments-2 RAISED WIPE TOP',
      'closing DEEP SPLIT STORY stops',
    ]);
    expect(chapters).toEqual([
      { name: 'Start', start: 0, end: 2 },
      { name: 'The picture', start: 2, end: 3 },
      { name: 'By section', start: 3, end: 6 },
      { name: 'Standouts', start: 6, end: 7 },
      { name: 'In their words', start: 7, end: 9 },
      { name: '', start: 9, end: 10 },
    ]);
  });

  it('keeps the same keys when a group is not shown', () => {
    const keys = (hidden: HiddenGroup) =>
      resolved(REEL_REPORT_DESIGN, hidden).pages.map(({ key }) => key);
    expect(keys('PEER')).toEqual(keys('NONE'));
    expect(keys('DIRECT_REPORT')).toEqual(keys('NONE'));
  });

  it('is the cover, how to read and the closing where nothing can be shown, with one statement', () => {
    const { design } = reportOfNothing(REEL_REPORT_DESIGN);
    expect(design.pages.map(({ key }) => key)).toEqual([
      'cover',
      'how-to-read',
      'closing',
    ]);
    const statements = design.pages.flatMap(({ blocks }) =>
      blocks.filter(({ kind }) => kind === 'STATEMENT'),
    );
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatchObject({
      text: 'There is nothing to show for Example reviewee in this cycle.',
    });
    expect(JSON.stringify(design)).not.toMatch(/"outcome":"RELEASED"/);
  });

  it('carries the name of a section from the overall picture to its own page', () => {
    const design = resolved(REEL_REPORT_DESIGN);
    const rows = blockOf(design, 'overall', 'TABLE').rows;
    expect(
      rows.map(({ name, carry, page }) => `${name} ${carry} ${page}`),
    ).toEqual([
      'Communication section:Communication section-1',
      'Planning section:Planning section-2',
    ]);
    // The section on a scale of its own has its page, and no row here.
    expect(blockOf(design, 'section-3', 'HEADING')).toBeDefined();
    expect(blockOf(design, 'section-2', 'HEADING').carry).toBe(
      'section:Planning',
    );
  });

  it('names a section page by its section and a comments page by its question', () => {
    const design = resolved(REEL_REPORT_DESIGN);
    expect(blockOf(design, 'section-2', 'HEADING').text).toBe('Planning');
    expect(blockOf(design, 'section-2', 'BIG_NUMBER').cell).toMatchObject({
      text: '3.6',
    });
    expect(
      blockOf(design, 'section-2', 'TABLE').rows.map(({ name }) => name),
    ).toEqual(['Plans ahead', 'Works best']);
    expect(blockOf(design, 'comments-2', 'HEADING').text).toBe(
      'What should this person stop doing?',
    );
    const said = blockOf(design, 'comments-2', 'COMMENTS');
    expect(said.questions).toHaveLength(1);
    expect(JSON.stringify(said)).toContain('Said manager stop');
    expect(JSON.stringify(said)).not.toContain('Said manager more');
  });

  it('draws the ring of its pages and its chapters on the closing page', () => {
    const design = resolved(REEL_REPORT_DESIGN);
    const ring = blockOf(design, 'closing', 'MARK');
    expect(ring.ticks).toHaveLength(design.pages.length);
    expect(ring.ticks[3]).toEqual({ index: 3, chapter: 2 });
    expect(ring.label).toBe('The 10 pages of this report, in 6 chapters');
    // The lines in its middle are merged with the report; one that comes to nothing is left out.
    expect(ring.lines).toHaveLength(3);
    expect(ring.lines[0]).toBe('The report of');
    expect(ring.lines.join(' ')).not.toMatch(/[{}]/);
  });

  it('is the same result for the same design and report', () => {
    const report = reportWith('PEER', undefined, REEL);
    expect(resolveDesign(REEL_REPORT_DESIGN, report)).toEqual(report.design);
    expect(JSON.stringify(resolveDesign(REEL_REPORT_DESIGN, report))).toBe(
      JSON.stringify(report.design),
    );
  });
});

describe('a design resolved', () => {
  const heading = (id: string, text: string, more: Partial<DesignBlock> = {}) =>
    ({
      ...at(id, 1, 12),
      kind: 'HEADING',
      text,
      level: 'TITLE',
      size: 'L',
      ...more,
    }) as DesignBlock;

  const everyComment: DesignBlock = {
    ...at('said-all', 1, 12),
    kind: 'COMMENTS',
    questions: 'ALL',
    groups: null,
    perPage: null,
  };

  it('leaves out a page whose condition the report does not meet', () => {
    const design = designOf(
      pageOf('rated', 'Rated', 'PAPER', [], { showWhen: 'HAS_RATINGS' }),
      pageOf('said', 'Said', 'PAPER', [everyComment], {
        showWhen: 'HAS_COMMENTS',
      }),
    );
    expect(resolved(design).pages.map(({ key }) => key)).toEqual([
      'rated',
      'said',
      'anonymity',
    ]);
    expect(reportOfNothing(design).design.pages.map(({ key }) => key)).toEqual([
      'anonymity',
    ]);
  });

  it('is sent no comment where the design has no block that shows comments', () => {
    const design = designOf(
      pageOf('said', 'Said', 'PAPER', [], { showWhen: 'HAS_COMMENTS' }),
    );
    const report = reportWith('NONE', undefined, bound(design));
    expect(report.design.pages.map(({ key }) => key)).toEqual(['anonymity']);
    expect(JSON.stringify(report)).not.toContain('Said manager');
  });

  it('repeats a page over the rater groups, a hidden one with its marker', () => {
    const design = designOf(
      pageOf(
        'group',
        '{SUBJECT}',
        'PAPER',
        [
          heading('group-title', '{SUBJECT}: {GROUP_RESPONSES}'),
          {
            ...at('group-figure', 1, 12),
            kind: 'BIG_NUMBER',
            query: queryOf({ source: 'SUBJECT' }, 'MEAN'),
            label: 'Average',
            countUp: false,
            basisSentences: false,
          },
        ],
        { repeat: { over: 'RATER_GROUP', whenNone: 'SKIP', alternate: null } },
      ),
    );
    const { pages } = resolved(design, 'PEER');
    expect(pages.map(({ key, name }) => `${key} ${name}`)).toEqual([
      'group-1 Self',
      'group-2 Manager',
      'group-3 Peers',
      'group-4 Direct reports',
      'anonymity How anonymity works',
    ]);
    expect(pages[2].blocks).toMatchObject([
      { kind: 'HEADING', text: 'Peers: Not shown' },
      { kind: 'BIG_NUMBER', cell: { outcome: 'WITHHELD', minimum: 3 } },
    ]);
    expect(pages[3].blocks).toMatchObject([
      { kind: 'HEADING', text: 'Direct reports: 4' },
      { kind: 'BIG_NUMBER', cell: { outcome: 'RELEASED', text: '3.3' } },
    ]);
  });

  it('repeats a block inside a page that does not repeat', () => {
    const design = designOf(
      pageOf('all', 'All', 'PAPER', [
        heading('first', 'Sections'),
        heading('each', '{SUBJECT}', { repeat: 'SECTION' }),
      ]),
    );
    expect(
      resolved(design).pages[0].blocks.map((block) =>
        block.kind === 'HEADING' ? `${block.id} ${block.text}` : '',
      ),
    ).toEqual([
      'first Sections',
      'each-1 Communication',
      'each-2 Planning',
      'each-3 Overall',
    ]);
  });

  it('runs a long table over continuation pages, the rest of the page drawn again', () => {
    const design = designOf(
      pageOf('questions', 'Questions', 'PAPER', [
        heading('questions-title', 'Questions'),
        {
          ...at('questions-table', 1, 12),
          kind: 'TABLE',
          query: queryOf({ source: 'QUESTIONS', of: 'ALL' }, 'SELF'),
          extraColumns: [],
          style: 'ROWS',
          headers: true,
          bandSchemeKey: null,
          perPage: 2,
        },
        {
          ...at('questions-number', 1, 12),
          kind: 'PAGE_NUMBER',
          format: 'N_OF_M',
        },
      ]),
    );
    const { pages } = resolved(design);
    expect(pages.map(({ key, pageId }) => `${key} ${pageId}`)).toEqual([
      'questions questions',
      'questions-2 questions',
      'questions-3 questions',
      'anonymity anonymity',
    ]);
    expect(
      pages
        .slice(0, 3)
        .map(({ blocks }) =>
          blocks.map((block) =>
            block.kind === 'TABLE'
              ? block.rows.map(({ name }) => name).join(', ')
              : block.kind === 'PAGE_NUMBER'
                ? block.text
                : block.kind,
          ),
        ),
    ).toEqual([
      ['HEADING', 'Communicates clearly, Listens well', '1 of 4'],
      ['HEADING', 'Plans ahead, Overall effectiveness', '2 of 4'],
      ['HEADING', 'Works best', '3 of 4'],
    ]);
  });

  it('gives every block the row the grid flows it to', () => {
    const design = designOf(
      pageOf('grid', 'Grid', 'PAPER', [
        heading('a', 'A', { col: 1, span: 6 }),
        heading('b', 'B', { col: 7, span: 6 }),
        heading('c', 'C', { col: 1, span: 12 }),
        heading('d', 'D', { col: 4, span: 3 }),
        heading('e', 'E', { col: 1, span: 3 }),
      ]),
    );
    expect(
      resolved(design).pages[0].blocks.map(({ id, row }) => `${id}${row}`),
    ).toEqual(['a0', 'b0', 'c1', 'd2', 'e3']);
  });

  it('says where a block stands in its row or at the foot of its page, and says nothing where the design does not', () => {
    const design = designOf(
      pageOf('grid', 'Grid', 'PAPER', [
        heading('a', 'A', { col: 1, span: 6 }),
        heading('b', 'B', { col: 7, span: 6, stand: 'MIDDLE' }),
        heading('c', 'C', { stand: 'FOOT' }),
      ]),
    );
    expect(checkDesign(JSON.parse(JSON.stringify(design)))).toMatchObject({
      ok: true,
    });
    const [a, b, c] = resolved(design).pages[0].blocks;
    expect('stand' in a).toBe(false);
    expect(b.stand).toBe('MIDDLE');
    expect(c.stand).toBe('FOOT');
    const wrong = designOf(
      pageOf('grid', 'Grid', 'PAPER', [
        heading('a', 'A', { stand: 'ABOVE' as never }),
      ]),
    );
    expect(checkDesign(JSON.parse(JSON.stringify(wrong)))).toMatchObject({
      ok: false,
      problems: [{ path: 'pages.0.blocks.0.stand' }],
    });
  });

  it('counts only what is shown in the fields that hold a count', () => {
    const design = designOf(
      pageOf('counts', 'Counts', 'PAPER', [
        heading(
          'counts-title',
          '{RESPONDENTS_SHOWN} responses, {COMMENTS_SHOWN} comments',
        ),
        everyComment,
      ]),
    );
    const text = (hidden: HiddenGroup) =>
      (resolved(design, hidden).pages[0].blocks[0] as { text: string }).text;
    // Every text question twice over: 9 raters, then 6 without the peers.
    expect(text('NONE')).toBe('9 responses, 18 comments');
    expect(text('PEER')).toBe('6 responses, 12 comments');
  });

  it('resolves the theme and the pace for a renderer to apply', () => {
    const plain = resolved(BLANK_REPORT_DESIGN);
    expect(plain.theme).toEqual({
      preset: 'ORBIT',
      surfaces: null,
      display: 'FRAUNCES',
      body: 'GOOGLE_SANS',
      scale: 1,
      cornerPx: 6,
      linePx: 1,
      pace: 1,
    });
    const ember = resolved({
      ...BLANK_REPORT_DESIGN,
      theme: {
        ...BLANK_REPORT_DESIGN.theme,
        palette: { preset: 'EMBER', custom: null },
        corners: 'ROUND',
      },
      motion: { pace: 'CALM', dwellMs: 8000 },
    });
    expect(ember.theme).toMatchObject({ cornerPx: 14, pace: 1.25 });
    expect(ember.theme.surfaces?.DEEP.light).toMatchObject({
      background: '#2b1512',
      ink: '#faf1ed',
      markOthers: '#faf1ed',
      markSelf: '#faf1ed',
    });
    expect(ember.theme.surfaces?.PAPER.dark?.background).toBe('#1a100e');
    expect(ember.pages[0].dwellMs).toBe(8000);
  });
});
