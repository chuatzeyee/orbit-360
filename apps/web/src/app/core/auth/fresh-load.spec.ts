import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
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

describe('FRESH_LOAD', () => {
  function setUp() {
    const assign = vi.fn();
    const reload = vi.fn();
    TestBed.configureTestingModule({
      providers: [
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

  it('loads this page again when no address is given', () => {
    const { freshLoad, assign, reload } = setUp();
    freshLoad();
    expect(reload).toHaveBeenCalledExactlyOnceWith();
    expect(assign).not.toHaveBeenCalled();
  });
});
