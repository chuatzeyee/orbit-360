// What a section's page draws: its questions in the order asked, each with the others'
// figure, the person's own on the same track, and a line a rater group. Every printed
// figure is the server's text; a group that is not shown keeps its line with the words
// "Not shown" and nothing else: no figure, no mark, no count. Which questions stand
// here, and which of their figures, is the template's choice, read from the layout: a
// figure the layout does not print has no text and no mark.
import type {
  ChoiceQuestionResults,
  FigureRowView,
  QuestionByQuestionBlockView,
  RateeReportDetail,
  RaterGroupType,
  RatingQuestionResults,
} from '@orbit360/contract';
import { scaleWords } from '../../../report-view/format-figure';
import { blockOf, groupText } from '../../../report-view/layout-find';
import {
  NOT_SHOWN,
  noResponse,
  notShownReason,
} from '../../../report-view/stand-ins/anonymity-words';
import {
  type AskedQuestion,
  othersIn,
  questionRowsIn,
  sectionsIn,
} from '../../scene/chosen';
import { categoryFigures, groupNameIn, shareOf } from '../../scene/figures';
import { SECTION_WORDS } from './section.words';

export interface GroupLine {
  readonly group: RaterGroupType;
  readonly label: string;
  readonly state: 'released' | 'withheld' | 'no-answer';
  /** The group's figure as the server's text; null where the server sent none. */
  readonly text: string | null;
  /** The words that stand in the figure's place; null where there is a figure. */
  readonly words: string | null;
  readonly at: number | null;
}

export interface RatingRow {
  readonly kind: 'rating';
  readonly id: string;
  readonly title: string;
  readonly text: string;
  /** The scale in words where the question is not on the report's main scale. */
  readonly scaleWords: string | null;
  readonly others: string | null;
  readonly othersAt: number | null;
  readonly selfAt: number | null;
  readonly lines: readonly GroupLine[];
}

export interface OptionTally {
  readonly group: RaterGroupType;
  readonly label: string;
  /** How many times the group chose the option: a whole number the server counted. */
  readonly count: number;
}

export interface ChoiceRow {
  readonly kind: 'choice';
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly options: readonly {
    readonly label: string;
    readonly tallies: readonly OptionTally[];
  }[];
  /** The groups with nothing to count for this question, each with its words. */
  readonly absent: readonly {
    readonly label: string;
    readonly words: string;
  }[];
}

export type SectionRow = RatingRow | ChoiceRow;

export interface SectionModel {
  readonly name: string;
  /** The others' figure of the section, as text; null where there is none. */
  readonly figure: string | null;
  readonly figureAt: number | null;
  readonly scaleWords: string | null;
  readonly count: string;
  readonly rows: readonly SectionRow[];
  /** More than five questions: the page sets them closer. */
  readonly dense: boolean;
  /** Why something on the page is not shown, each reason once. */
  readonly reasons: readonly string[];
  /** Whether any question carries the others' mark, and the person's own: the legend names each mark drawn. */
  readonly hasOthers: boolean;
  readonly hasSelf: boolean;
}

/** More questions than this and the page is dense. */
const DENSE_OVER = 5;

/** What a question's row prints, as the template set its block. */
interface Printed {
  readonly block: QuestionByQuestionBlockView | undefined;
  readonly row: FigureRowView | undefined;
}

