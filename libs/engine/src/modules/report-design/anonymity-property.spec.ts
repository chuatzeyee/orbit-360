import type {
  DesignBlockView,
  DesignCellView,
  RateeReportDetail,
  ReportDesign,
  ResolvedDesign,
} from '@orbit360/contract';
import { boundTemplateFrom } from '../reporting/report/bound-template';
import { checkDesign } from './check/check-design';
import { resolveDesign } from './resolve/resolve-design';
import { designDrawn } from './testing/designs';
import {
  HIDDEN_ONE,
  HIDDEN_OTHER,
  SENTINEL,
  reportOfSelfOnly,
  reportWith,
  type HiddenGroup,
} from './testing/reports';

/**
 * The promise over designs nobody chose: a few hundred drawn at random
 * from seeds. For each one the schema accepts, over reports with a group
 * under its minimum, no cell of the result carries a figure, a count or a
 * comment of that group: the pages are the same whatever the group
 * answered and however many of them there were, the group's own cells are
 * markers with a minimum and nothing else, and no comment of theirs is
 * anywhere in the result.
 */

const SEEDS = Array.from({ length: 400 }, (_, at) => at + 1);
const HIDDEN: readonly Exclude<HiddenGroup, 'NONE'>[] = [
  'PEER',
  'DIRECT_REPORT',
];

const IDENTITY = {
  templateId: 'template' as never,
  templateVersionId: 'version' as never,
  name: 'A design',
  versionNumber: 1,
  isStandard: false,
};

const ACCEPTED: readonly { seed: number; design: ReportDesign }[] =
  SEEDS.flatMap((seed) => {
    const checked = checkDesign(designDrawn(seed));
    return checked.ok ? [{ seed, design: checked.design }] : [];
  });

const blocksOf = (resolved: ResolvedDesign): readonly DesignBlockView[] =>
  resolved.pages.flatMap(({ blocks }) => blocks);

/** Every cell of a block that stands for a figure, with the key of the column or row it is in. */
function cellsOf(
  block: DesignBlockView,
): readonly { key: string; cell: DesignCellView }[] {
  if (block.kind === 'TABLE' || block.kind === 'FIGURE') {
    return block.rows.flatMap((row) =>
      row.cells.map((cell, at) => ({
        key: `${row.key} ${block.columns[at]?.key ?? ''}`,
        cell,
      })),
    );
  }
  return block.kind === 'BIG_NUMBER' ? [{ key: '', cell: block.cell }] : [];
}

/** What of a result is the hidden group's own: each must be a marker, with nothing beside it. */
function ownOf(resolved: ResolvedDesign, group: string): readonly unknown[] {
  return blocksOf(resolved).flatMap((block): unknown[] => {
    if (block.kind === 'WHO_RESPONDED') {
      return block.groups.filter((each) => each.raterGroupType === group);
    }
    if (block.kind === 'COMMENTS') {
      return block.questions.flatMap(({ groups }) =>
        groups.filter((each) => each.raterGroupType === group),
      );
    }
    return cellsOf(block)
      .filter(({ key }) => key.split(' ').includes(group))
      .map(({ cell }) => cell);
  });
}

