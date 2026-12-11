import {
  addressOf,
  addressPreview,
  placeOf,
  tenantFormOf,
  type TenantForm,
} from './tenant-address';

const PATH: TenantForm = { kind: 'path' };
const SUB: TenantForm = { kind: 'subdomain', baseDomain: 'orbit.example' };
const PAGES = 'https://host.example/orbit-360/';

const at = (address: string) => new URL(address);

describe('the place an address is in', () => {
  describe('in the path form', () => {
    it.each([
      // address, slug, router base
      ['https://host.example/orbit-360/', null, '/orbit-360/'],
      ['https://host.example/orbit-360/sign-in', null, '/orbit-360/'],
      ['https://host.example/orbit-360/o/acme/', 'acme', '/orbit-360/o/acme/'],
      ['https://host.example/orbit-360/o/acme', 'acme', '/orbit-360/o/acme/'],
      [
        'https://host.example/orbit-360/o/acme/admin/users?filter=x#top',
        'acme',
        '/orbit-360/o/acme/',
      ],
      ['https://host.example/orbit-360/o/north-works-2/survey', 'north-works-2', '/orbit-360/o/north-works-2/'],
      // Not the shape of a slug: the root place, where the router finds no such page.
      ['https://host.example/orbit-360/o/Acme/', null, '/orbit-360/'],
      ['https://host.example/orbit-360/o/ab/', null, '/orbit-360/'],
      ['https://host.example/orbit-360/o/ac--me/', null, '/orbit-360/'],
      ['https://host.example/orbit-360/o/ac.me/', null, '/orbit-360/'],
      ['https://host.example/orbit-360/o/%2e%2e/', null, '/orbit-360/'],
      ['https://host.example/orbit-360/o/', null, '/orbit-360/'],
      ['https://host.example/orbit-360/o', null, '/orbit-360/'],
      // `o` anywhere but first under the site is a page's own business.
      ['https://host.example/orbit-360/admin/o/acme/', null, '/orbit-360/'],
      // The host plays no part.
      ['https://acme.host.example/orbit-360/', null, '/orbit-360/'],
    ])('%s is in %j, routed under %s', (address, slug, routerBase) => {
      expect(placeOf(at(address), PAGES, PATH)).toEqual({ slug, routerBase });
    });

    it('reads the folder from the document base, whatever it is', () => {
      expect(placeOf(at('http://localhost:4200/o/acme/x'), 'http://localhost:4200/', PATH)).toEqual({
        slug: 'acme',
        routerBase: '/o/acme/',
      });
      expect(placeOf(at('http://localhost:4200/o/acme/x'), 'http://localhost:4200/index.html', PATH).routerBase).toBe('/o/acme/');
    });
  });

  describe('in the subdomain form', () => {
    it.each([
      ['https://orbit.example/', null],
      ['https://orbit.example/sign-in', null],
      ['https://acme.orbit.example/', 'acme'],
      ['https://acme.orbit.example/admin/users', 'acme'],
      ['https://ACME.orbit.example/', 'acme'],
      // The root's own name, a deeper name, a label that is no slug, another domain.
      ['https://www.orbit.example/', null],
      ['https://a.acme.orbit.example/', null],
      ['https://ab.orbit.example/', null],
      ['https://acme.orbit.example.evil.example/', null],
      ['https://evilorbit.example/', null],
      ['http://localhost:4200/', null],
      // A path that looks like the other form means nothing here.
      ['https://orbit.example/o/acme/', null],
    ])('%s is in %j', (address, slug) => {
      expect(placeOf(at(address), 'https://orbit.example/', SUB)).toEqual({
        slug,
        routerBase: '/',
      });
    });
  });
});

