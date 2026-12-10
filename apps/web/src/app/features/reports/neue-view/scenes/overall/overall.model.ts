// What the overall picture draws: the others' figure of the whole report as the server
// wrote it, the person's own beside it, the sentences of the summary, and a row a
// section. A figure that is not there has words in its place and no mark. Every figure
// is one the layout holds, and the mark of the others' figure stands where the summary
// says it does.
import type { RateeReportDetail } from '@orbit360/contract';
import { scaleWords } from '../../../report-view/format-figure';
import {
  blockOf,
  groupText,
  othersText,
} from '../../../report-view/layout-find';
import { NOT_SHOWN } from '../../../report-view/stand-ins/anonymity-words';
import type { NeueDeck, NeuePageKey } from '../../deck/deck.types';
import { categoryFigures, shareOf, stepsOf } from '../../scene/figures';
import { sectionCarry } from '../../scene/scene.contract';
import { OVERALL_WORDS } from './overall.words';

export interface OverallSection {
  readonly name: string;
  /** The page of the section in the deck; null where it has none. */
  readonly key: NeuePageKey | null;
  /** The others' figure as the server's text; null where there is none. */
  readonly text: string | null;
  /** The words in the figure's place where there is none. */
  readonly words: string | null;
  readonly at: number | null;
  /** The name the section's title is carried by, to its own page. */
  readonly carry: string | null;
}

export interface OverallModel {
  /** The others' figure of the whole report, as text; null where it is not shown. */
  readonly others: string | null;
  readonly othersAt: number | null;
  /** The words that stand where the figure would. */
  readonly notShown: string;
  /** "out of 5": what the figure is read against. */
  readonly scaleWords: string | null;
  readonly steps: number;
  /** The person's own figure as text; null where they gave none. */
  readonly self: string | null;
  readonly selfAt: number | null;
  /** Whether the cycle asked the person about themselves at all. */
  readonly asksSelf: boolean;
  readonly sentences: readonly string[];
  readonly sections: readonly OverallSection[];
}

export function overallModel(
  report: RateeReportDetail,
  deck: NeueDeck,
): OverallModel {
  const combined = report.combined;
  const summary = blockOf(report.layout, 'SUMMARY');
  /** The row of the whole report where the layout has one beside the summary, or in its place. */
  const total =
    blockOf(report.layout, 'BY_RATER_GROUP')?.total ??
    blockOf(report.layout, 'OVERALL')?.row;
  const overall = combined?.overall ?? null;
  const fromSummary =
    summary?.others.outcome === 'RELEASED' ? summary.others.text : null;
  const others =
    overall?.others == null ? null : (fromSummary ?? othersText(total));
  const self =
    (summary?.self?.outcome === 'RELEASED' ? summary.self.text : null) ??
    (total ? groupText(total.groups, 'SELF') : null);
  const selfFigure = overall?.groups.find(
    (figure) => figure.raterGroupType === 'SELF',
  );
  const ratings = report.questions.filter(
    (question) => question.type === 'RATING',
  );
  /** The sections with a rating question, and those with one on the main scale. */
  const rated = new Set(ratings.map((question) => question.category));
  const onMain = new Set(
    ratings
      .filter((question) => question.isOnMainScale)
      .map((question) => question.category),
  );
  const pageOf = (name: string): NeuePageKey | null =>
    deck.entries.find(
      (entry) => entry.module === 'section' && entry.subject === name,
    )?.key ?? null;
  return {
    others,
    othersAt:
      others === null || !combined || !overall?.others
        ? null
        : fromSummary !== null && summary
          ? summary.othersOnScale
          : shareOf(overall.others.average, combined.mainScale),
    notShown: NOT_SHOWN,
    scaleWords: combined ? scaleWords(combined.mainScale) : null,
    steps: combined ? stepsOf(combined.mainScale) : 0,
    self,
    selfAt:
      self !== null && combined && selfFigure?.outcome === 'RELEASED'
        ? shareOf(selfFigure.average, combined.mainScale)
        : null,
    asksSelf: report.groups.some((group) => group.raterGroupType === 'SELF'),
    sentences: summary?.sentences ?? [],
    sections: categoryFigures(report)
      .filter((figure) => rated.has(figure.name))
      .map((figure) => {
        const key = pageOf(figure.name);
        return {
          name: figure.name,
          key,
          text: figure.text,
          words:
            figure.text !== null
              ? null
              : onMain.has(figure.name)
                ? NOT_SHOWN
                : OVERALL_WORDS.otherScale,
          at: figure.at,
          carry: key === null ? null : sectionCarry(key),
        };
      }),
  };
}
