import type {
  ChoiceQuestionResults,
  QuestionResults,
  RatingQuestionResults,
  ReportGroup,
  TextQuestionResults,
} from '@orbit360/contract';
import {
  commentCountsOf,
  commentsLeftOut,
} from '../../reporting/report/template/layout-comments';
import {
  anonymityAccountLines,
  type ReportWords,
} from '../../reporting/report/template/layout-labels';
import {
  neededWords,
  withheldExplanation,
  withheldHeading,
} from '../../reporting/report/template/layout-words';
import type {
  Marker,
  ReleasedChoice,
  ReleasedComments,
  ReleasedGroup,
  ReleasedPeople,
  ReleasedScaleValue,
  ReportForDesign,
} from './released-types';

/**
 * The second half of the one reader (released.ts): the parts of a report
 * that are not figures of a set. Counts of a choice question, comments by
 * group, who responded, the spread of ratings, and the report's own fixed
 * sentences about its groups. Each gives a released value or a marker and
 * nothing else.
 */

const NO_ANSWER: Marker = { outcome: 'NO_ANSWER' };

export function choiceOf(
  question: ChoiceQuestionResults,
  sectionOf: (question: { id: string; category: string }) => string | null,
): ReleasedChoice {
  return {
    kind: 'CHOICE',
    key: question.id,
    name: question.title,
    detail: question.text,
    section: sectionOf(question),
    options: question.options.map((option) => ({
      label: option.text,
      tallies: question.cells.map((cell) => ({
        raterGroupType: cell.raterGroupType,
        count:
          cell.outcome === 'RELEASED'
            ? {
                outcome: 'RELEASED' as const,
                count:
                  cell.optionCounts.find(
                    ({ optionId }) => optionId === option.id,
                  )?.count ?? 0,
                total: cell.answerCount,
              }
            : cell.outcome === 'WITHHELD'
              ? { outcome: 'WITHHELD' as const, minimum: cell.minimum }
              : NO_ANSWER,
      })),
    })),
  };
}

export function commentsOf(question: TextQuestionResults): ReleasedComments {
  return {
    id: question.id,
    title: question.title,
    text: question.text,
    section: question.category,
    cells: question.cells.map((cell) => ({
      raterGroupType: cell.raterGroupType,
      cell:
        cell.outcome === 'RELEASED'
          ? { outcome: 'RELEASED' as const, comments: cell.comments }
          : cell.outcome === 'WITHHELD'
            ? { outcome: 'WITHHELD' as const, minimum: cell.minimum }
            : NO_ANSWER,
    })),
  };
}

export function groupOf(group: ReportGroup): ReleasedGroup {
  const anonymous =
    group.raterGroupType === 'PEER' || group.raterGroupType === 'DIRECT_REPORT';
  if (group.outcome === 'WITHHELD') {
    return {
      raterGroupType: group.raterGroupType,
      anonymous,
      state: { outcome: 'WITHHELD', minimum: group.minimum },
    };
  }
  if (group.outcome === 'NO_RESPONSE') {
    return {
      raterGroupType: group.raterGroupType,
      anonymous,
      state: { outcome: 'NO_RESPONSE' },
    };
  }
  return {
    raterGroupType: group.raterGroupType,
    anonymous,
    state: {
      outcome: 'SHOWN',
      responseCount: group.responseCount,
      // Only an identified group has a rater to name.
      by: 'rater' in group ? group.rater.displayName : null,
    },
  };
}

/** One group's ratings at each value of the scale, over the released cells of the overall figure's questions. */
export function spreadOf(
  report: ReportForDesign,
  inOverall: readonly RatingQuestionResults[],
  absent: Marker,
): readonly ReleasedScaleValue[] {
  const overall = report.combined?.overall;
  if (!overall || !report.combined) return [];
  const { min, max, step } = report.combined.mainScale;
  const values: number[] = [];
  for (let value = min; value <= max; value += step) values.push(value);
  const total = overall.others?.ratingCount ?? 0;
  return values.map((value) => ({
    value,
    others:
      overall.others === null
        ? absent
        : {
            outcome: 'RELEASED' as const,
            count:
              overall.spread.find((each) => each.value === value)?.count ?? 0,
            total,
          },
    members: overall.groups.map((figure) => {
      if (figure.outcome !== 'RELEASED') {
        return {
          raterGroupType: figure.raterGroupType,
          count:
            figure.outcome === 'WITHHELD'
              ? { outcome: 'WITHHELD' as const, minimum: figure.minimum }
              : NO_ANSWER,
        };
      }
      const counts = inOverall.flatMap(({ cells }) =>
        cells.flatMap((cell) =>
          cell.raterGroupType === figure.raterGroupType &&
          cell.outcome === 'RELEASED'
            ? cell.distribution
            : [],
        ),
      );
      const all = counts.reduce((sum, each) => sum + each.count, 0);
      return {
        raterGroupType: figure.raterGroupType,
        count:
          all === 0
            ? NO_ANSWER
            : {
                outcome: 'RELEASED' as const,
                count: counts
                  .filter((each) => each.value === value)
                  .reduce((sum, each) => sum + each.count, 0),
                total: all,
              },
      };
    }),
  }));
}

