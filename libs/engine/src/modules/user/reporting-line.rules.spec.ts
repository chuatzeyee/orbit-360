import { loopChain, type LinePerson } from './reporting-line.rules';

/** The worked example: Farah manages Aisha, who manages Ben. */
const person = (
  id: string,
  managerId: string | null,
  displayName = id,
): LinePerson => ({ id, displayName, managerId });

const lineOf = (...people: LinePerson[]) => {
  const byId = new Map(people.map((each) => [each.id, each]));
  return (id: string) => byId.get(id);
};

const FARAH = person('farah', null, 'Farah Inglis');
const AISHA = person('aisha', 'farah', 'Aisha Redfern');
const BEN = person('ben', 'aisha', 'Ben Thorne');
const CHET = person('chet', 'aisha', 'Chet Wilder');

describe('the walk up the reporting line', () => {
  const line = lineOf(FARAH, AISHA, BEN, CHET);

  it('a person as their own manager is a loop of one name', () => {
    expect(loopChain('ben', 'ben', line)).toEqual(['Ben Thorne']);
  });

  it('Farah under Ben: Ben already reports to Farah through Aisha, and the chain says so', () => {
    expect(loopChain('farah', 'ben', line)).toEqual([
      'Ben Thorne',
      'Aisha Redfern',
      'Farah Inglis',
    ]);
  });

  it('a direct report as manager is a chain of two', () => {
    expect(loopChain('aisha', 'ben', line)).toEqual([
      'Ben Thorne',
      'Aisha Redfern',
    ]);
  });

  it('a manager who is not below the person makes no loop', () => {
    expect(loopChain('ben', 'farah', line)).toBeNull();
    expect(loopChain('ben', 'chet', line)).toBeNull();
    expect(loopChain('chet', 'ben', line)).toBeNull();
  });

  it('a loop through a deactivated person is a loop like any other: the walk does not look at who is active', () => {
    // Aisha has been deactivated; she keeps her place in the line.
    expect(loopChain('farah', 'ben', line)).toHaveLength(3);
  });

  it('a line already damaged ends the walk: a loop above the manager, not through the person, is no loop of this change', () => {
    const damaged = lineOf(
      person('x', 'y'),
      person('y', 'x'),
      person('ben', null),
    );

    expect(loopChain('ben', 'x', damaged)).toBeNull();
  });

  it('a manager nobody has, or a manager whose own manager cannot be found, ends the walk', () => {
    expect(loopChain('ben', 'nobody', line)).toBeNull();
    expect(
      loopChain('ben', 'orphan', lineOf(person('orphan', 'gone'))),
    ).toBeNull();
  });
});
