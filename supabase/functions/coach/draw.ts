// Quotations and figures are drawn by code, never by the model. The model
// names a comment or a figure by its short name; the text and the numbers
// are copied here from the report fetched in this same request. So a
// quotation can be neither invented nor reworded, and no figure is shown
// that the report does not show.
import type { Figure, Group, Quote, Reply } from './shapes.ts';
import { cellKey, type Comment, type ReportModel } from './report-text.ts';

export interface ModelReply {
  text: string;
  quotes: string[];
  figures: { questionId: string; group: Group }[];
  ask: string | null;
}

/** The figure the model named, or null where the report does not show it. */
export function figureOf(report: ReportModel, questionKey: string, group: Group): Figure | null {
  const question = report.questions.find((q) => q.key === questionKey);
  if (!question || question.type !== 'RATING') {
    return null;
  }
  const cell = report.cells.get(cellKey(question.id, group));
  if (!cell || cell.withheld || cell.mean === null) {
    return null;
  }
  return {
    questionId: question.id,
    group,
    question: question.title.slice(0, 600),
    mean: cell.mean,
    count: cell.answerCount,
    own: report.cells.get(cellKey(question.id, 'SELF'))?.mean ?? null,
  };
}

export function draw(report: ReportModel, sent: Map<string, Comment>, reply: ModelReply): Reply {
  const quotes: Quote[] = [];
  for (const key of reply.quotes) {
    const comment = sent.get(key);
    if (comment && !quotes.some((q) => q.text === comment.text && q.questionId === comment.questionId)) {
      quotes.push({ questionId: comment.questionId, group: comment.group, text: comment.text });
    }
  }
  const figures: Figure[] = [];
  for (const each of reply.figures) {
    const figure = figureOf(report, each.questionId, each.group);
    if (figure && !figures.some((f) => f.questionId === figure.questionId && f.group === figure.group)) {
      figures.push(figure);
    }
  }
  return { text: reply.text, figures, quotes, ask: reply.ask, fixed: null };
}