describe('the address of a place', () => {
  it('in the path form is under the site, on the host the page is on', () => {
    const here = at('https://host.example/orbit-360/o/acme/admin');
    expect(addressOf('fen-dale', '/admin/users', here, PAGES, PATH)).toBe(
      'https://host.example/orbit-360/o/fen-dale/admin/users',
    );
    expect(addressOf(null, '/organisations', here, PAGES, PATH)).toBe(
      'https://host.example/orbit-360/organisations',
    );
    expect(addressOf('acme', '/', here, PAGES, PATH)).toBe(
      'https://host.example/orbit-360/o/acme/',
    );
    expect(addressOf('acme', '/reports?x=1#y', here, PAGES, PATH)).toBe(
      'https://host.example/orbit-360/o/acme/reports?x=1#y',
    );
  });

  it('in the subdomain form is the organisation’s own host, from the apex and from another organisation alike', () => {
    for (const from of ['https://orbit.example/register', 'https://acme.orbit.example/x']) {
      const here = at(from);
      expect(addressOf('fen-dale', '/admin/users', here, 'https://x/', SUB)).toBe(
        'https://fen-dale.orbit.example/admin/users',
      );
      expect(addressOf(null, '/organisations', here, 'https://x/', SUB)).toBe(
        'https://orbit.example/organisations',
      );
    }
  });

  it('keeps the port of a local server, and falls back to the path form off the base domain', () => {
    expect(
      addressOf('acme', '/', at('http://orbit.example:8080/'), 'http://x/', SUB),
    ).toBe('http://acme.orbit.example:8080/');
    expect(
      addressOf('acme', '/', at('http://localhost:4200/'), 'http://localhost:4200/', SUB),
    ).toBe('http://localhost:4200/o/acme/');
  });

  it.each([
    'Acme',
    'ab',
    'a/b',
    '../x',
    'acme.evil.example',
    'acme@evil',
    '',
  ])('reads the slug %j, which is none, as the root place', (slug) => {
    const here = at('https://host.example/orbit-360/');
    expect(addressOf(slug, '/', here, PAGES, PATH)).toBe(PAGES);
    expect(addressOf(slug, '/', at('https://orbit.example/'), 'https://x/', SUB)).toBe(
      'https://orbit.example/',
    );
  });

  it.each([
    '//evil.example/x',
    '/\\evil.example',
    'https://evil.example/',
    'javascript:alert(1)',
    'admin',
    '/.//evil.example',
  ])('reads the path %j, which could leave the application, as its first page', (path) => {
    const here = at('https://host.example/orbit-360/');
    expect(addressOf('acme', path, here, PAGES, PATH)).toBe(
      'https://host.example/orbit-360/o/acme/',
    );
  });

  it('every address it writes is read back as the place it was written for', () => {
    const here = at('https://host.example/orbit-360/');
    const written = addressOf('fen-dale', '/admin/users', here, PAGES, PATH);
    expect(placeOf(at(written), PAGES, PATH).slug).toBe('fen-dale');
    const apex = at('https://orbit.example/');
    const sub = addressOf('fen-dale', '/admin/users', apex, 'https://orbit.example/', SUB);
    expect(placeOf(at(sub), 'https://orbit.example/', SUB).slug).toBe('fen-dale');
  });

  it('previews an address round whatever has been typed', () => {
    expect(addressPreview('ac', at('https://host.example/orbit-360/register'), PAGES, PATH)).toEqual({
      before: 'https://host.example/orbit-360/o/',
      slug: 'ac',
      after: '/',
    });
    expect(addressPreview('acme', at('https://orbit.example/register'), 'https://orbit.example/', SUB)).toEqual({
      before: 'https://',
      slug: 'acme',
      after: '.orbit.example/',
    });
  });
});

describe('the form a build was finished for', () => {
  const root = (attributes: Record<string, string>) => ({
    getAttribute: (name: string) => attributes[name] ?? null,
  });

  it('is the path form unless the root element says subdomain with a base domain that reads as a host', () => {
    expect(tenantFormOf(null)).toEqual({ kind: 'path' });
    expect(tenantFormOf(root({}))).toEqual({ kind: 'path' });
    expect(tenantFormOf(root({ 'data-tenant': 'path' }))).toEqual({ kind: 'path' });
    expect(tenantFormOf(root({ 'data-tenant': 'subdomain' }))).toEqual({ kind: 'path' });
    expect(
      tenantFormOf(root({ 'data-tenant': 'subdomain', 'data-base-domain': 'not a host' })),
    ).toEqual({ kind: 'path' });
    expect(
      tenantFormOf(root({ 'data-tenant': 'subdomain', 'data-base-domain': 'Orbit.Example' })),
    ).toEqual({ kind: 'subdomain', baseDomain: 'orbit.example' });
  });
});
