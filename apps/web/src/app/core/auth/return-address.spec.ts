import { returnAddress } from './return-address';

describe('returnAddress', () => {
  it('keeps an address of the product, with its query', () => {
    expect(returnAddress('/admin/cycles?page=2')).toBe('/admin/cycles?page=2');
    expect(returnAddress('/survey/a-1/fill#q-3')).toBe('/survey/a-1/fill#q-3');
  });

  it.each([
    ['another site, by its scheme', 'https://host.example/admin'],
    ['another site, by two slashes', '//host.example/admin'],
    ['another site, by a backslash', '/\\host.example/admin'],
    ['another site, behind a tab the browser would drop', '/\t/host.example'],
    ['a script', 'javascript:alert(1)'],
    ['an address that does not begin at the root', 'admin/cycles'],
    ['the sign-in page', '/sign-in'],
    [
      'the sign-in page with a return address of its own',
      '/sign-in?returnTo=%2Fadmin',
    ],
    ['nothing', ''],
  ])('refuses %s', (_what, asked) => {
    expect(returnAddress(asked)).toBeNull();
  });

  it('refuses an address that was never given', () => {
    expect(returnAddress(null)).toBeNull();
    expect(returnAddress(undefined)).toBeNull();
  });
});
