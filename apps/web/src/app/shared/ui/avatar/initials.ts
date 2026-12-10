// Titles that are not part of a person's name for the purpose of initials.
const TITLE = /^(dr|mr|mrs|ms|mdm|prof)\.?$/i;

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function characters(part: string, count: number): string {
  return Array.from(graphemes.segment(part), (s) => s.segment)
    .slice(0, count)
    .join('');
}

/**
 * The two characters shown in an avatar: the first character of each of the first two
 * parts of the display name as recorded, or the first two characters of a name of one
 * part. A leading title is skipped. Characters are whole graphemes, so a name in
 * any script is handled alike.
 */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const named = parts.length > 1 && TITLE.test(parts[0]) ? parts.slice(1) : parts;
  const taken =
    named.length > 1
      ? characters(named[0], 1) + characters(named[1], 1)
      : characters(named[0] ?? '', 2);
  return taken.toUpperCase();
}