function ratingRow(
  report: RateeReportDetail,
  question: RatingQuestionResults,
  { block, row }: Printed,
): RatingRow {
  const cells = block?.showGroupFigures ? question.cells : [];
  const lines = cells.flatMap((cell): readonly GroupLine[] => {
    const base = {
      group: cell.raterGroupType,
      label: groupNameIn(report, cell.raterGroupType),
    };
    if (cell.outcome === 'RELEASED') {
      const text = row ? groupText(row.groups, cell.raterGroupType) : null;
      // A group the row does not print has no line: neither a figure nor a mark.
      return text === null
        ? []
        : [
            {
              ...base,
              state: 'released',
              text,
              words: null,
              at: shareOf(cell.average, question.scale),
            },
          ];
    }
    return [
      {
        ...base,
        state: cell.outcome === 'WITHHELD' ? 'withheld' : 'no-answer',
        text: null,
        words: cell.outcome === 'WITHHELD' ? NOT_SHOWN : SECTION_WORDS.noRating,
        at: null,
      },
    ];
  });
  const others = question.others ? othersIn(block, row) : null;
  return {
    kind: 'rating',
    id: question.id,
    title: question.title,
    text: question.text,
    scaleWords: question.isOnMainScale ? null : scaleWords(question.scale),
    others,
    othersAt:
      others !== null && question.others
        ? shareOf(question.others.average, question.scale)
        : null,
    selfAt: lines.find((line) => line.group === 'SELF')?.at ?? null,
    lines,
  };
}

function choiceRow(
  report: RateeReportDetail,
  question: ChoiceQuestionResults,
): ChoiceRow {
  const name = (type: RaterGroupType): string => groupNameIn(report, type);
  return {
    kind: 'choice',
    id: question.id,
    title: question.title,
    text: question.text,
    options: question.options.map((option) => ({
      label: option.text,
      tallies: question.cells.flatMap((cell): readonly OptionTally[] =>
        cell.outcome === 'RELEASED'
          ? [
              {
                group: cell.raterGroupType,
                label: name(cell.raterGroupType),
                count:
                  cell.optionCounts.find(
                    (entry) => entry.optionId === option.id,
                  )?.count ?? 0,
              },
            ]
          : [],
      ),
    })),
    absent: question.cells.flatMap((cell) =>
      cell.outcome === 'RELEASED'
        ? []
        : [
            {
              label: name(cell.raterGroupType),
              words:
                cell.outcome === 'WITHHELD'
                  ? NOT_SHOWN
                  : SECTION_WORDS.noRating,
            },
          ],
    ),
  };
}

/** Why a cell of the section is not shown, in the product's own sentences, each once. */
function reasonsOf(
  report: RateeReportDetail,
  questions: readonly AskedQuestion[],
): readonly string[] {
  const said = new Set<string>();
  for (const question of questions) {
    for (const cell of question.cells) {
      if (cell.outcome === 'WITHHELD') {
        said.add(
          notShownReason(cell.raterGroupType, cell.reason, cell.minimum),
        );
      } else if (cell.outcome === 'NO_ANSWER') {
        const group = report.groups.find(
          (entry) => entry.raterGroupType === cell.raterGroupType,
        );
        if (group?.outcome === 'NO_RESPONSE') {
          said.add(noResponse(cell.raterGroupType));
        }
      }
    }
  }
  return [...said];
}

export function sectionModel(
  report: RateeReportDetail,
  subject: string | null,
): SectionModel {
  const section = sectionsIn(report).find((entry) => entry.subject === subject);
  const questions = section?.questions ?? [];
  const block = blockOf(report.layout, 'QUESTION_BY_QUESTION');
  const printed = questionRowsIn(report);
  // The section's own figure: the row that heads it where the template groups its questions, the category's otherwise.
  const figure = section?.row
    ? { text: othersIn(block, section.row), at: null }
    : categoryFigures(report).find((entry) => entry.name === section?.name);
  const rows = questions.map((question) =>
    question.type === 'RATING'
      ? ratingRow(report, question, { block, row: printed.get(question.id) })
      : choiceRow(report, question),
  );
  return {
    name: section?.name ?? '',
    figure: figure?.text ?? null,
    figureAt: figure?.at ?? null,
    scaleWords:
      figure?.text != null && report.combined
        ? scaleWords(report.combined.mainScale)
        : null,
    count: SECTION_WORDS.questions(rows.length),
    rows,
    dense: rows.length > DENSE_OVER,
    reasons: reasonsOf(report, questions),
    hasOthers: rows.some(
      (row) => row.kind === 'rating' && row.othersAt !== null,
    ),
    hasSelf: rows.some((row) => row.kind === 'rating' && row.selfAt !== null),
  };
}
