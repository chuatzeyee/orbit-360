import type {
  CoachFigure,
  CoachQuote,
  CoachReply,
  RateeReportDetail,
  RaterGroupType,
} from '@orbit360/contract';

/**
 * What a reply shows beside the coach's own sentences, drawn from the report
 * the reader already holds on the page and from nothing else. A comment is
 * shown only where the report holds that very comment, released, under that
 * question and that group; a figure is read again from the report's own
 * released cell. So whatever a reply carries, the page can show no comment
 * and no figure that the report does not.
 */

/** A figure as the page shows it: the report's own numbers, as text. */
export interface DrawnFigure {
  readonly questionId: string;
  readonly group: RaterGroupType;
  readonly question: string;
  readonly mean: string;
  readonly count: number;
  /** The reader's own rating, where the figure is another group's and one is released. */
  readonly own: string | null;
}

/** A comment as the page shows it: the report's own words, under the question they answer. */
export interface DrawnQuote extends CoachQuote {
  /** The question's title. */
  readonly question: string;
}

export interface DrawnReply {
  readonly quotes: readonly DrawnQuote[];
  readonly figures: readonly DrawnFigure[];
}

/** The released figure of one question and one group, as the report has it; `null` where it has none. */
export function figureOf(
  report: RateeReportDetail,
  questionId: string,
  group: RaterGroupType,
): (CoachFigure & { readonly mean: number; readonly count: number }) | null {
  const question = report.questions.find(({ id }) => id === questionId);
  if (!question || question.type !== 'RATING') {
    return null;
  }
  const cellOf = (type: RaterGroupType) => {
    const cell = question.cells.find(
      ({ raterGroupType }) => raterGroupType === type,
    );
    return cell && cell.outcome === 'RELEASED' ? cell : null;
  };
  const cell = cellOf(group);
  if (!cell) {
    return null;
  }
  return {
    questionId: question.id,
    group,
    question: question.title,
    mean: cell.average,
    count: cell.answerCount,
    own: group === 'SELF' ? null : (cellOf('SELF')?.average ?? null),
  };
}

/** Whether the report holds this very comment, released, under this question and group. */
export function holdsQuote(
  report: RateeReportDetail,
  quote: CoachQuote,
): boolean {
  const question = report.questions.find(({ id }) => id === quote.questionId);
  if (!question || question.type !== 'TEXT') {
    return false;
  }
  return question.cells.some(
    (cell) =>
      cell.raterGroupType === quote.group &&
      cell.outcome === 'RELEASED' &&
      cell.comments.includes(quote.text),
  );
}

/** What of a reply the page shows: only what the report itself holds. */
export function drawReply(
  report: RateeReportDetail,
  reply: CoachReply,
): DrawnReply {
  const places = report.template.display.decimalPlaces;
  return {
    quotes: reply.quotes
      .filter((quote) => holdsQuote(report, quote))
      .map((quote) => ({
        questionId: quote.questionId,
        group: quote.group,
        text: quote.text,
        question:
          report.questions.find(({ id }) => id === quote.questionId)?.title ??
          '',
      })),
    figures: reply.figures.flatMap((asked) => {
      const figure = figureOf(report, asked.questionId, asked.group);
      return figure
        ? [
            {
              questionId: figure.questionId,
              group: figure.group,
              question: figure.question,
              mean: figure.mean.toFixed(places),
              count: figure.count,
              own: figure.own === null ? null : figure.own.toFixed(places),
            },
          ]
        : [];
    }),
  };
}
