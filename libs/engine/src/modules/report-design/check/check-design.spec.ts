import type { DesignBlock, DesignPage, ReportDesign } from '@orbit360/contract';
import { DESIGN_LIMITS } from '@orbit360/contract';
import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import { at, pageOf, paragraphsOf, queryOf } from '../defaults/make';
import { STARTING_DESIGNS_BY_NAME } from '../defaults/starting-designs';
import { checkDesign } from './check-design';
import { checkStoredDefinition } from './check-stored';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../report-template/standard-template';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The blank design with its first page's blocks, or the page itself, changed. */
function withBlocks(
  blocks: readonly DesignBlock[],
  more: Partial<DesignPage> = {},
): ReportDesign {
  const [first, ...rest] = BLANK_REPORT_DESIGN.pages;
  return plain({
    ...BLANK_REPORT_DESIGN,
    pages: [{ ...first, ...more, blocks }, ...rest],
  });
}

const heading = (id: string, text = 'A title'): DesignBlock => ({
  ...at(id, 1, 12),
  kind: 'HEADING',
  text,
  level: 'TITLE',
  size: 'L',
});

const problemsOf = (value: unknown): readonly string[] => {
  const checked = checkDesign(value);
  return checked.ok ? [] : checked.problems.map(({ path }) => path);
};

