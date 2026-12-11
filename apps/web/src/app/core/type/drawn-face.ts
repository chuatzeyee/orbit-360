// Which family of a list the document can draw, for a wait on its file.

/** The families of a list, without their quotation marks. */
const names = (families: string): string[] =>
  families
    .split(',')
    .map((name) => name.trim().replace(/^["']|["']$/g, ''))
    .filter((name) => name !== '');

/**
 * The first family of a CSS list that the document declares a face for, quoted for a
 * `font` shorthand; the whole list where none is declared (a face of the device). A
 * wait on a list would fetch every family in it: a build that carries the licensed
 * serif never fetches the fallback behind it, and a build without it waits for the
 * fallback, which is what it draws.
 */
export function drawnFace(fonts: FontFaceSet, families: string): string {
  if (typeof fonts.forEach !== 'function') {
    return families;
  }
  const declared = new Set<string>();
  fonts.forEach((face) =>
    declared.add(face.family.replace(/^["']|["']$/g, '').toLowerCase()),
  );
  const found = names(families).find((name) =>
    declared.has(name.toLowerCase()),
  );
  return found ? `'${found}'` : families;
}
