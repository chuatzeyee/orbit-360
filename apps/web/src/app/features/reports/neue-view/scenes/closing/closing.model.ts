// What the closing page draws: whose report it was and of which cycle, three plain
// things to do with it, the ring of the deck's pages, and the site's copyright line.
// It holds no figure of the report.
import type { RateeReportDetail } from '@orbit360/contract';
import type { NeueDeck } from '../../deck/deck.types';
import { type RingTick, ringAngles } from '../../takeover/ring';
import { CLOSING_WORDS } from './closing.words';

export interface ClosingModel {
  readonly name: string;
  readonly cycle: string;
  readonly steps: readonly string[];
  /** One tick a page of the deck, set round the ring by chapter. */
  readonly ring: readonly RingTick[];
  readonly ringName: string;
  /** The site's copyright line; null where it is blank, or where the report's template already says the same line on every page. */
  readonly copyright: string | null;
}

export function closingModel(
  report: RateeReportDetail,
  deck: NeueDeck,
  siteLine: string | null,
): ClosingModel {
  const line = siteLine?.trim() ?? '';
  const own = report.template.copyrightLine?.trim() ?? '';
  return {
    name: report.ratee.displayName,
    cycle: report.cycle.name,
    steps: CLOSING_WORDS.steps,
    ring: ringAngles(deck.chapters),
    ringName: CLOSING_WORDS.ring(
      deck.entries.length,
      deck.chapters.filter((chapter) => chapter.name !== '').length,
    ),
    copyright: line === '' || line === own ? null : line,
  };
}
