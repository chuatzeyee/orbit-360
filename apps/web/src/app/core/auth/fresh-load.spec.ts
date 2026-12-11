import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { HERE } from '../tenant/here';
import { FRESH_LOAD, addressUnderBase } from './session.service';

describe('addressUnderBase', () => {
  it('keeps an address inside the folder the application is served from', () => {
    expect(addressUnderBase('/sign-in', 'https://example.org/orbit-360/')).toBe(
      'https://example.org/orbit-360/sign-in',
    );
  });

  it('leaves an address as it was when the application is served from the root', () => {
    expect(addressUnderBase('/sign-in', 'https://example.org/')).toBe(
      'https://example.org/sign-in',
    );
  });

  it('keeps the query of the address', () => {
    expect(
      addressUnderBase('/sign-in?from=reports', 'https://example.org/orbit-360/'),
    ).toBe('https://example.org/orbit-360/sign-in?from=reports');
  });
});

describe('addressUnderBase, given an address that would leave the application', () => {
  const base = 'https://example.org/orbit-360/';

  it.each([
    ['another site after two slashes', '//orbit360.invalid//https://host.example/login'],
    ['another site after many slashes', '////host.example/login'],
    ['another site by its scheme', 'https://host.example/login'],
    ['a script', 'javascript:alert(1)'],
    ['a script after two slashes', '//x//javascript:alert(1)'],
    ['a backslash', '/\\host.example/login'],
    ['a climb out of the folder', '/../other-site/page'],
    ['an encoded climb out of the folder', '/%2e%2e/other-site/page'],
  ])('answers with the application itself for %s', (_what, address) => {
    expect(addressUnderBase(address, base)).toBe(base);
  });

  it('always answers inside the origin and the folder', () => {
    for (const address of ['/a//b', '/a?next=https://host.example', '/a#//b']) {
      expect(addressUnderBase(address, base).startsWith(base)).toBe(true);
    }
  });
});

describe('FRESH_LOAD', () => {
  function setUp(routerBase = '/orbit-360/') {
    const assign = vi.fn();
    const reload = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: HERE,
          useValue: {
            place: { slug: null, routerBase },
            form: { kind: 'path' },
            addressOf: (_slug: string | null, path: string) => path,
          },
        },
        {
          provide: DOCUMENT,
          useValue: {
            baseURI: 'https://example.org/orbit-360/',
            location: { assign, reload },
          },
        },
      ],
    });
    return { freshLoad: TestBed.inject(FRESH_LOAD), assign, reload };
  }

  it('loads an address under the base address of the page', () => {
    const { freshLoad, assign, reload } = setUp();
    freshLoad('/sign-in');
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      'https://example.org/orbit-360/sign-in',
    );
    expect(reload).not.toHaveBeenCalled();
  });

  it('stays inside an organisation’s place: its pages are under its own address', () => {
    const { freshLoad, assign } = setUp('/orbit-360/o/northgate/');
    freshLoad('/sign-in');
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      'https://example.org/orbit-360/o/northgate/sign-in',
    );
  });

  it('loads this page again when no address is given', () => {
    const { freshLoad, assign, reload } = setUp();
    freshLoad();
    expect(reload).toHaveBeenCalledExactlyOnceWith();
    expect(assign).not.toHaveBeenCalled();
  });
});
