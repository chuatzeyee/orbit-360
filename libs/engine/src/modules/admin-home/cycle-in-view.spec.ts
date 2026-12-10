import type { CycleId } from '@orbit360/contract';
import { cycleInView } from './cycle-in-view';

const cycle = (id: string, status: string, name = `Cycle ${id}`) => ({
  id: id as CycleId,
  name,
  status,
});

describe('the cycle in view', () => {
  const first = cycle('first', 'ACTIVE');

  it('with no cycle named, it is the first choice', () => {
    expect(cycleInView(undefined, first)).toEqual({
      cycle: first,
      archivedCycleNamed: null,
    });
  });

  it.each(['ACTIVE', 'DRAFT', 'CLOSED'])(
    'a %s cycle named is the one shown, whatever the first choice',
    (status) => {
      const named = cycle('named', status);

      expect(cycleInView(named, first)).toEqual({
        cycle: named,
        archivedCycleNamed: null,
      });
    },
  );

  it('with no cycle named and no choice, there is none', () => {
    expect(cycleInView(undefined, undefined)).toEqual({
      cycle: null,
      archivedCycleNamed: null,
    });
  });

  it('an archived cycle named gives the first choice, and its own name to say so', () => {
    const archived = cycle('old', 'ARCHIVED', 'Year-end 360 review 2024');

    expect(cycleInView(archived, first)).toEqual({
      cycle: first,
      archivedCycleNamed: 'Year-end 360 review 2024',
    });
  });

  it('an archived cycle named where every cycle is archived gives none, and still its name', () => {
    const archived = cycle('old', 'ARCHIVED', 'Year-end 360 review 2024');

    expect(cycleInView(archived, undefined)).toEqual({
      cycle: null,
      archivedCycleNamed: 'Year-end 360 review 2024',
    });
  });
});
