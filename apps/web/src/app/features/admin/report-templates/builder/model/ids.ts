import type { ReportDesign } from '@orbit360/contract';

/** Every id of a design: its pages' and its blocks'. */
export function idsOf(design: Pick<ReportDesign, 'pages'>): ReadonlySet<string> {
  return new Set(
    design.pages.flatMap((page) => [
      page.id,
      ...page.blocks.map((block) => block.id),
    ]),
  );
}

/**
 * Ids nobody has yet, as many as asked for: a word and a number with no
 * hyphen between them, so that none can be read as another's id with the
 * place a repeat adds (`section-2`).
 */
export function freshIds(
  design: Pick<ReportDesign, 'pages'>,
  word: 'page' | 'block',
  count = 1,
): readonly string[] {
  const taken = idsOf(design);
  const made: string[] = [];
  for (let n = 1; made.length < count; n += 1) {
    const id = `${word}${n}`;
    if (!taken.has(id)) made.push(id);
  }
  return made;
}
