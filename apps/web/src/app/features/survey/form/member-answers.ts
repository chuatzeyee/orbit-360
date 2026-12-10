import { computed, signal } from '@angular/core';
import type {
  Answer,
  AnswerChange,
  AnswerRefusalReason,
  AssignmentId,
  AssignmentStatus,
  MemberRefusalReason,
  QuestionId,
} from '@orbit360/contract';
import {
  NO_ANSWER,
  type AnswerValue,
  changeOf,
  sameValue,
  valueOf,
} from './answers';
import type { ValueOf } from './progress';

/** Why the server refused an answer of a save, with its member's reasons for a review session. */
export type RefusalReason = AnswerRefusalReason | MemberRefusalReason;

type Values = ReadonlyMap<QuestionId, AnswerValue>;

interface Parked {
  readonly value: AnswerValue;
  readonly reason: RefusalReason;
}

function withValue(
  values: Values,
  questionId: QuestionId,
  value: AnswerValue,
): Values {
  const next = new Map(values);
  if (sameValue(value, NO_ANSWER)) {
    next.delete(questionId);
  } else {
    next.set(questionId, value);
  }
  return next;
}

/**
 * The answers of one assignment as the page holds them: what is on screen, what the
 * server last confirmed, the save counter and the status. What differs between screen
 * and server is what a save states. Nothing here makes a request, and
 * nothing is written anywhere that outlives the page.
 *
 * The form for one ratee has one of these; a review session has one for each member.
 */
export class MemberAnswers {
  private readonly onScreen = signal<Values>(new Map());
  private readonly confirmed = signal<Values>(new Map());
  private readonly parked = signal<ReadonlyMap<QuestionId, Parked>>(new Map());
  private readonly counter = signal(0);
  private readonly held = signal<AssignmentStatus>('PENDING');

  /** The counter to state with the next save or with the submission. Shown to nobody. */
  readonly saveCounter = this.counter.asReadonly();
  readonly status = this.held.asReadonly();

  /** The value on screen for a question; `NO_ANSWER` where there is none. */
  readonly value: ValueOf = (questionId) =>
    this.onScreen().get(questionId) ?? NO_ANSWER;

  /**
   * What a save would state now: each question whose value on screen differs from
   * the confirmed one, unless the server has refused that very value.
   */
  readonly unsent = computed<readonly AnswerChange[]>(() => {
    const onScreen = this.onScreen();
    const confirmed = this.confirmed();
    const parked = this.parked();
    return [...new Set([...confirmed.keys(), ...onScreen.keys()])]
      .map((questionId) => ({
        questionId,
        value: onScreen.get(questionId) ?? NO_ANSWER,
      }))
      .filter(({ questionId, value }) => {
        const refused = parked.get(questionId);
        return (
          !sameValue(value, confirmed.get(questionId) ?? NO_ANSWER) &&
          !(refused && sameValue(value, refused.value))
        );
      })
      .map(({ questionId, value }) => changeOf(questionId, value));
  });

  /** The answers on screen that the server refused, each with its reason, until the rater changes them. */
  readonly refused = computed<ReadonlyMap<QuestionId, RefusalReason>>(() => {
    const onScreen = this.onScreen();
    return new Map(
      [...this.parked()]
        .filter(([questionId, { value }]) =>
          sameValue(onScreen.get(questionId) ?? NO_ANSWER, value),
        )
        .map(([questionId, { reason }]) => [questionId, reason]),
    );
  });

  constructor(
    readonly assignmentId: AssignmentId,
    stored: readonly Answer[],
    saveCounter: number,
    status: AssignmentStatus,
  ) {
    const values: Values = new Map(
      stored.map((answer) => [answer.questionId, valueOf(answer)]),
    );
    this.onScreen.set(values);
    this.confirmed.set(values);
    this.counter.set(saveCounter);
    this.held.set(status);
  }

  /** The rater has given, changed or cleared an answer. */
  set(questionId: QuestionId, value: AnswerValue): void {
    this.onScreen.update((values) => withValue(values, questionId, value));
  }

  /**
   * The server's answer to a save of `sent`: each answer it stored or removed is now
   * the confirmed one, each it refused is kept apart with its reason, and the counter
   * and the status are the ones it gives.
   */
  confirm(
    sent: readonly AnswerChange[],
    saved: {
      readonly status: AssignmentStatus;
      readonly saveCounter: number;
    },
    refused: readonly {
      readonly questionId: QuestionId;
      readonly reason: RefusalReason;
    }[],
  ): void {
    const reasons = new Map(refused.map((r) => [r.questionId, r.reason]));
    let confirmed = this.confirmed();
    const parked = new Map(this.parked());
    for (const { questionId, ...value } of sent) {
      const reason = reasons.get(questionId);
      if (reason) {
        parked.set(questionId, { value, reason });
      } else {
        parked.delete(questionId);
        confirmed = withValue(confirmed, questionId, value);
      }
    }
    this.confirmed.set(confirmed);
    this.parked.set(parked);
    this.counter.set(saved.saveCounter);
    this.held.set(saved.status);
  }
}
