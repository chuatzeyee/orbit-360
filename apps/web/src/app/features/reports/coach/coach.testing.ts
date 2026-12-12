import type {
  CoachAnswer,
  CoachReply,
  CoachTurn,
  CoachTurnRequest,
} from '@orbit360/contract';
import { of, throwError, type Observable } from 'rxjs';
import { AISHA_WITH_THREE_COMMENTS as AISHA_REPORT } from '../report-view/testing/report-fixtures';

// What the coach's specs share. Test sources only.

export const REPORT = AISHA_REPORT;
export const [RATING, TEXT] = AISHA_REPORT.questions;
export const A_COMMENT = 'Tell us sooner when priorities change.';

export const STATUS = {
  offered: true,
  providerName: 'Groq',
  providerPlaces: 'the United States and other countries where Groq operates',
  retentionLine: 'Groq does not keep them',
  supportContact: 'People team, people@example.test',
};

export const replyOf = (over: Partial<CoachReply> = {}): CoachReply => ({
  text: 'A gap is a difference in view.',
  figures: [],
  quotes: [],
  ask: null,
  fixed: null,
  ...over,
});

let signed = 0;
export const answerOf = (
  said: string,
  over: Partial<CoachReply> = {},
): CoachAnswer => {
  const reply = replyOf(over);
  return {
    kind: reply.fixed === null ? 'REPLY' : 'FIXED',
    said,
    reply,
    signature: `signed-${(signed += 1)}`,
    partial: false,
  };
};

/** A stand-in for the reader's API: it answers each turn with the next thing it was given. */
export class CoachApiStandIn {
  readonly turns: { cycleId: string; request: CoachTurnRequest }[] = [];
  readonly usefuls: boolean[] = [];
  readonly answers: (CoachTurn | Error)[] = [];

  turn(cycleId: string, request: CoachTurnRequest): Observable<CoachTurn> {
    this.turns.push({ cycleId, request });
    const next = this.answers.shift() ?? answerOf(request.message ?? 'chosen');
    return next instanceof Error ? throwError(() => next) : of(next);
  }

  useful(_cycleId: string, useful: boolean): Observable<null> {
    this.usefuls.push(useful);
    return of(null);
  }
}
