import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type {
  DesignBlockView,
  DesignCellView,
  RateeReportDetail,
} from '@orbit360/contract';
import {
  reportDesignDefaultsStartingDesigns,
  reportDesignResolveResolveDesign,
} from '@orbit360/engine';
import { DesignDocumentComponent } from '../document/design-document.component';
import {
  AISHA_REPORT,
  BEN_REPORT,
  GITA_REPORT,
  NOTHING_TO_SHOW_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
  TWO_SCALES_REPORT,
} from '../../report-view/testing/report-fixtures';
import { render, words, wordsOf } from '../../report-view/testing/render';
import { BlockHostComponent } from './block-host.component';

const STAND_INS = /^(Not shown|No rating|No response|No comment)$/;

const base = {
  id: 'b',
  col: 1,
  span: 12,
  row: 1,
  carry: null,
  motion: { entrance: 'RISE', order: 0, delayMs: 0, durationMs: null },
} as const;

const SHOWN: DesignCellView = {
  outcome: 'RELEASED',
  text: '4.2',
  at: 0.8,
  label: null,
  band: null,
};
const HELD: DesignCellView = { outcome: 'WITHHELD', minimum: 3 };
const NONE: DesignCellView = { outcome: 'NO_ANSWER' };

const row = (key: string, cells: readonly DesignCellView[]) => ({
  key,
  name: `Row ${key}`,
  detail: null,
  cells,
  choices: null,
  sentence: null,
  carry: null,
  page: null,
});

/** A row a state: its lead figure released, withheld, and with no answer. */
const data = {
  columns: [
    { key: 'OTHERS', label: 'Others' },
    { key: 'SELF', label: 'Self' },
    { key: 'PEER', label: 'Peers' },
  ],
  rows: [
    row('shown', [SHOWN, SHOWN, SHOWN]),
    row('held', [HELD, SHOWN, HELD]),
    row('none', [NONE, NONE, NONE]),
  ],
  scale: null,
  caption: null,
  note: null,
};

const DATA_BLOCKS = [
  ...(['ROWS', 'INLINE_BARS', 'CARDS'] as const).map(
    (style) =>
      ({ ...base, ...data, kind: 'TABLE', style, headers: true }) as const,
  ),
  ...(['DOT_PLOT', 'TALLY', 'RING', 'BARS'] as const).map(
    (type) => ({ ...base, ...data, kind: 'FIGURE', type }) as const,
  ),
] as readonly DesignBlockView[];

const drawn = (view: DesignBlockView): HTMLElement =>
  render(BlockHostComponent, { view, titleId: null });

