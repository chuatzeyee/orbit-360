// The deck of a report: the pages of its resolved design in order and the chapters they
// fall under. Pure: the same report gives the same deck, key for key, and the deck
// holds names, colours and timings only, never a figure, a count or a comment.
import type {
  PageTransition,
  RateeReportDetail,
  ResolvedDesign,
} from '@orbit360/contract';
import { fieldNameOf, fieldVars } from '../../design-view/page/theme-vars';
import type { NeueDeck, NeueDeckEntry, NeueEntrance } from './deck.types';

/** The longest name a control carries whole. */
const SHORT_MOST = 28;

/** A name for Back and forward: whole where it fits, otherwise cut on a word and ended with an ellipsis. */
export function shortOf(name: string): string {
  if (name.length <= SHORT_MOST) {
    return name;
  }
  const head = name.slice(0, SHORT_MOST - 1);
  const space = head.lastIndexOf(' ');
  return `${(space > 0 ? head.slice(0, space) : head).replace(/[\s,;:]+$/, '')}…`;
}

const ENTRANCE: Readonly<Record<PageTransition, NeueEntrance>> = {
  RISE: 'rise',
  WIPE: 'wipe',
  SPLIT: 'split',
  CUT: 'cut',
};

export function deckOfDesign(design: ResolvedDesign): NeueDeck {
  const entries = design.pages.map(
    (page): NeueDeckEntry => ({
      key: page.key,
      index: page.index,
      chapter: page.chapter,
      name: page.name,
      short: shortOf(page.name),
      field: fieldNameOf(page.field),
      enter: ENTRANCE[page.transition],
      placement: page.align === 'TOP' ? 'data' : 'story',
      auto: page.auto,
      module: 'design',
      subject: page.subject,
      dwellMs: page.dwellMs,
      vars: fieldVars(design.theme, page.field),
    }),
  );
  return { entries, chapters: design.chapters };
}

export const deckOf = (report: RateeReportDetail): NeueDeck =>
  deckOfDesign(report.design);
