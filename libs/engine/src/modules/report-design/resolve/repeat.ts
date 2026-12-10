import type { DesignPage, RepeatOver } from '@orbit360/contract';
import type { ReleasedReport } from '../calc/released-types';
import type { Subject } from '../calc/rows';

/**
 * What a repeat runs over, in order. Sections and rater groups are read
 * from the questionnaire's shape and the cycle's groups, so a page is there
 * whether or not its results are released. Questions with comments have a
 * page each only where the report holds a released comment at all; where it
 * holds none, there is no subject and the page says so once.
 */
export function subjectsOf(
  over: RepeatOver,
  released: ReleasedReport,
): readonly Subject[] {
  if (released.nothingShown) return [];
  switch (over) {
    case 'SECTION':
      return released.sections
        .filter(({ key }) =>
          released.questions.some((each) => each.section === key),
        )
        .map(({ key }) => ({ over, key }));
    case 'QUESTION_WITH_COMMENTS': {
      const asked = released.comments.filter(({ cells }) => cells.length > 0);
      const any = asked.some(({ cells }) =>
        cells.some(({ cell }) => cell.outcome === 'RELEASED'),
      );
      return any ? asked.map(({ id }) => ({ over, key: id })) : [];
    }
    case 'RATER_GROUP':
      return released.groups.map(({ raterGroupType }) => ({
        over,
        key: raterGroupType,
      }));
  }
}

/** One page of a design as it will be drawn: at a subject, or with none. */
export interface PageInstance {
  readonly page: DesignPage;
  /** The page's key in the address. */
  readonly key: string;
  readonly subject: Subject | null;
  /** Its place among the pages of its repeat, from 0; 0 for a page that does not repeat. */
  readonly turn: number;
  /** The repeat it stands for with nothing to repeat over; `null` otherwise. */
  readonly noSubjectOf: RepeatOver | null;
}

/** Whether a page is in the report at all, by what the report has to show. */
function isShown(page: DesignPage, released: ReleasedReport): boolean {
  switch (page.showWhen) {
    case 'ALWAYS':
      return true;
    case 'HAS_RATINGS':
      return !released.nothingShown && released.overall !== null;
    case 'HAS_COMMENTS':
      return (
        !released.nothingShown &&
        released.comments.some(({ cells }) => cells.length > 0)
      );
  }
}

/**
 * The pages of a design in order, each repeat run out over its subjects.
 * A repeated page's key is its id and its place from 1 (`section-2`); the
 * one page that says there is nothing is `<id>-none`. Where the report has
 * nothing it may show, a repeating page is left out whatever its rule.
 */
export function pageInstancesOf(
  pages: readonly DesignPage[],
  released: ReleasedReport,
): readonly PageInstance[] {
  return pages.flatMap((page): PageInstance[] => {
    if (!isShown(page, released)) return [];
    if (page.repeat === null) {
      return [
        { page, key: page.id, subject: null, turn: 0, noSubjectOf: null },
      ];
    }
    const subjects = subjectsOf(page.repeat.over, released);
    if (subjects.length === 0) {
      return page.repeat.whenNone === 'ONE_PAGE_SAYING_SO' &&
        !released.nothingShown
        ? [
            {
              page,
              key: `${page.id}-none`,
              subject: null,
              turn: 0,
              noSubjectOf: page.repeat.over,
            },
          ]
        : [];
    }
    return subjects.map((subject, turn) => ({
      page,
      key: `${page.id}-${turn + 1}`,
      subject,
      turn,
      noSubjectOf: null,
    }));
  });
}