describe('the blocks of a design', () => {
  it.each(
    DATA_BLOCKS.map(
      (view) =>
        [
          JSON.stringify([
            view.kind,
            (view as { style?: string; type?: string }).style ??
              (view as { type?: string }).type,
          ]),
          view,
        ] as const,
    ),
  )(
    'draws %s with a figure where one is released and the stand-in words where none is',
    (_, view) => {
      const block = drawn(view);

      expect(words(block)).toContain('4.2');
      const stood = wordsOf(block, 'app-dv-withheld');
      expect(stood.length).toBeGreaterThan(0);
      for (const text of stood) {
        expect(text).toMatch(STAND_INS);
      }
      // Nothing is drawn for a result that is not shown but those words: no bar, no mark, no tick.
      for (const held of Array.from(
        block.querySelectorAll('[data-state="held"], [data-state="absent"]'),
      )) {
        expect(
          held.querySelector(
            'app-neue-bar, app-neue-ticks, .dv-fill__bar, .nv-num',
          ),
        ).toBeNull();
      }
    },
  );

  it.each([
    ['released', SHOWN, '4.2'],
    ['withheld', HELD, 'Not shown'],
    ['with no answer', NONE, 'No rating'],
  ] as const)('draws the large figure %s', (_, cell, text) => {
    for (const span of [4, 12]) {
      const block = drawn({
        ...base,
        span,
        kind: 'BIG_NUMBER',
        label: 'How others rated',
        cell,
        countUp: false,
        scaleWords: 'out of 5',
        sentences: [],
      });
      expect(words(block)).toContain(text);
      expect(block.querySelectorAll('.nv-num')).toHaveLength(
        cell.outcome === 'RELEASED' ? 1 : 0,
      );
    }
  });

  it.each(['ORBIT', 'TABLE'] as const)(
    'draws who responded as %s with no count and no tick for a group that is not shown',
    (style) => {
      const block = drawn({
        ...base,
        kind: 'WHO_RESPONDED',
        style,
        responsesShown: '5',
        summary: 'Responses by group',
        groups: [
          {
            raterGroupType: 'SELF',
            label: 'Self',
            outcome: 'SHOWN',
            responses: '1',
            by: null,
            comments: null,
          },
          {
            raterGroupType: 'PEER',
            label: 'Peers',
            outcome: 'WITHHELD',
            minimum: 3,
          },
          {
            raterGroupType: 'DIRECT_REPORT',
            label: 'Direct reports',
            outcome: 'NO_RESPONSE',
          },
        ],
      });
      for (const group of ['PEER', 'DIRECT_REPORT']) {
        const part = block.querySelector(`[data-group="${group}"]`) as Element;
        expect(
          part.querySelector('.nv-num, app-neue-ticks, .nv-orbit__t'),
        ).toBeNull();
      }
    },
  );

  it('draws the comments of a released group alone, and no word of a group that is not shown', () => {
    const block = drawn({
      ...base,
      kind: 'COMMENTS',
      leftOut: null,
      empty: null,
      questions: [
        {
          id: 'q',
          title: 'Comments',
          text: 'What should this person keep doing?',
          section: 'Growth',
          groups: [
            {
              raterGroupType: 'MANAGER',
              label: 'Manager',
              outcome: 'RELEASED',
              by: 'Farah Irwin',
              comments: ['Keep coaching.'],
            },
            {
              raterGroupType: 'PEER',
              label: 'Peers',
              outcome: 'WITHHELD',
              minimum: 3,
            },
            {
              raterGroupType: 'DIRECT_REPORT',
              label: 'Direct reports',
              outcome: 'NO_ANSWER',
            },
          ],
        },
      ],
    });

    expect(wordsOf(block, 'app-neue-quote')).toEqual(['Keep coaching.']);
    expect(words(block)).not.toMatch(/Peers|Direct reports/);
  });

  // Every starting design against every fixture: all sixteen kinds are drawn, whatever the report holds.
  const REPORTS: readonly RateeReportDetail[] = [
    AISHA_REPORT,
    BEN_REPORT,
    GITA_REPORT,
    NOTHING_TO_SHOW_REPORT,
    SELF_ONLY_REPORT,
    TWO_GROUPS_REPORT,
    TWO_SCALES_REPORT,
  ];
  const { STARTING_DESIGNS_BY_NAME } = reportDesignDefaultsStartingDesigns;

  it.each(Object.keys(STARTING_DESIGNS_BY_NAME))(
    'draws the starting design %s for every report, a stand-in never holding a number',
    (name) => {
      const design =
        STARTING_DESIGNS_BY_NAME[name as keyof typeof STARTING_DESIGNS_BY_NAME];
      for (const report of REPORTS) {
        const resolved = reportDesignResolveResolveDesign.resolveDesign(
          design,
          report,
        );
        const page = render(DesignDocumentComponent, { design: resolved });
        expect(page.querySelectorAll('.dv-doc__page')).toHaveLength(
          resolved.pages.length,
        );
        expect(page.querySelectorAll('.dv-b')).toHaveLength(
          resolved.pages.reduce((sum, { blocks }) => sum + blocks.length, 0),
        );
        for (const text of wordsOf(page, 'app-dv-withheld')) {
          expect(text).toMatch(STAND_INS);
        }
      }
    },
  );
});

describe('what the renderers read', () => {
  const ROOT = join(process.cwd(), 'apps/web/src/app/features/reports');
  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        return name === 'testing' ? [] : sources(path);
      }
      return /\.(ts|html)$/.test(name) && !name.endsWith('.spec.ts')
        ? [path]
        : [];
    });
  const files = [
    ...sources(join(ROOT, 'design-view')),
    ...sources(join(ROOT, 'neue-view')),
  ];

  it('take every figure from the blocks of the resolved design, never from the report’s cells', () => {
    const raw = /\.(questions|combined|groups)\b(?!\()/;
    const reading = files.filter((path) =>
      readFileSync(path, 'utf8')
        .split('\n')
        .some(
          (line) =>
            !line.trim().startsWith('//') &&
            !line.trim().startsWith('*') &&
            /report\(?\)?\.(questions|combined|groups)\b/.test(line) &&
            raw.test(line),
        ),
    );
    expect(reading).toEqual([]);
  });

  it('say a result is not shown in one place only', () => {
    const saying = files
      .filter((path) =>
        /notShown\b|'Not shown'/.test(readFileSync(path, 'utf8')),
      )
      .map((path) => path.slice(ROOT.length + 1));
    expect(saying.sort()).toEqual([
      'design-view/blocks/withheld.component.ts',
      'design-view/words.ts',
    ]);
  });
});
