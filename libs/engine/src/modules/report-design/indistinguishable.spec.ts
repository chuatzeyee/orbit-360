import type { RateeReportDetail, ReportDesign } from '@orbit360/contract';
import { boundTemplateFrom } from '../reporting/report/bound-template';
import { checkDesign } from './check/check-design';
import { STARTING_DESIGNS_BY_NAME } from './defaults/starting-designs';
import { resolveDesign } from './resolve/resolve-design';
import { designOfQuery, gridOfQueries } from './testing/designs';
import {
  HIDDEN_ONE,
  HIDDEN_OTHER,
  SENTINEL,
  reportWith,
  type HiddenGroup,
} from './testing/reports';

/**
 * The promise as a test: two sets of answers that differ only inside a
 * group under its minimum (other ratings, other choices, other comments,
 * another number of raters) give the same pages, cell for cell, whatever
 * the design asks for. If a figure, a count or a comment of the hidden
 * group reached any cell, the two would differ.
 */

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

/** The two reports of one hidden group, built with the design as a cycle bound to it would be. */
function pairWith(
  group: Exclude<HiddenGroup, 'NONE'>,
  design: ReportDesign,
): readonly [RateeReportDetail, RateeReportDetail] {
  const template = boundTemplateFrom(design, IDENTITY);
  return [
    reportWith(group, HIDDEN_ONE, template),
    reportWith(group, HIDDEN_OTHER, template),
  ];
}

describe('two reports that differ only inside a group that is not shown', () => {
  it('do differ behind the wall, so the test has something to find', () => {
    const shown = reportWith('NONE');
    const hidden = reportWith('PEER');
    expect(JSON.stringify(shown)).not.toEqual(JSON.stringify(hidden));
    expect(
      hidden.groups.find(({ raterGroupType }) => raterGroupType === 'PEER'),
    ).toMatchObject({ outcome: 'WITHHELD' });
  });

  describe.each(HIDDEN)('with %s under its minimum', (group) => {
    it.each(Object.entries(STARTING_DESIGNS_BY_NAME))(
      'give the same pages under the %s design',
      (_name, design) => {
        const [one, other] = pairWith(group, design);
        expect(one.design).toEqual(other.design);
        expect(resolveDesign(design, one)).toEqual(
          resolveDesign(design, other),
        );
        expect(JSON.stringify(one.design)).not.toContain(SENTINEL);
      },
    );

    it('give the same cells for every calculation, source of rows and series the rules allow', () => {
      const queries = gridOfQueries();
      expect(queries.length).toBeGreaterThan(40);
      for (const query of queries) {
        const design = designOfQuery(query);
        expect(checkDesign(design)).toMatchObject({ ok: true });
        const [one, other] = pairWith(group, design);
        const [first, second] = [
          resolveDesign(design, one),
          resolveDesign(design, other),
        ];
        expect(first).toEqual(second);
        expect(JSON.stringify(first)).not.toContain(SENTINEL);
      }
    });
  });

  it('are told apart once the group is shown, so the cells do read the answers', () => {
    const design = STARTING_DESIGNS_BY_NAME.STANDARD;
    const shown = reportWith('NONE');
    const hidden = reportWith('PEER');
    expect(resolveDesign(design, shown)).not.toEqual(
      resolveDesign(design, hidden),
    );
  });
});
