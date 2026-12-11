import { exampleReelReport } from '../example/example-reel';
import { EXAMPLE_GROUPS, EXAMPLE_MINIMUM } from './anonymity.data';

describe('the example of the anonymity figure', () => {
  const groups = exampleReelReport().groups;
  const of = (type: string) =>
    groups.find((group) => group.raterGroupType === type);

  it('draws direct reports as the example report shows them: as many as answered, at the minimum', () => {
    const drawn = EXAMPLE_GROUPS.find(({ type }) => type === 'DIRECT_REPORT');
    const shown = of('DIRECT_REPORT');
    expect(shown?.outcome).toBe('SHOWN');
    expect(shown && 'responseCount' in shown && shown.responseCount).toBe(
      drawn?.answered,
    );
    expect(shown && 'minimum' in shown && shown.minimum).toBe(EXAMPLE_MINIMUM);
  });

  it('draws peers under the minimum, as the example report withholds them for being too few', () => {
    const drawn = EXAMPLE_GROUPS.find(({ type }) => type === 'PEER');
    const held = of('PEER');
    expect(held).toMatchObject({
      outcome: 'WITHHELD',
      reason: 'TOO_FEW_RESPONSES',
      minimum: EXAMPLE_MINIMUM,
    });
    expect(drawn?.answered).toBeLessThan(EXAMPLE_MINIMUM);
    expect(drawn?.answered).toBeGreaterThan(0);
  });
});
