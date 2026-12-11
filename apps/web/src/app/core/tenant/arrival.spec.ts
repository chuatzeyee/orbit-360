import {
  crossesSites,
  forgetArrival,
  markOnward,
  noteArrival,
  takeArrival,
  withoutMark,
} from './arrival';

function around(search: string, hash = '') {
  const kept = new Map<string, string>();
  const location = { pathname: '/reports', search, hash };
  const replaceState = vi.fn((_state: unknown, _title: string, address: string) => {
    const at = address.indexOf('?');
    location.search = at < 0 ? '' : address.slice(at).split('#')[0];
  });
  return {
    location,
    history: { replaceState, state: null },
    storage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    },
    replaceState,
  };
}

describe('being sent on from one site of Orbit to another', () => {
  it('happens only in the subdomain form, and only between two places', () => {
    const subdomain = { kind: 'subdomain', baseDomain: 'orbit.example' } as const;
    expect(crossesSites(subdomain, null, 'works')).toBe(true);
    expect(crossesSites(subdomain, 'works', null)).toBe(true);
    expect(crossesSites(subdomain, 'works', 'other')).toBe(true);
    expect(crossesSites(subdomain, 'works', 'works')).toBe(false);
    expect(crossesSites({ kind: 'path' }, null, 'works')).toBe(false);
  });

  it('marks the address in its query, before any fragment', () => {
    expect(markOnward('https://works.orbit.example/')).toBe(
      'https://works.orbit.example/?onward=1',
    );
    expect(markOnward('https://works.orbit.example/reports?cycle=7#top')).toBe(
      'https://works.orbit.example/reports?cycle=7&onward=1#top',
    );
  });

  it('takes the mark out of a query and leaves the rest', () => {
    expect(withoutMark('?onward=1')).toBe('');
    expect(withoutMark('?cycle=7&onward=1')).toBe('?cycle=7');
    expect(withoutMark('')).toBe('');
  });

  it('notes the mark for the tab and takes it out of the address at once', () => {
    const here = around('?cycle=7&onward=1', '#top');
    noteArrival(here);
    expect(here.replaceState).toHaveBeenCalledWith(null, '', '/reports?cycle=7#top');
    expect(takeArrival(here)).toBe(true);
    // Said once.
    expect(takeArrival(here)).toBe(false);
  });

  it('says nothing where the page was opened without the mark', () => {
    const here = around('?cycle=7');
    noteArrival(here);
    expect(here.replaceState).not.toHaveBeenCalled();
    expect(takeArrival(here)).toBe(false);
  });

  it('is forgotten when a sign-in is finished', () => {
    const here = around('?onward=1');
    noteArrival(here);
    forgetArrival(here);
    expect(takeArrival(here)).toBe(false);
  });

  it('keeps nothing where the browser gives it nowhere to keep it', () => {
    expect(takeArrival(null)).toBe(false);
    expect(() => noteArrival(null)).not.toThrow();
  });
});
