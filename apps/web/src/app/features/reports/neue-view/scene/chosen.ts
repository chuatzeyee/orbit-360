// What the template of a report chose to show, read from its layout: which questions
// stand on a section page and under which heading, which comment questions have a page,
// and which figures a question's row prints. A scene asks here and never the list of
// questions alone, so a question, a comment or a figure the template leaves out is on
// no page of Neue, as it is on no block of the web report.
import type {
  ChoiceQuestionResults,
  FigureRowView,
  QuestionByQuestionBlockView,
  RateeReportDetail,
  RatingQuestionResults,
  TextQuestionResults,
} from '@orbit360/contract';
import { blockOf } from '../../report-view/layout-find';

export type AskedQuestion = RatingQuestionResults | ChoiceQuestionResults;

export interface ChosenSection {
  /** What the deck keeps of the section: its category, or the key of its row where the template groups its questions. */
  readonly subject: string;
  readonly name: string;
  readonly questions: readonly AskedQuestion[];
  /** The row of the layout that heads the section where the template groups its questions; null otherwise. */
  readonly row: FigureRowView | null;
}

/** The rows that head questions in a grouped block: a map's rows stand for the map. */
const headsOf = (rows: readonly FigureRowView[]): readonly FigureRowView[] =>
  rows.flatMap((row) => (row.itemKind === 'MAP' ? row.children : [row]));

/** The row of every question the block of questions lists, by the question's identifier. */
export function questionRowsIn(
  report: RateeReportDetail,
): ReadonlyMap<string, FigureRowView> {
  const block = blockOf(report.layout, 'QUESTION_BY_QUESTION');
  if (!block) {
    return new Map();
  }
  const rows = block.grouped
    ? headsOf(block.rows).flatMap((row) => row.children)
    : block.rows;
  return new Map(rows.map((row) => [row.key, row]));
}

function grouped(
  block: QuestionByQuestionBlockView,
  byId: ReadonlyMap<string, AskedQuestion>,
): readonly ChosenSection[] {
  return headsOf(block.rows).map((row) => ({
    subject: row.key,
    name: row.name,
    questions: row.children.flatMap((child) => {
      const question = byId.get(child.key);
      return question ? [question] : [];
    }),
    row,
  }));
}

/** The sections that have a page, each with its questions, as the block of questions lists them; none where the layout has no such block. */
export function sectionsIn(
  report: RateeReportDetail,
): readonly ChosenSection[] {
  const block = blockOf(report.layout, 'QUESTION_BY_QUESTION');
  if (!block) {
    return [];
  }
  const byId = new Map<string, AskedQuestion>(
    report.questions.flatMap((question) =>
      question.type === 'TEXT' ? [] : [[question.id, question] as const],
    ),
  );
  const sections = block.grouped
    ? grouped(block, byId)
    : (() => {
        const found = new Map<string, AskedQuestion[]>();
        for (const id of block.questionIds) {
          const question = byId.get(id);
          if (question) {
            found.set(question.category, [
              ...(found.get(question.category) ?? []),
              question,
            ]);
          }
        }
        return [...found].map(
          ([category, questions]): ChosenSection => ({
            subject: category,
            name: category,
            questions,
            row: null,
          }),
        );
      })();
  return sections.filter((section) => section.questions.length > 0);
}

/** The comment questions that have a page: those the block of comments lists, in its order; none where the layout has no such block. */
export function commentQuestionsIn(
  report: RateeReportDetail,
): readonly TextQuestionResults[] {
  const block = blockOf(report.layout, 'COMMENTS');
  if (!block) {
    return [];
  }
  return (block.questionIds as readonly string[]).flatMap((id) => {
    const question = report.questions.find((entry) => entry.id === id);
    return question?.type === 'TEXT' ? [question] : [];
  });
}

/** The others' figure of a row as its block prints it: the text sent, where the block shows the figure; null otherwise. */
export function othersIn(
  block: QuestionByQuestionBlockView | undefined,
  row: FigureRowView | undefined,
): string | null {
  if (!block || row?.others.outcome !== 'RELEASED') {
    return null;
  }
  const band = block.showBand ? row.others.band : null;
  return block.showOthersFigure || band === null ? row.others.text : null;
}
