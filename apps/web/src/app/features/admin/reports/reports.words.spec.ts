import { DEFAULT_QUERY } from './list-query';
import {
  ORDERS,
  groupsNotShown,
  latestAttemptFailed,
  leftOut,
  orderOf,
} from './reports.words';

describe('the words of the Reports page', () => {
  it('section 8: says how many stored answers were left out, and nothing more about them', () => {
    expect(leftOut(1)).toBe('Invalid answer, not counted');
    expect(leftOut(3)).toBe('Invalid answers, not counted');
    expect(leftOut(12)).toBe('Invalid answers, not counted');
  });

  it('gives the reason of a failed attempt as the server wrote it, without doubling its full stop', () => {
    expect(latestAttemptFailed('interrupted by restart')).toBe(
      'Computing again failed: interrupted by restart. The earlier results are shown.',
    );
    expect(
      latestAttemptFailed('The computation took longer than 15 minutes.'),
    ).toBe(
      'Computing again failed: The computation took longer than 15 minutes. The earlier results are shown.',
    );
  });

  it('names the groups not shown once each, in words and with no number', () => {
    expect(groupsNotShown([])).toBe('None');
    expect(groupsNotShown(['PEER'])).toBe('Peers not shown');
    expect(groupsNotShown(['DIRECT_REPORT'])).toBe('Direct reports not shown');
    expect(groupsNotShown(['PEER', 'DIRECT_REPORT'])).toBe(
      'Peers and direct reports not shown',
    );
  });

  it('offers four orders, by name and by completion, and none by anything derived from an answer', () => {
    expect(ORDERS.map((order) => order.value)).toEqual([
      'displayName:asc',
      'displayName:desc',
      'completion:desc',
      'completion:asc',
    ]);
    expect(orderOf(DEFAULT_QUERY).label).toBe('Name, A to Z');
    expect(
      orderOf({ ...DEFAULT_QUERY, sort: 'completion', direction: 'desc' }).foot,
    ).toBe('most complete first');
  });
});
