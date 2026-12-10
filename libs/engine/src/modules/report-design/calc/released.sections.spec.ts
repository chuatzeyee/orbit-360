import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import { reportWith } from '../testing/reports';
import { releasedOf } from './released';
import { rowsOf } from './rows';

/**
 * A section whose questions are all on another scale than the main one has
 * no figure on it, whoever answered. That is the questionnaire's shape, not
 * a result held back, so it reads as no rating and never as not shown:
 * "not shown" is kept for what the anonymity rules withhold.
 */
describe('a section with no question on the main scale', () => {
  it.each(['NONE', 'PEER', 'DIRECT_REPORT'] as const)(
    'has no rating, and nothing withheld, with %s under its minimum',
    (hidden) => {
      const released = releasedOf(reportWith(hidden), BLANK_REPORT_DESIGN.data);
      const section = released.sections.find(({ key }) => key === 'Overall');
      expect(section).toBeDefined();
      expect(section?.scale).toBeNull();
      expect(section?.others).toEqual({ outcome: 'NO_ANSWER' });
      expect(section?.members.map(({ figure }) => figure.outcome)).toEqual(
        section?.members.map(() => 'NO_ANSWER'),
      );
    },
  );

  it('leaves a section on the main scale as it was: a hidden group is withheld there', () => {
    const released = releasedOf(reportWith('PEER'), BLANK_REPORT_DESIGN.data);
    const section = released.sections.find(({ key }) => key === 'Planning');
    expect(
      section?.members.find(({ raterGroupType }) => raterGroupType === 'PEER')
        ?.figure,
    ).toMatchObject({ outcome: 'WITHHELD' });
  });

  it('is left out of every section, and stands when named', () => {
    const released = releasedOf(reportWith('PEER'), BLANK_REPORT_DESIGN.data);
    const names = (keys: readonly string[] | null) =>
      rowsOf({ source: 'SECTIONS', keys }, released, null).map((row) =>
        row.type === 'SET' ? row.set.key : '',
      );
    expect(names(null)).toEqual(['Communication', 'Planning']);
    expect(names(['Overall'])).toEqual(['Overall']);
  });
});
