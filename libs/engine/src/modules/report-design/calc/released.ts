import {
  exactFraction,
  fractionFromWire,
  type DesignData,
  type GroupFigure,
  type OthersAverage,
  type RaterGroupType,
  type RatingQuestionResults,
  type ReportGroup,
} from '@orbit360/contract';
import { absentOthersView } from '../../reporting/report/template/layout-figures';
import { reportWordsOf } from '../../reporting/report/template/layout-labels';
import { competenciesOf } from '../../reporting/report/template/layout-membership';
import {
  nothingToShow,
  overallSentences,
  templateLine,
} from '../../reporting/report/template/layout-words';
import {
  groupFractionOf,
  type SetQuestion,
} from '../../reporting/report/template/set-figures';

/**
 * THE ONE READER. This is the only file of the design module that reads a
 * report's `questions`, `combined` and `groups`. What it returns is, for
 * every place a result could stand, either a released value or a marker;
 * every calculation, every merge field and every block is worked out from
 * this and from nothing else. A marker has no place for a figure, a count
 * or a comment, so nothing downstream can print what is withheld, whatever
 * a design asks for.
 *
 * It takes the report as delivered (`buildReport`'s output: stored results
 * already withheld, then the template's own minimum), never stored results
 * or answers.
 */

import {
  choiceOf,
  commentsOf,
  groupOf,
  peopleOf,
  sectionSpreadOf,
  spreadOf,
} from './released-cells';
import type {
  Marker,
  ReleasedChoice,
  ReleasedFigure,
  ReleasedMember,
  ReleasedReport,
  ReleasedSet,
  ReportForDesign,
} from './released-types';

export type * from './released-types';

// ─── Reading ────────────────────────────────────────────────────────────────

const NO_ANSWER: Marker = { outcome: 'NO_ANSWER' };

/** The minimum that explains a withheld figure of others: the one every anonymous group among them has, or none. */
function othersMinimum(
  groups: readonly ReportGroup[],
  othersGroups: readonly RaterGroupType[],
): number | null {
  const minimums = new Set(
    groups.flatMap((group) =>
      'minimum' in group && othersGroups.includes(group.raterGroupType)
        ? [group.minimum]
        : [],
    ),
  );
  return minimums.size === 1 ? [...minimums][0] : null;
}

function othersOf(
  others: OthersAverage | null,
  absent: Marker,
): ReleasedFigure {
  return others === null
    ? absent
    : {
        outcome: 'RELEASED',
        exact: fractionFromWire(others.basis.exact),
        count: others.ratingCount,
      };
}

interface Reading {
  readonly data: DesignData;
  readonly groups: readonly ReportGroup[];
  readonly absent: Marker;
  readonly labels: ReadonlyMap<string, string>;
  readonly sectionOf: (question: {
    id: string;
    category: string;
  }) => string | null;
}

function memberOfSet(
  figure: GroupFigure,
  questions: readonly SetQuestion[],
  reading: Reading,
): ReleasedMember {
  const { raterGroupType } = figure;
  if (figure.outcome === 'WITHHELD') {
    return {
      raterGroupType,
      figure: { outcome: 'WITHHELD', minimum: figure.minimum },
    };
  }
  if (figure.outcome === 'NO_ANSWER') {
    return { raterGroupType, figure: NO_ANSWER };
  }
  const exact = groupFractionOf(
    questions,
    raterGroupType,
    reading.data.scoring.withinCompetency,
  );
  return {
    raterGroupType,
    figure:
      exact === null
        ? NO_ANSWER
        : { outcome: 'RELEASED', exact, count: figure.ratingCount },
  };
}

function questionSet(
  question: RatingQuestionResults,
  reading: Reading,
): ReleasedSet {
  return {
    kind: 'QUESTION',
    key: question.id,
    name: reading.labels.get(question.id) ?? question.title,
    detail: question.text,
    section: reading.sectionOf(question),
    scale: question.scale,
    questionCount: 1,
    others: othersOf(question.others, reading.absent),
    members: question.cells.map((cell): ReleasedMember => {
      if (cell.outcome === 'WITHHELD') {
        return {
          raterGroupType: cell.raterGroupType,
          figure: { outcome: 'WITHHELD', minimum: cell.minimum },
        };
      }
      if (cell.outcome === 'NO_ANSWER') {
        return { raterGroupType: cell.raterGroupType, figure: NO_ANSWER };
      }
      const sum = cell.distribution.reduce(
        (total, { value, count }) => total + value * count,
        0,
      );
      const count = cell.distribution.reduce(
        (total, each) => total + each.count,
        0,
      );
      return {
        raterGroupType: cell.raterGroupType,
        figure:
          count === 0
            ? NO_ANSWER
            : { outcome: 'RELEASED', exact: exactFraction(sum, count), count },
      };
    }),
  };
}

const asSet = (
  questions: readonly RatingQuestionResults[],
): readonly SetQuestion[] =>
  questions.map(({ id, cells }) => ({ id, cells, weight: 1 }));

