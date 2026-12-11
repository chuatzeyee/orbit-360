import { exampleReelReport } from './example-reel';

describe('the example report of the front door', () => {
  const report = exampleReelReport();

  it('is the Reel design resolved on the example, and the same report each time', () => {
    expect(exampleReelReport()).toBe(report);
    expect(report.design.pages[0].key).toBe('cover');
    expect(report.design.pages.at(-1)?.key).toBe('closing');
    expect(report.resultsReleased).toBe(true);
  });

  it('names nobody: each person is shown by what they are to the reviewee', () => {
    expect(report.ratee.displayName).toBe('Example reviewee');
    const people = report.groups.flatMap((group) =>
      'rater' in group ? [group.rater.displayName] : [],
    );
    expect(people.length).toBeGreaterThan(0);
    for (const name of people) {
      expect(name).toMatch(/^Example /);
    }
  });

  it('holds the anonymity story by itself: peers are under their minimum and not shown', () => {
    const peers = report.groups.find(
      (group) => group.raterGroupType === 'PEER',
    );
    expect(peers?.outcome).toBe('WITHHELD');
    expect(JSON.stringify(report)).not.toContain('A peer wrote this');
  });
});