describe('checking a design', () => {
  it.each(Object.entries(STARTING_DESIGNS_BY_NAME))(
    'accepts the %s design as it is stored and sent',
    (_name, design) => {
      const checked = checkDesign(plain(design));
      expect(checked).toMatchObject({ ok: true });
      expect(checked.ok && checked.design).toEqual(plain(design));
    },
  );

  it('refuses what is not a design, saying where', () => {
    expect(problemsOf(null)).toEqual(['']);
    expect(
      problemsOf({ ...plain(BLANK_REPORT_DESIGN), schemaVersion: 1 }),
    ).toEqual(['schemaVersion']);
    expect(problemsOf({ ...plain(BLANK_REPORT_DESIGN), pages: [] })).toEqual([
      'pages',
    ]);
  });

  it('refuses a field it does not know, at any depth', () => {
    expect(problemsOf({ ...plain(BLANK_REPORT_DESIGN), script: 'x' })).toEqual([
      'script',
    ]);
    const extra = plain(BLANK_REPORT_DESIGN) as unknown as {
      pages: { blocks: { minimum?: number; motion: { easing?: string } }[] }[];
    };
    extra.pages[0].blocks[0].minimum = 1;
    expect(problemsOf(extra)).toEqual(['pages.0.blocks.0.minimum']);
    delete extra.pages[0].blocks[0].minimum;
    extra.pages[0].blocks[0].motion.easing = 'x';
    expect(problemsOf(extra)).toEqual(['pages.0.blocks.0.motion.easing']);
  });

  it('has no setting that could lower a minimum, name a rater or pool comments', () => {
    const text = JSON.stringify(STARTING_DESIGNS_BY_NAME.REEL.pages);
    expect(text).not.toMatch(
      /minimum|minResponses|isAnonymous|raterId|pooled/i,
    );
  });

  it('refuses a design over its size before reading it', () => {
    const big = withBlocks([
      {
        ...at('big', 1, 12),
        kind: 'RICH_TEXT',
        doc: paragraphsOf('x'.repeat(DESIGN_LIMITS.designBytes)),
      },
    ]);
    const checked = checkDesign(big);
    expect(checked.ok).toBe(false);
    expect(!checked.ok && checked.problems).toHaveLength(1);
    expect(!checked.ok && checked.problems[0].message).toMatch(
      /larger than 200 kB/,
    );
  });

  it('checks the data settings by version 1’s own rules, under data', () => {
    const design = plain(BLANK_REPORT_DESIGN) as unknown as {
      data: { minimums: { figures: number | null }; blocks?: unknown };
    };
    design.data.minimums.figures = 2;
    expect(problemsOf(design)).toEqual(['data.minimums.figures']);
    design.data.minimums.figures = 5;
    expect(problemsOf(design)).toEqual([]);
    design.data.blocks = [];
    expect(problemsOf(design)).toEqual(['data.blocks']);
  });

  it('refuses an option that is not agreed, as version 1 does', () => {
    const design = plain(BLANK_REPORT_DESIGN) as unknown as {
      data: { scoring: { combineGroups: string } };
    };
    design.data.scoring.combineGroups = 'GROUP_WEIGHTED';
    expect(problemsOf(design).length).toBeGreaterThan(0);
  });

  it('asks every page and every block for an id of its own', () => {
    expect(problemsOf(withBlocks([heading('one'), heading('one')]))).toEqual([
      'pages.0.blocks.1.id',
    ]);
    expect(
      problemsOf(withBlocks([heading('one')], { id: 'anonymity' })),
    ).toEqual(['pages.1.id']);
    expect(problemsOf(withBlocks([heading('Not A Slug')]))).toEqual([
      'pages.0.blocks.0.id',
    ]);
  });

  it('refuses an id that a repeat or a continuation of another would be called', () => {
    expect(
      problemsOf(withBlocks([heading('one')], { id: 'anonymity-2' })),
    ).toEqual(['pages.0.id']);
    expect(
      problemsOf(withBlocks([heading('one')], { id: 'anonymity-none' })),
    ).toEqual(['pages.0.id']);
    expect(problemsOf(withBlocks([heading('one'), heading('one-3')]))).toEqual([
      'pages.0.blocks.1.id',
    ]);
    expect(
      problemsOf(withBlocks([heading('one'), heading('one-more')])),
    ).toEqual([]);
  });

  it('keeps a block on the grid', () => {
    expect(
      problemsOf(withBlocks([{ ...heading('one'), col: 8, span: 6 }])),
    ).toEqual(['pages.0.blocks.0.span']);
    expect(problemsOf(withBlocks([{ ...heading('one'), col: 0 }]))).toEqual([
      'pages.0.blocks.0.col',
    ]);
  });

  it('lets a carry key be used once on a page', () => {
    const carried = {
      ...heading('one'),
      carry: { key: 'name', bySubject: false },
    };
    expect(
      problemsOf(withBlocks([carried, { ...carried, id: 'two' }])),
    ).toEqual(['pages.0.blocks.1.carry.key']);
  });

  it('refuses a field that needs a repeat the page does not have', () => {
    expect(problemsOf(withBlocks([heading('one', 'About {SUBJECT}')]))).toEqual(
      ['pages.0.blocks.0'],
    );
    expect(
      problemsOf(
        withBlocks([heading('one', 'About {SUBJECT}')], {
          repeat: { over: 'SECTION', whenNone: 'SKIP', alternate: null },
        }),
      ),
    ).toEqual([]);
    expect(
      problemsOf(withBlocks([heading('one')], { name: '{SUBJECT_TEXT}' })),
    ).toEqual(['pages.0.name']);
    expect(
      problemsOf(withBlocks([heading('one', 'About {NOT_A_FIELD}')])),
    ).toEqual(['pages.0.blocks.0.text']);
  });

  it('refuses an entrance the kind of block cannot take', () => {
    expect(
      problemsOf(
        withBlocks([
          {
            ...heading('one'),
            motion: { ...heading('one').motion, entrance: 'BARS_GROW' },
          },
        ]),
      ),
    ).toEqual(['pages.0.blocks.0.motion.entrance']);
  });

  it('checks a query against the rule table, with the page’s repeat', () => {
    const table = (repeat: DesignBlock['repeat']): DesignBlock => ({
      ...at('table', 1, 12),
      repeat,
      kind: 'TABLE',
      query: queryOf({ source: 'QUESTIONS', of: 'SUBJECT' }, 'SELF'),
      extraColumns: [],
      style: 'ROWS',
      headers: true,
      bandSchemeKey: null,
      perPage: null,
    });
    expect(problemsOf(withBlocks([table(null)]))).toEqual([
      'pages.0.blocks.0.query.rows.of',
    ]);
    expect(problemsOf(withBlocks([table('SECTION')]))).toEqual([]);
    expect(
      problemsOf(
        withBlocks([table('SECTION')], {
          repeat: { over: 'SECTION', whenNone: 'SKIP', alternate: null },
        }),
      ),
    ).toEqual(['pages.0.blocks.0.repeat']);
  });

  it('lets one block of a page run on to continuation pages', () => {
    const comments = (id: string): DesignBlock => ({
      ...at(id, 1, 12),
      kind: 'COMMENTS',
      questions: 'ALL',
      groups: null,
      perPage: 4,
    });
    expect(problemsOf(withBlocks([comments('one'), comments('two')]))).toEqual([
      'pages.0.blocks.1.perPage',
    ]);
  });

  it('refuses text that is not the editor’s own kinds, and a link that is not a web address', () => {
    const text = (doc: unknown): ReportDesign =>
      withBlocks([
        { ...at('text', 1, 12), kind: 'RICH_TEXT', doc } as DesignBlock,
      ]);
    expect(
      problemsOf(
        text({
          type: 'doc',
          content: [{ type: 'image', attrs: { src: 'x' } }],
        }),
      ).length,
    ).toBeGreaterThan(0);
    const linked = (href: string) =>
      text({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'here',
                marks: [{ type: 'link', attrs: { href } }],
              },
            ],
          },
        ],
      });
    expect(problemsOf(linked('https://example.org/a'))).toEqual([]);
    expect(problemsOf(linked('javascript:alert(1)')).length).toBeGreaterThan(0);
    // A link that carries a name and a password shows one host and goes to another.
    expect(problemsOf(linked('https://user:pw@elsewhere.example/'))).toEqual([
      'pages.0.blocks.0.doc.content.0.content.0.marks.0.attrs.href',
    ]);
    expect(
      problemsOf(linked('https://known.example@elsewhere.example/')),
    ).toEqual(['pages.0.blocks.0.doc.content.0.content.0.marks.0.attrs.href']);
    expect(
      problemsOf(linked('https://example.org/a?to=me@example.org')),
    ).toEqual([]);
    expect(problemsOf(linked('mailto:someone@example.org'))).toEqual([]);
  });

  it.each([
    ['right-to-left override', '\u202e'],
    ['left-to-right embedding', '\u202a'],
    ['right-to-left isolate', '\u2067'],
    ['pop directional isolate', '\u2069'],
    ['right-to-left mark', '\u200f'],
    ['Arabic letter mark', '\u061c'],
  ])(
    'refuses a character that changes the direction text reads in: %s',
    (_name, character) => {
      expect(
        problemsOf(withBlocks([heading('h', `Results ${character}txet`)])),
      ).toEqual(['pages.0.blocks.0.text']);
      expect(
        problemsOf(
          withBlocks([
            {
              ...at('text', 1, 12),
              kind: 'RICH_TEXT',
              doc: {
                type: 'doc',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: `Read ${character}siht` }],
                  },
                ],
              },
            } as DesignBlock,
          ]),
        ),
      ).toEqual(['pages.0.blocks.0.doc.content.0.content.0.text']);
      const named = plain(BLANK_REPORT_DESIGN) as unknown as {
        pages: { name: string }[];
      };
      named.pages[0].name = `Cover ${character}x`;
      expect(problemsOf(named)).toEqual(['pages.0.name']);
    },
  );

  it('keeps the joiners that scripts and emoji are written with', () => {
    expect(
      problemsOf(
        withBlocks([
          heading('h', 'Team \u{1f468}\u200d\u{1f469} and co-\u00adoperation'),
        ]),
      ),
    ).toEqual([]);
  });

  it('names a band scheme in a key exactly when it is a key of bands', () => {
    expect(
      problemsOf(
        withBlocks([
          {
            ...at('key', 1, 12),
            kind: 'KEY',
            variant: 'BANDS',
            bandSchemeKey: null,
          },
        ]),
      ),
    ).toEqual(['pages.0.blocks.0.bandSchemeKey']);
  });

  it('limits the pages and the blocks of a page', () => {
    const many = plain({
      ...BLANK_REPORT_DESIGN,
      pages: Array.from({ length: DESIGN_LIMITS.pages + 1 }, (_, index) =>
        pageOf(`page${index}`, 'A page', 'PAPER', []),
      ),
    });
    expect(problemsOf(many)).toEqual(['pages']);
    expect(
      problemsOf(
        withBlocks(
          Array.from({ length: DESIGN_LIMITS.blocksPerPage + 1 }, (_, index) =>
            heading(`h${index}`),
          ),
        ),
      ),
    ).toEqual(['pages.0.blocks']);
  });
});

describe('checking a stored definition of either version', () => {
  it('checks version 1 as version 1 and a design as a design', () => {
    const one = checkStoredDefinition(
      plain(STANDARD_REPORT_TEMPLATE_DEFINITION),
    );
    expect(one.ok && one.definition.schemaVersion).toBe(1);
    const two = checkStoredDefinition(plain(BLANK_REPORT_DESIGN));
    expect(two.ok && two.definition.schemaVersion).toBe(2);
  });

  it('refuses a design that is wrong, by the design’s rules', () => {
    const checked = checkStoredDefinition({
      ...plain(BLANK_REPORT_DESIGN),
      pages: [],
    });
    expect(checked).toMatchObject({ ok: false, problems: [{ path: 'pages' }] });
  });

  it('refuses what is neither', () => {
    expect(checkStoredDefinition({ schemaVersion: 3 }).ok).toBe(false);
    expect(checkStoredDefinition('x').ok).toBe(false);
  });
});
