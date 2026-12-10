// What the page of strengths and areas to grow draws: the lists the server made, never
// one ranked here. Under a template with its own block of strengths and areas, those
// two lists and the block's sentence; otherwise the report's highlights, each with the
// server's sentence. Ties, too little difference and groups that are not shown were
// settled where the lists were made, so this page and the web report always agree.
import type {
  FigureItemKind,
  HighlightKind,
  HighlightsBlockView,
  RateeReportDetail,
  StrengthsAndAreasBlockView,
} from '@orbit360/contract';
import { blockOf } from '../../../report-view/layout-find';
import { categoryFigures, shareOf } from '../../scene/figures';
import { STANDOUTS_WORDS } from './standouts.words';

export interface Standout {
  readonly key: string;
  /** What kind of highlight it is, in words; null for an item of a list. */
  readonly label: string | null;
  readonly name: string;
  /** The others' figure as the server's text; null where the sentence carries it. */
  readonly text: string | null;
  /** The band of the figure, in words; null where the template has none. */
  readonly band: string | null;
  /** The server's sentence about the item; null for an item of a list. */
  readonly sentence: string | null;
  /** Where the others' mark stands on the scale; null where the item has no place on one. */
  readonly at: number | null;
}

export interface StandoutsModel {
  readonly title: string;
  readonly strengths: readonly Standout[];
  readonly grow: readonly Standout[];
  /** The server's sentences about the lists: why one is empty, what a gap is; empty for none. */
  readonly notes: readonly string[];
}

const GROWS: readonly HighlightKind[] = ['LOWEST', 'BLIND_SPOT'];
const GAPS: readonly HighlightKind[] = ['HIDDEN_STRENGTH', 'BLIND_SPOT'];

/** Where an item's others' figure stands on its scale: a section's or a question's; null for anything else. */
function placeOf(
  report: RateeReportDetail,
): (kind: FigureItemKind, key: string, name: string) => number | null {
  const sections = new Map(
    categoryFigures(report).map((figure) => [figure.name, figure.at]),
  );
  return (kind, key, name) => {
    if (kind === 'QUESTION') {
      const question = report.questions.find((entry) => entry.id === key);
      return question?.type === 'RATING' && question.others
        ? shareOf(question.others.average, question.scale)
        : null;
    }
    return kind === 'COMPETENCY' ? (sections.get(name) ?? null) : null;
  };
}

function fromLists(
  report: RateeReportDetail,
  block: StrengthsAndAreasBlockView,
): StandoutsModel {
  const place = placeOf(report);
  const item = (
    listed: StrengthsAndAreasBlockView['strengths'][number],
  ): Standout => ({
    key: `${listed.itemKind} ${listed.key}`,
    label: null,
    name: listed.name,
    text: listed.others.text,
    band: listed.others.band?.label ?? null,
    sentence: null,
    at: place(listed.itemKind, listed.key, listed.name),
  });
  return {
    title: block.title ?? STANDOUTS_WORDS.title,
    strengths: block.strengths.map(item),
    grow: block.areas.map(item),
    notes: block.note === null ? [] : [block.note],
  };
}

function fromHighlights(
  report: RateeReportDetail,
  block: HighlightsBlockView,
): StandoutsModel {
  const place = placeOf(report);
  const items = block.items.map((card) => ({
    grows: GROWS.includes(card.kind),
    item: {
      key: `${card.kind} ${card.key}`,
      label: STANDOUTS_WORDS.kinds[card.kind],
      name: card.name,
      text: null,
      band: null,
      sentence: card.sentence,
      at: place(card.itemKind, card.key, card.name),
    } satisfies Standout,
  }));
  const gap = block.items.some((card) => GAPS.includes(card.kind));
  return {
    title: STANDOUTS_WORDS.title,
    strengths: items.filter((entry) => !entry.grows).map(({ item }) => item),
    grow: items.filter((entry) => entry.grows).map(({ item }) => item),
    notes: [
      ...(gap ? [block.note] : []),
      ...(block.noGap === null ? [] : [block.noGap]),
    ],
  };
}

export function standoutsModel(report: RateeReportDetail): StandoutsModel {
  const lists = blockOf(report.layout, 'STRENGTHS_AND_AREAS');
  if (lists) {
    return fromLists(report, lists);
  }
  const highlights = blockOf(report.layout, 'HIGHLIGHTS');
  return highlights
    ? fromHighlights(report, highlights)
    : { title: STANDOUTS_WORDS.title, strengths: [], grow: [], notes: [] };
}