describe('designs drawn at random, over reports with a group that is not shown', () => {
  it('has designs to try, of which the schema accepts a good part', () => {
    expect(ACCEPTED.length).toBeGreaterThan(120);
    const kinds = new Set(
      ACCEPTED.flatMap(({ design }) =>
        design.pages.flatMap(({ blocks }) => blocks.map(({ kind }) => kind)),
      ),
    );
    expect(kinds.size).toBe(15);
  });

  describe.each(HIDDEN)('with %s under its minimum', (group) => {
    const built = (design: ReportDesign, hidden = HIDDEN_ONE) =>
      reportWith(group, hidden, boundTemplateFrom(design, IDENTITY));

    it('gives the same pages whatever the group answered and however many they were', () => {
      for (const { seed, design } of ACCEPTED) {
        const [one, other] = [built(design), built(design, HIDDEN_OTHER)];
        try {
          expect(resolveDesign(design, one)).toEqual(
            resolveDesign(design, other),
          );
        } catch (error) {
          throw new Error(`seed ${seed}: ${String(error)}`);
        }
      }
    });

    it('holds no comment of the group anywhere', () => {
      for (const { seed, design } of ACCEPTED) {
        const text = JSON.stringify(built(design).design);
        if (text.includes(SENTINEL)) {
          throw new Error(`seed ${seed} shows a comment of ${group}`);
        }
      }
    });

    it('shows the group itself as a marker with its minimum and nothing else', () => {
      let withheld = 0;
      for (const { seed, design } of ACCEPTED) {
        for (const own of ownOf(built(design).design, group)) {
          const { raterGroupType, label, ...rest } = own as {
            raterGroupType?: string;
            label?: string;
            outcome?: string;
          };
          void raterGroupType;
          void label;
          // Where no figure can exist at all (a question with no rating to
          // average), the cell says so for every group alike.
          const expected =
            rest.outcome === 'NO_ANSWER'
              ? { outcome: 'NO_ANSWER' }
              : { outcome: 'WITHHELD', minimum: 3 };
          withheld += rest.outcome === 'WITHHELD' ? 1 : 0;
          try {
            expect(rest).toEqual(expected);
          } catch (error) {
            throw new Error(`seed ${seed}: ${String(error)}`);
          }
        }
      }
      expect(withheld).toBeGreaterThan(50);
    });

    it('counts nobody of the group in any count of responses', () => {
      // Self, the manager and the other group: 1 + 1 + 4 or 1 + 1 + 3.
      const shown = group === 'PEER' ? '6' : '5';
      for (const { seed, design } of ACCEPTED) {
        for (const block of blocksOf(built(design).design)) {
          if (
            block.kind === 'WHO_RESPONDED' &&
            block.responsesShown !== shown
          ) {
            throw new Error(`seed ${seed} counts ${block.responsesShown}`);
          }
        }
      }
    });
  });

  it('names no rater of an anonymous group, shown or not', () => {
    const raters = [
      'Imran Yardley',
      'Jodie Kerr',
      'Kumar Penhale',
      'Ben Thorne',
      'Chet Wilder',
      'Devi Norwood',
      'Ethan Orme',
    ];
    for (const { seed, design } of ACCEPTED) {
      const report = reportWith(
        'NONE',
        [],
        boundTemplateFrom(design, IDENTITY),
      );
      const text = JSON.stringify(report.design);
      const named = raters.filter((name) => text.includes(name));
      if (named.length > 0) {
        throw new Error(`seed ${seed} names ${named.join(', ')}`);
      }
      for (const block of blocksOf(report.design)) {
        if (block.kind !== 'WHO_RESPONDED') continue;
        for (const each of block.groups) {
          const anonymous =
            each.raterGroupType === 'PEER' ||
            each.raterGroupType === 'DIRECT_REPORT';
          if (anonymous && each.outcome === 'SHOWN' && each.by !== null) {
            throw new Error(`seed ${seed} attributes ${each.raterGroupType}`);
          }
        }
      }
    }
  });

  it('resolves every accepted design without throwing, over every kind of report', () => {
    const reports: readonly RateeReportDetail[] = [
      reportWith('NONE'),
      reportWith('PEER'),
      reportWith('DIRECT_REPORT'),
      reportOfSelfOnly(),
    ];
    for (const { seed, design } of ACCEPTED) {
      for (const report of reports) {
        try {
          const resolved = resolveDesign(design, report);
          expect(resolved.pages.length).toBeGreaterThanOrEqual(0);
          expect(new Set(resolved.pages.map(({ key }) => key)).size).toBe(
            resolved.pages.length,
          );
        } catch (error) {
          throw new Error(`seed ${seed}: ${String(error)}`);
        }
      }
    }
  });
});