/**
 * The ratings of one section at each value of its scale, over the RELEASED
 * cells of its questions and nothing else: a group with a cell held back
 * has a marker, and the others are the sum of what is released of the
 * groups among them. The scale is the main one where the section has a
 * question on it, else the one its questions share; with none shared there
 * is no tally to draw.
 */
export function sectionSpreadOf(
  inSection: readonly RatingQuestionResults[],
  groups: readonly ReportGroup[],
  othersGroups: readonly string[],
  absent: Marker,
): readonly ReleasedScaleValue[] {
  const onMain = inSection.filter(({ isOnMainScale }) => isOnMainScale);
  const asked = onMain.length > 0 ? onMain : inSection;
  const [first] = asked;
  if (
    first === undefined ||
    asked.some(
      ({ scale }) =>
        scale.min !== first.scale.min ||
        scale.max !== first.scale.max ||
        scale.step !== first.scale.step,
    )
  ) {
    return [];
  }
  const members = groups.map(({ raterGroupType }) => {
    const cells = asked.flatMap((question) =>
      question.cells.filter((cell) => cell.raterGroupType === raterGroupType),
    );
    const held = cells.find((cell) => cell.outcome === 'WITHHELD');
    const counts = cells.flatMap((cell) =>
      cell.outcome === 'RELEASED' ? cell.distribution : [],
    );
    return {
      raterGroupType,
      held: held?.outcome === 'WITHHELD' ? held.minimum : null,
      counts,
      all: counts.reduce((sum, each) => sum + each.count, 0),
    };
  });
  const at = (
    counts: readonly { value: number; count: number }[],
    value: number,
  ) =>
    counts
      .filter((each) => each.value === value)
      .reduce((sum, each) => sum + each.count, 0);
  const others = members.filter(
    ({ raterGroupType, held }) =>
      held === null && othersGroups.includes(raterGroupType),
  );
  const total = others.reduce((sum, { all }) => sum + all, 0);
  const values: number[] = [];
  const { min, max, step } = first.scale;
  for (let value = min; value <= max; value += step) values.push(value);
  return values.map((value) => ({
    value,
    others:
      total === 0
        ? absent
        : {
            outcome: 'RELEASED' as const,
            count: others.reduce(
              (sum, { counts }) => sum + at(counts, value),
              0,
            ),
            total,
          },
    members: members.map(({ raterGroupType, held, counts, all }) => ({
      raterGroupType,
      count:
        held !== null
          ? { outcome: 'WITHHELD' as const, minimum: held }
          : all === 0
            ? NO_ANSWER
            : {
                outcome: 'RELEASED' as const,
                count: at(counts, value),
                total: all,
              },
    })),
  }));
}

/** Who responded and how anonymity works, in the report's own fixed sentences, and each shown group's released comments. */
export function peopleOf(
  groups: readonly ReportGroup[],
  questions: readonly QuestionResults[],
  words: ReportWords,
): ReleasedPeople {
  const withheld = groups.filter(
    (group): group is Extract<ReportGroup, { outcome: 'WITHHELD' }> =>
      group.outcome === 'WITHHELD',
  );
  return {
    account: anonymityAccountLines(groups, words),
    notice:
      withheld.length === 0
        ? null
        : {
            heading: withheldHeading(withheld, words),
            explanation: withheldExplanation(withheld, words),
            needed: neededWords(withheld),
          },
    // Counted over the comments the report holds, and only for a group whose every comment cell is released.
    commentCounts: commentCountsOf(groups, questions, () => true),
    leftOut: (chosen) => commentsLeftOut(groups, { groups: chosen }, words),
  };
}
