import {
  SLUG_MAX,
  SLUG_MIN,
  isReservedSlug,
  isSlug,
  type SlugRefusal,
} from '@orbit360/contract';

/**
 * Why a slug cannot be an organisation's address, as far as its own text
 * says: its shape, or a reserved word or a look-alike of one. `null` where neither stands against
 * it; whether another organisation has it is the database's to say.
 */
export function checkSlug(slug: string): Exclude<SlugRefusal, 'TAKEN'> | null {
  if (!isSlug(slug)) {
    return 'SHAPE';
  }
  return isReservedSlug(slug) ? 'RESERVED' : null;
}

/** Letters with their accents taken off, so a name in any Latin spelling suggests a readable address. */
function plain(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

/**
 * An address to suggest for an organisation's name: its letters and digits
 * in lower case, everything else a single hyphen, cut to the longest a slug
 * may be. Empty where the name gives too little to make one, or only a
 * reserved word: the person then writes their own.
 */
export function suggestSlug(name: string): string {
  const slug = plain(name)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/, '');
  return slug.length >= SLUG_MIN && checkSlug(slug) === null ? slug : '';
}
