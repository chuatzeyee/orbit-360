import type {
  LandingEntry,
  LandingPage,
  QuestionProgress,
} from '@orbit360/contract';
import { daysBetween } from '../../../shared/ui';
import { activeEntries, factsOf, stillToDo } from './landing-sentence';

/**
 * The figures of My feedback's hero, each counted in
 * the client from the same answer of the route as the list beneath it, so the two can
 * never disagree. A figure that the answer cannot support is null and is not drawn.
 */
export interface LandingFigures {
  /** Entries of active cycles still to do: a review session counts once, as one form. */
  readonly toDo: number;
  /** Entries of active cycles submitted. */
  readonly done: number;
  /** Entries of active cycles. */
  readonly total: number;
  /** Questions answered out of every question, required or optional, across active entries, 0 to 100; null where there is none. */
  readonly answered: number | null;
  /** Days until the earliest due date of what is still to do, from the server's today; null where nothing is, or it has passed. */
  readonly dueIn: number | null;
  /** The earliest entry still to do; null where there is none. */
  readonly first: LandingEntry | null;
}

function progressOf(entry: LandingEntry): QuestionProgress {
  return entry.kind === 'ASSIGNMENT'
    ? entry.assignment.progress
    : entry.reviewSession.progress;
}

/** A whole percentage that says 100 only when all is answered, and 0 only when nothing is. */
function sharePercent({
  answeredCount,
  questionCount,
}: QuestionProgress): number | null {
  if (questionCount === 0) {
    return null;
  }
  if (answeredCount === 0) {
    return 0;
  }
  if (answeredCount === questionCount) {
    return 100;
  }
  return Math.min(
    99,
    Math.max(1, Math.round((answeredCount / questionCount) * 100)),
  );
}

export function landingFigures(page: LandingPage): LandingFigures {
  const active = activeEntries(page);
  const toDo = stillToDo(page);
  const sum = active.map(progressOf).reduce(
    (all, one) => ({
      answeredCount: all.answeredCount + one.answeredCount,
      questionCount: all.questionCount + one.questionCount,
    }),
    { answeredCount: 0, questionCount: 0 },
  );
  const earliest = toDo
    .map((entry) => factsOf(entry).cycle.dueDate)
    .sort()
    .at(0);
  const days = earliest ? daysBetween(page.today, earliest) : null;
  return {
    toDo: toDo.length,
    done: active.length - toDo.length,
    total: active.length,
    answered: sharePercent(sum),
    dueIn: days !== null && days >= 0 ? days : null,
    first: toDo[0] ?? null,
  };
}
