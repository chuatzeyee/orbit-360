/**
 * How long a name set in a display role is (a cycle's name, which may run to 500
 * characters), so that a phone can size it to read in at most two lines. A long name
 * steps down one display size; the longest is also held to two lines, with the whole
 * name given in its title and read in full by assistive technology.
 */
export type NameLength = 'short' | 'long' | 'longest';

/** Past this many characters a name no longer fits one phone line at headline size. */
export const LONG_NAME = 20;
/** Past this many characters even the smaller size may need more than two lines. */
export const LONGEST_NAME = 48;

export function nameLength(name: string): NameLength {
  const length = name.trim().length;
  if (length > LONGEST_NAME) {
    return 'longest';
  }
  return length > LONG_NAME ? 'long' : 'short';
}
