import { RESERVED_SLUGS, SLUG_MAX, isSlug } from '@orbit360/contract';
import { checkSlug, suggestSlug } from './slug';

describe('an organisation’s address', () => {
  it.each([
    ['acme', null],
    ['a-b', null],
    ['north-works-2', null],
    ['a'.repeat(32), null],
    ['ab', 'SHAPE'],
    ['a'.repeat(33), 'SHAPE'],
    ['Acme', 'SHAPE'],
    ['-acme', 'SHAPE'],
    ['acme-', 'SHAPE'],
    ['ac--me', 'SHAPE'],
    ['ac.me', 'SHAPE'],
    ['ac me', 'SHAPE'],
    ['ac/me', 'SHAPE'],
    ['cafés', 'SHAPE'],
    ['', 'SHAPE'],
    ['www', 'RESERVED'],
    ['sign-in', 'RESERVED'],
    // Look-alikes of a reserved word, and of Orbit's own name.
    ['log-in', 'RESERVED'],
    ['adm1n', 'RESERVED'],
    ['www2', 'RESERVED'],
    ['api1', 'RESERVED'],
    ['adrnin', 'RESERVED'],
    ['0rbit', 'RESERVED'],
    ['orb1t-support', 'RESERVED'],
    ['orbit-360', 'RESERVED'],
    ['my-orbit', 'RESERVED'],
    ['webmail', 'RESERVED'],
    ['mta-sts', 'RESERVED'],
    ['google', 'RESERVED'],
    // A digit after a hyphen is a name of its own.
    ['test-2026', null],
  ])('reads %j as %j', (slug, refusal) => {
    expect(checkSlug(slug)).toBe(refusal);
  });

  it('refuses every reserved word that has the shape of a slug, and each reserved word is lower case', () => {
    for (const word of RESERVED_SLUGS) {
      expect(word).toBe(word.toLowerCase());
      expect(checkSlug(word)).toBe(isSlug(word) ? 'RESERVED' : 'SHAPE');
    }
  });

  it.each([
    ['Northgate Works', 'northgate-works'],
    ['  Fen & Dale Ltd.  ', 'fen-and-dale-ltd'],
    ['Café Röste', 'cafe-roste'],
    ['A', ''],
    ['!!!', ''],
    ['Admin', ''],
    ['Help', ''],
  ])('suggests for %j the address %j', (name, slug) => {
    expect(suggestSlug(name)).toBe(slug);
  });

  it('never suggests an address longer than a slug may be, nor one ending in a hyphen', () => {
    const slug = suggestSlug(`${'abcdefgh '.repeat(3)}abcd efghij klm`);
    expect(slug.length).toBeLessThanOrEqual(SLUG_MAX);
    expect(checkSlug(slug)).toBeNull();
  });
});