/** A delivered report as released values and markers, under the data settings of the design it is drawn with. */
export function releasedOf(
  report: ReportForDesign,
  data: DesignData,
): ReleasedReport {
  const { groups, combined, questions } = report;
  const rating = questions.filter(
    (question): question is RatingQuestionResults => question.type === 'RATING',
  );
  const competencies = competenciesOf(data, rating);
  const own = data.scoring.competencies !== null;
  const inCompetency = new Set(
    competencies.flatMap(({ questionIds }) => questionIds),
  );
  const absentView = absentOthersView(groups, data.scoring.othersGroups);
  const absent: Marker =
    absentView.outcome === 'WITHHELD'
      ? {
          outcome: 'WITHHELD',
          minimum: othersMinimum(groups, data.scoring.othersGroups),
        }
      : NO_ANSWER;
  const reading: Reading = {
    data,
    groups,
    absent,
    labels: new Map(
      data.shortLabels.map(({ questionId, label }) => [
        questionId as string,
        label,
      ]),
    ),
    sectionOf: (question) =>
      own
        ? (competencies.find(({ questionIds }) =>
            questionIds.includes(question.id),
          )?.key ?? null)
        : question.category,
  };
  const inOverall = rating.filter(
    (question) =>
      question.isOnMainScale && (!own || inCompetency.has(question.id)),
  );
  const noMembers = groups.map(({ raterGroupType }) => ({
    raterGroupType,
    figure: NO_ANSWER,
  }));
  const sectionKeys = own
    ? competencies.map(({ key }) => key)
    : [
        ...new Set(
          questions
            .filter(({ type }) => type !== 'TEXT')
            .map(({ category }) => category),
        ),
      ];
  const sections = sectionKeys.map((key): ReleasedSet => {
    // A section with no question on the main scale has no figure on it,
    // whoever answered: that is no rating, never a result held back.
    const found = combined?.categories.find(({ category }) => category === key);
    const figures = found && found.questionCount > 0 ? found : undefined;
    const member = competencies.find((each) => each.key === key);
    const inSet = asSet(
      rating.filter(
        ({ id, isOnMainScale }) =>
          isOnMainScale && member?.questionIds.includes(id),
      ),
    );
    return {
      kind: 'SECTION',
      key,
      name: member?.name ?? key,
      detail: null,
      section: null,
      scale: figures && combined ? combined.mainScale : null,
      questionCount: figures?.questionCount ?? 0,
      others: figures ? othersOf(figures.others, absent) : NO_ANSWER,
      members: figures
        ? figures.groups.map((figure) => memberOfSet(figure, inSet, reading))
        : noMembers,
    };
  });
  return {
    facts: {
      rateeName: report.ratee.displayName,
      jobTitle: report.ratee.jobTitle,
      unit: report.ratee.unit,
      unitLevel: report.ratee.unitLevel,
      runName: report.cycle.name,
      closedAt: report.cycle.closedAt,
      reportLine: templateLine(report.template),
      copyrightLine: report.template.copyrightLine,
      nothingToShow: nothingToShow(report.ratee.displayName),
    },
    places: data.display.decimalPlaces,
    words: reportWordsOf(data.labels),
    gap: data.gap,
    bands: { bandSets: data.bandSets, bandSchemes: data.bandSchemes },
    groups: groups.map(groupOf),
    people: peopleOf(groups, questions, reportWordsOf(data.labels)),
    nothingShown: groups.every((group) => group.outcome !== 'SHOWN'),
    mainScale: combined?.mainScale ?? null,
    overall: combined
      ? {
          kind: 'OVERALL',
          key: 'OVERALL',
          name: 'Overall',
          detail: null,
          section: null,
          scale: combined.mainScale,
          questionCount: combined.overall.questionCount,
          others: othersOf(combined.overall.others, absent),
          members: combined.overall.groups.map((figure) =>
            memberOfSet(figure, asSet(inOverall), reading),
          ),
        }
      : null,
    overallSentences: (selfText) =>
      overallSentences(
        combined?.overall ?? null,
        groups,
        selfText,
        reportWordsOf(data.labels),
      ),
    sections,
    questions: questions.flatMap(
      (question): (ReleasedSet | ReleasedChoice)[] =>
        question.type === 'RATING'
          ? [questionSet(question, reading)]
          : question.type === 'MCQ'
            ? [choiceOf(question, reading.sectionOf)]
            : [],
    ),
    comments: questions.flatMap((question) =>
      question.type === 'TEXT' ? [commentsOf(question)] : [],
    ),
    spread: spreadOf(report, inOverall, absent),
    sectionSpreads: new Map(
      sectionKeys.map((key) => [
        key,
        sectionSpreadOf(
          rating.filter((question) => reading.sectionOf(question) === key),
          groups,
          data.scoring.othersGroups,
          absent,
        ),
      ]),
    ),
  };
}
