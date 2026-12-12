import {
  DELIVERY,
  INF,
  LEGACY,
  OLD_BRANCH,
  SVC,
  UNITS,
} from './people.testing';
import { pathWord, unitChoices, unitIdOf } from './person-org';

describe("a person's place in the organisation", () => {
  it('offers every active entry by its path from the top down, in the order of the list', () => {
    expect(unitChoices(UNITS, []).map(({ label }) => label)).toEqual([
      'DELIVERY',
      'DELIVERY / Infrastructure',
      'DELIVERY / Infrastructure / Services',
      'DELIVERY / Platforms',
      'Human Resources',
      'Human Resources / Talent',
    ]);
  });

  it("offers the person's own retired entry, marked, and nobody else's", () => {
    const labels = unitChoices(UNITS, [DELIVERY, OLD_BRANCH]).map(
      ({ label }) => label,
    );

    expect(labels).toContain('DELIVERY / Old Branch (retired)');
    expect(labels).not.toContain('Legacy (retired)');
  });

  it('where the list could not be read, offers the recorded entry alone, by its recorded path', () => {
    expect(unitChoices([], [DELIVERY, INF, SVC])).toEqual([
      { id: SVC.id, label: 'DELIVERY / Infrastructure / Services' },
    ]);
    expect(unitChoices([], [LEGACY])).toEqual([
      { id: LEGACY.id, label: 'Legacy (retired)' },
    ]);
    expect(unitChoices([], [])).toEqual([]);
  });

  it('the entry a person holds is the last of their place; nobody with none holds one', () => {
    expect(unitIdOf([DELIVERY, INF, SVC])).toBe(SVC.id);
    expect(unitIdOf([])).toBeNull();
  });

  it('names an entry by the names above it', () => {
    const services = UNITS.find(({ id }) => id === SVC.id);

    expect(services && pathWord(services, UNITS)).toBe(
      'DELIVERY / Infrastructure / Services',
    );
  });
});
