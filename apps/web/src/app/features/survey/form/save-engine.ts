import { computed, signal } from '@angular/core';
import type {
  IsoDateTime,
  MemberAnswerChanges,
  SaveReviewSessionAnswersResult,
} from '@orbit360/contract';
import { mayPass } from './form-mode';
import type { MemberAnswers } from './member-answers';
import type { SaveTransport } from './save-transport';

/** A save is sent this long after the rater last changed an answer ... */
const QUIET_MS = 2_000;
/** ... and no later than this after the earliest change not yet sent. */
const LIMIT_MS = 5_000;

/**
 * Where the engine stands. `RETRYING`: a save failed for a
 * reason that may pass, and what it held is still unsent. `STOPPED`: nothing more is
 * sent, because the form was submitted or left, or a save was refused for good.
 */
export type EngineState =
  | 'IDLE'
  | 'WAITING'
  | 'SAVING'
  | 'RETRYING'
  | 'STOPPED';

/** What the rater is told about saving. It is worked out from the engine and has no state of its own. */
export interface SaveStatus {
  readonly state: 'SAVING' | 'SAVED' | 'NOT_SAVED';
  /** The server's time of the last save it confirmed in this visit; null before the first. */
  readonly savedAt: IsoDateTime | null;
  /** How many answers on screen the server does not hold. */
  readonly notSaved: number;
  /** Sending again may help: the last save failed for a reason that may pass. */
  readonly canTryAgain: boolean;
}

interface Waiter {
  readonly resolve: () => void;
  readonly reject: (reason: unknown) => void;
}

/**
 * Decides when a save is sent, keeps one request awaiting its answer, and says what
 * may truthfully be said about saving. The same engine
 * serves the form for one ratee and a review session: it is given the answers of each
 * member and a transport, and knows nothing else of either form.
 */
export class SaveEngine {
  private readonly current = signal<EngineState>('IDLE');
  private readonly savedAt = signal<IsoDateTime | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** When the earliest and the latest of the changes not yet sent were made. */
  private earliestChange: number | null = null;
  private latestChange = 0;
  private waiters: readonly Waiter[] = [];

  readonly state = this.current.asReadonly();
  /** The time of the last save the server confirmed in this visit. */
  readonly lastSavedAt = this.savedAt.asReadonly();

  readonly status = computed<SaveStatus>(() => {
    const state = this.current();
    const notSaved = this.members.reduce(
      (sum, member) => sum + member.unsent().length + member.refused().size,
      0,
    );
    const saving = state === 'WAITING' || state === 'SAVING';
    return {
      state: saving ? 'SAVING' : notSaved > 0 ? 'NOT_SAVED' : 'SAVED',
      savedAt: this.savedAt(),
      notSaved,
      canTryAgain: state === 'RETRYING',
    };
  });

  /**
   * `refusedForGood` is told of a save refused for a reason that trying again cannot
   * cure. The engine has then stopped, and the form acts on the reason.
   */
  constructor(
    private readonly members: readonly MemberAnswers[],
    private readonly transport: SaveTransport,
    private readonly refusedForGood: (failure: unknown) => void = () =>
      undefined,
  ) {}

  /** The rater has changed an answer. The form calls this after every change. */
  changed(): void {
    const state = this.current();
    if (state === 'STOPPED') {
      return;
    }
    const now = Date.now();
    this.earliestChange ??= now;
    this.latestChange = now;
    // A change made while a save is out waits for the next one.
    if (state !== 'SAVING') {
      this.wait();
    }
  }

  /**
   * Sends everything unsent now and resolves once the server holds every answer on
   * screen. Rejects when a save fails, or when an answer was refused: the form must
   * not then be submitted.
   */
  finish(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.waiters = [...this.waiters, { resolve, reject }];
      if (this.current() !== 'SAVING') {
        this.send();
      }
    });
  }

  /** "Try again now", after a save that failed for a reason that may pass. */
  tryAgainNow(): void {
    if (this.current() === 'RETRYING') {
      this.send();
    }
  }

  /** The form was submitted or is being left: nothing more is sent, and a late answer is ignored. */
  stop(): void {
    clearTimeout(this.timer);
    this.current.set('STOPPED');
    this.settle(new Error('The form has stopped saving.'));
  }

  private wait(): void {
    clearTimeout(this.timer);
    this.current.set('WAITING');
    const due = Math.min(
      this.latestChange + QUIET_MS,
      (this.earliestChange ?? this.latestChange) + LIMIT_MS,
    );
    this.timer = setTimeout(() => this.send(), Math.max(0, due - Date.now()));
  }

  private send(): void {
    clearTimeout(this.timer);
    if (this.current() === 'STOPPED') {
      this.settle(new Error('The form has stopped saving.'));
      return;
    }
    const members: readonly MemberAnswerChanges[] = this.members
      .map((member) => ({
        assignmentId: member.assignmentId,
        saveCounter: member.saveCounter(),
        answers: member.unsent(),
      }))
      .filter((member) => member.answers.length > 0);
    this.earliestChange = null;
    if (members.length === 0) {
      this.current.set('IDLE');
      this.settle();
      return;
    }
    this.current.set('SAVING');
    this.transport.save({ members }).subscribe({
      next: (result) => this.confirmed(members, result),
      error: (failure: unknown) => this.failed(failure),
    });
  }

  private confirmed(
    sent: readonly MemberAnswerChanges[],
    result: SaveReviewSessionAnswersResult,
  ): void {
    if (this.current() === 'STOPPED') {
      return;
    }
    for (const { assignmentId, answers } of sent) {
      const member = this.members.find((m) => m.assignmentId === assignmentId);
      const saved = result.members.find((m) => m.assignmentId === assignmentId);
      if (member && saved) {
        member.confirm(
          answers,
          saved,
          result.refused.filter((r) => r.assignmentId === assignmentId),
        );
      }
    }
    if (result.savedAt !== null) {
      this.savedAt.set(result.savedAt);
    }
    if (this.members.every((member) => member.unsent().length === 0)) {
      this.current.set('IDLE');
      this.settle();
    } else if (this.waiters.length > 0) {
      this.send();
    } else {
      this.wait();
    }
  }

  private failed(failure: unknown): void {
    if (this.current() === 'STOPPED') {
      return;
    }
    const passing = mayPass(failure);
    this.current.set(passing ? 'RETRYING' : 'STOPPED');
    this.settle(failure);
    if (!passing) {
      this.refusedForGood(failure);
    }
  }

  /** Answers everyone waiting on `finish()`: with the failure, or by whether everything on screen is now saved. */
  private settle(failure?: unknown): void {
    const waiters = this.waiters;
    this.waiters = [];
    const refused = this.members.some((member) => member.refused().size > 0);
    for (const { resolve, reject } of waiters) {
      if (failure !== undefined) {
        reject(failure);
      } else if (refused) {
        reject(new Error('An answer was refused, so not everything is saved.'));
      } else {
        resolve();
      }
    }
  }
}
