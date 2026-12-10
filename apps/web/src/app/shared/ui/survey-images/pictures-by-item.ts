import type { SurveyImageForRater } from '@orbit360/contract';

/**
 * A survey's pictures found by the item they belong to. A section
 * and a question are named by their permanent identifier, which is what a
 * picture is attached to, so a lookup made once from the list an
 * opened form or the preview is given serves every version that holds the item.
 */
export interface PicturesByItem {
  /** The pictures of a section, in their order; none where it has none. */
  readonly ofSection: (sectionId: string) => readonly SurveyImageForRater[];
  /** The pictures of a question, in their order; none where it has none. */
  readonly ofQuestion: (questionId: string) => readonly SurveyImageForRater[];
}

const NONE: readonly SurveyImageForRater[] = Object.freeze([]);

/** The lookup for a survey without pictures. */
export const NO_PICTURES: PicturesByItem = Object.freeze({
  ofSection: () => NONE,
  ofQuestion: () => NONE,
});

/**
 * Groups a survey's pictures by section and by question, each item's in the
 * order of its positions. The list given is not
 * changed.
 */
export function picturesByItem(
  images: readonly SurveyImageForRater[],
): PicturesByItem {
  if (images.length === 0) {
    return NO_PICTURES;
  }
  const sections = groupOf(
    images.filter((image) => image.target.kind === 'SECTION'),
  );
  const questions = groupOf(
    images.filter((image) => image.target.kind === 'QUESTION'),
  );
  return Object.freeze({
    ofSection: (sectionId: string) => sections.get(sectionId) ?? NONE,
    ofQuestion: (questionId: string) => questions.get(questionId) ?? NONE,
  });
}

/** The pictures of one kind of item, by the item's identifier, each item's sorted by position. */
function groupOf(
  images: readonly SurveyImageForRater[],
): ReadonlyMap<string, readonly SurveyImageForRater[]> {
  const byPosition = [...images].sort((a, b) => a.position - b.position);
  return byPosition.reduce((found, image) => {
    const id: string = image.target.id;
    return new Map(found).set(id, [...(found.get(id) ?? []), image]);
  }, new Map<string, readonly SurveyImageForRater[]>());
}
