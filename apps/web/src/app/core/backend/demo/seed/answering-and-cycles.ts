import type { IsoDateTime, ReviewSessionId } from '@orbit360/contract';
import { bringIntoLine } from '../logic/grouping';
import type { DemoState } from '../state';

/**
 * What this track adds to the state the demonstration begins with: the review
 * sessions. Wherever a person gives feedback on two or more other people in
 * one cycle, those assignments are filled in together, divided by the same
 * rule that divides them when assignments are generated. It also keeps the
 * seed in the past: nothing was saved or submitted later than the first visit.
 */

const HOUR_MS = 60 * 60 * 1000;

/** A moment later than `now`, moved to a few hours or days before it: the same moment for the same record on every visit. */
function inThePast(moment: IsoDateTime, now: Date, nth: number): IsoDateTime {
  return new Date(moment) <= now
    ? moment
    : (new Date(
        now.getTime() - (3 + ((nth * 7) % 90)) * HOUR_MS,
      ).toISOString() as IsoDateTime);
}

/** A fixed identifier for the nth seeded review session, so that an address copied on one visit opens the same form on the next. */
const sessionId = (n: number): ReviewSessionId =>
  `0a000009-0000-4000-8000-${String(n).padStart(12, '0')}` as ReviewSessionId;

export function extendSeed(state: DemoState, now: Date): void {
  const place = new Map(state.assignments.map(({ id }, nth) => [id, nth]));
  state.assignments = state.assignments.map((each, nth) =>
    each.submittedAt === null
      ? each
      : { ...each, submittedAt: inThePast(each.submittedAt, now, nth) },
  );
  state.responses = state.responses.map((each) => ({
    ...each,
    savedAt: inThePast(each.savedAt, now, place.get(each.assignmentId) ?? 0),
  }));

  let made = 0;
  for (const cycle of state.cycles) {
    bringIntoLine(state, cycle.id, 'EVERY_RATER', () => sessionId((made += 1)));
  }
}
