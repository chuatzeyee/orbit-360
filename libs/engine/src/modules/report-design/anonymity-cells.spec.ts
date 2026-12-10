import type { RateeReportDetail, ReportDesign } from '@orbit360/contract';
import { boundTemplateFrom } from '../reporting/report/bound-template';
import { reportOfCycle } from '../reporting/report/examples/example-report';
import { checkDesign } from './check/check-design';
import { STARTING_DESIGNS_BY_NAME } from './defaults/starting-designs';
import { resolveDesign } from './resolve/resolve-design';
import { designDrawn, designOfQuery, gridOfQueries } from './testing/designs';
import { SENTINEL, cycleOfPeers, peerAnswers } from './testing/reports';

/**
 * The promise below the level of a group. A group that is shown can still
 * have one question answered by fewer than the minimum, and a design can
 * raise the minimum over a group that the product's own floor would show.
 * In both, what is withheld sits beside figures that are released, which
 * is where a subtraction would work if any calculation read past the
 * marker. So: two cycles that differ only in what is withheld give the
 * same report and the same pages, for every row of the rule table, for
 * designs drawn at random and for the starting designs.
 */

const IDENTITY = {
  templateId: 'template' as never,
  templateVersionId: 'version' as never,
  name: 'A design',
  versionNumber: 1,
  isStandard: false,
};

type Peers = Parameters<typeof cycleOfPeers>[0];

const reportOf = (peers: Peers, design: ReportDesign): RateeReportDetail =>
  reportOfCycle(
    cycleOfPeers(peers),
    'aisha',
    boundTemplateFrom(design, IDENTITY),
  );

const DESIGNS: readonly ReportDesign[] = [
  ...Object.values(STARTING_DESIGNS_BY_NAME),
  ...gridOfQueries().map(designOfQuery),
  ...Array.from({ length: 150 }, (_, at) => designDrawn(at + 1)).flatMap(
    (design) => {
      const checked = checkDesign(design);
      return checked.ok ? [checked.design] : [];
    },
  ),
];

/** The same design with its minimum for figures raised (the one minimum a design may raise). */
const raised = (design: ReportDesign, minimum: number): ReportDesign => ({
  ...design,
  data: {
    ...design.data,
    minimums: { ...design.data.minimums, figures: minimum },
  },
});

function expectSame(
  one: Peers,
  other: Peers,
  designs: readonly ReportDesign[],
): void {
  for (const design of designs) {
    const [first, second] = [reportOf(one, design), reportOf(other, design)];
    expect(first).toEqual(second);
    expect(resolveDesign(design, first)).toEqual(resolveDesign(design, second));
    expect(JSON.stringify(first)).not.toContain(SENTINEL);
  }
}

describe('a question answered by fewer than the minimum, inside a group that is shown', () => {
  // Three peers answer, so the group is shown; the third leaves the first question and the first comment out.
  const low: Peers = [
    peerAnswers(1, 3, `${SENTINEL} low`),
    peerAnswers(1, 4, `${SENTINEL} low too`),
    peerAnswers(null, 5, null),
  ];
  const high: Peers = [
    peerAnswers(5, 3, `${SENTINEL} high`),
    peerAnswers(5, 4, `${SENTINEL} high too`),
    peerAnswers(null, 5, null),
  ];
  const fewer: Peers = [
    peerAnswers(2, 3, `${SENTINEL} alone`),
    peerAnswers(null, 4, null),
    peerAnswers(null, 5, null),
  ];

  it('has enough designs to mean something, and the group is shown', () => {
    expect(DESIGNS.length).toBeGreaterThan(100);
    const report = reportOf(low, STARTING_DESIGNS_BY_NAME.STANDARD);
    expect(
      report.groups.find(({ raterGroupType }) => raterGroupType === 'PEER'),
    ).toMatchObject({ outcome: 'SHOWN' });
  });

  it('gives the same report and pages whatever the two who answered it said', () => {
    expectSame(low, high, DESIGNS);
  });

  it('gives the same report and pages whether two answered it or one', () => {
    expectSame(low, fewer, DESIGNS);
  });

  it('does read the answers once all three give one, so the test has something to find', () => {
    const design = STARTING_DESIGNS_BY_NAME.STANDARD;
    const all = (value: number): Peers => [
      peerAnswers(value, 3, 'Said one'),
      peerAnswers(value, 4, 'Said two'),
      peerAnswers(value, 5, 'Said three'),
    ];
    expect(resolveDesign(design, reportOf(all(1), design))).not.toEqual(
      resolveDesign(design, reportOf(all(5), design)),
    );
  });
});

describe('a group a design’s own minimum withholds', () => {
  const ones: Peers = [
    peerAnswers(1, 1, `${SENTINEL} a`),
    peerAnswers(1, 1, `${SENTINEL} b`),
    peerAnswers(1, 2, `${SENTINEL} c`),
  ];
  const fives: Peers = [
    peerAnswers(5, 5, `${SENTINEL} d`),
    peerAnswers(5, 5, `${SENTINEL} e`),
    peerAnswers(5, 4, `${SENTINEL} f`),
  ];
  const STRICT = DESIGNS.map((design) => raised(design, 4)).filter(
    (design) => checkDesign(design).ok,
  );

  it('is withheld: three peers under a minimum of four', () => {
    expect(STRICT.length).toBeGreaterThan(100);
    const report = reportOf(ones, STRICT[0]);
    expect(
      report.groups.find(({ raterGroupType }) => raterGroupType === 'PEER'),
    ).toMatchObject({ outcome: 'WITHHELD', minimum: 4 });
  });

  it('gives the same report and pages whatever the three answered', () => {
    expectSame(ones, fives, STRICT);
  });

  it('shows them under the product’s own minimum, so the test has something to find', () => {
    const design = STARTING_DESIGNS_BY_NAME.STANDARD;
    expect(resolveDesign(design, reportOf(ones, design))).not.toEqual(
      resolveDesign(design, reportOf(fives, design)),
    );
  });
});
