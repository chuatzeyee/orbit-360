import { Injectable, computed, inject, signal } from '@angular/core';
import {
  COACH_HISTORY_MAX,
  COACH_MESSAGE_MAX,
  COACH_USEFUL_AFTER,
  type CoachChoice,
  type CoachHistoryItem,
  type CoachRefusalCode,
  type CoachReply,
  type CoachTurn,
  type RateeReportDetail,
} from '@orbit360/contract';
import { firstValueFrom } from 'rxjs';
import { drawReply, type DrawnReply } from '../../../core/coach/report-draw';
import { CoachApi } from './coach.api';
import { CHOICE_LABEL } from './coach.words';
import { saysDistress } from './distress';

/** What the reader said: their own words, or the name of the chip they pressed. */
export interface ReaderItem {
  readonly kind: 'reader';
  readonly text: string;
  readonly choice: CoachChoice | null;
}

/** What the coach answered, with what the page draws beside it from the report itself. */
export interface CoachItem {
  readonly kind: 'coach';
  /** The reader's turn as the function signed it: what the history carries. */
  readonly said: string;
  readonly reply: CoachReply;
  readonly signature: string;
  readonly drawn: DrawnReply;
}

export type ConversationItem = ReaderItem | CoachItem;

/** How long a wait may be asked for before the one automatic retry. */
const LONGEST_WAIT_SECONDS = 60;

/**
 * The notice was read in this tab. Kept in the page's memory alone, like the
 * conversation: nothing of the coach is put in the browser's storage, and
 * all of it is gone when the tab closes or the page is loaded again.
 */
let noticeRead = false;

/** For tests: the notice is shown again. */
export function forgetCoachNotice(): void {
  noticeRead = false;
}

/**
 * One conversation with the coach, in memory only. It sends a turn, takes
 * the answer or the refusal, and holds what the page shows. A message that
 * says the reader is in distress is stopped here, before anything is sent,
 * and is never added to the conversation.
 */
@Injectable()
export class CoachStore {
  private readonly api = inject(CoachApi);
  private cycleId = '';
  private report: RateeReportDetail | null = null;
  /** Where the history a turn carries begins: moved past everything when the function refuses a history. */
  private historyFrom = 0;
  /** How waiting is done. Replaced in tests. */
  wait: (seconds: number) => Promise<void> = (seconds) =>
    new Promise((done) => setTimeout(done, seconds * 1000));

  private readonly held = signal<readonly ConversationItem[]>([]);
  private readonly sending = signal(false);
  private readonly refusal = signal<CoachRefusalCode | null>(null);
  private readonly noticed = signal(noticeRead);
  private readonly inDistress = signal(false);
  private readonly isPartial = signal(false);
  private readonly isOff = signal(false);
  private readonly usefulState = signal<'NOT_ASKED' | 'ANSWERED'>('NOT_ASKED');
  /** How long the conversation was when the reader answered: the thanks go with the next turn. */
  private readonly thankedAt = signal(-1);

  /** The conversation, oldest first. The last item is the reader's while it has no answer. */
  readonly items = this.held.asReadonly();
  readonly waiting = this.sending.asReadonly();
  /** Why the last turn was not answered; `null` once one is. */
  readonly refused = this.refusal.asReadonly();
  readonly noticeSeen = this.noticed.asReadonly();
  /** The reader's message said distress: the panel is shown, and nothing was sent. */
  readonly distress = this.inDistress.asReadonly();
  readonly partial = this.isPartial.asReadonly();
  /** A switch was turned off in mid conversation: the page closes the coach. */
  readonly off = this.isOff.asReadonly();

  private readonly replies = computed(
    () => this.held().filter(({ kind }) => kind === 'coach').length,
  );
  /** Asked once, after the fourth reply. */
  readonly askUseful = computed(
    () =>
      this.usefulState() === 'NOT_ASKED' &&
      this.replies() >= COACH_USEFUL_AFTER &&
      !this.sending(),
  );
  /** Said under the answer it was given to, and gone once the conversation moves on. */
  readonly thanked = computed(
    () =>
      this.usefulState() === 'ANSWERED' &&
      this.thankedAt() === this.held().length &&
      this.refusal() === null &&
      !this.sending(),
  );

  /** The conversation is about this report of this cycle. A different one starts afresh. */
  about(cycleId: string, report: RateeReportDetail): void {
    if (this.cycleId !== cycleId) {
      this.held.set([]);
      this.historyFrom = 0;
      this.refusal.set(null);
      this.isPartial.set(false);
      this.usefulState.set('NOT_ASKED');
    }
    this.cycleId = cycleId;
    this.report = report;
  }

  acceptNotice(): void {
    noticeRead = true;
    this.noticed.set(true);
  }

  /** Opens the panel for a reader in distress, from the link that is always on the page. */
  showDistress(): void {
    this.inDistress.set(true);
  }

  leaveDistress(): void {
    this.inDistress.set(false);
  }

  /** Whether the check on the device would stop this message before anything is sent. */
  stops(typed: string): boolean {
    return saysDistress(typed.trim());
  }

  /** Starts from a chip. */
  choose(choice: CoachChoice): Promise<void> {
    return this.say({ kind: 'reader', text: CHOICE_LABEL[choice], choice });
  }

  /**
   * Sends what the reader typed. Returns false where nothing was sent: an
   * empty message, one over the limit, or one that says distress.
   */
  async send(typed: string): Promise<boolean> {
    const text = typed.trim();
    if (text === '' || text.length > COACH_MESSAGE_MAX || this.sending()) {
      return false;
    }
    if (saysDistress(text)) {
      // Never sent, never kept: the panel opens in its place.
      this.inDistress.set(true);
      return false;
    }
    await this.say({ kind: 'reader', text, choice: null });
    return true;
  }

  /** Sends the unanswered message once more. */
  async retry(): Promise<void> {
    const last = this.held().at(-1);
    if (last?.kind === 'reader' && !this.sending()) {
      await this.turn(last);
    }
  }

  async answerUseful(useful: boolean): Promise<void> {
    this.usefulState.set('ANSWERED');
    this.thankedAt.set(this.held().length);
    try {
      await firstValueFrom(this.api.useful(this.cycleId, useful));
    } catch {
      // A yes or a no that did not arrive is not worth a word to the reader.
    }
  }

  private async say(item: ReaderItem): Promise<void> {
    if (this.sending()) {
      return;
    }
    // A message that was never answered gives way to the next one.
    this.held.update((items) => [...this.answered(items), item]);
    await this.turn(item);
  }

  /** The items that form whole exchanges: a reader item with no answer is left out. */
  private answered(
    items: readonly ConversationItem[],
  ): readonly ConversationItem[] {
    return items.at(-1)?.kind === 'reader' ? items.slice(0, -1) : items;
  }

  /**
   * The conversation so far as a turn carries it: each answer with the
   * reader's turn as the function signed it, unchanged, the latest pairs
   * within the limit. After a refused history nothing earlier is sent again.
   */
  private history(): CoachHistoryItem[] {
    return this.held()
      .slice(this.historyFrom)
      .filter((item): item is CoachItem => item.kind === 'coach')
      .slice(-COACH_HISTORY_MAX / 2)
      .flatMap((item): CoachHistoryItem[] => [
        { role: 'reader', text: item.said },
        { role: 'coach', reply: item.reply, signature: item.signature },
      ]);
  }

  private async ask(item: ReaderItem): Promise<CoachTurn> {
    try {
      return await firstValueFrom(
        this.api.turn(this.cycleId, {
          message: item.choice === null ? item.text : null,
          choice: item.choice,
          history: this.history(),
        }),
      );
    } catch {
      // Whatever went wrong on the way, the reader is told one thing.
      return { kind: 'REFUSED', code: 'COACH_UNAVAILABLE' };
    }
  }

  private async turn(item: ReaderItem): Promise<void> {
    this.sending.set(true);
    this.refusal.set(null);
    try {
      let answer = await this.ask(item);
      if (answer.kind === 'REFUSED' && answer.code === 'COACH_BUSY') {
        // Busy is waited out once, and only once.
        await this.wait(
          Math.min(answer.retryAfterSeconds ?? LONGEST_WAIT_SECONDS, LONGEST_WAIT_SECONDS),
        );
        answer = await this.ask(item);
      }
      if (answer.kind === 'REFUSED') {
        if (answer.code === 'COACH_OFF' || answer.code === 'REPORT_NOT_FOUND') {
          this.isOff.set(true);
        }
        if (answer.code === 'COACH_HISTORY_REFUSED') {
          // The next try starts a new conversation with the function; the page keeps what was said.
          this.historyFrom = this.held().length;
        }
        this.refusal.set(answer.code);
        return;
      }
      const { said, reply, signature, partial } = answer;
      const report = this.report;
      this.isPartial.set(partial);
      this.held.update((items) => [
        ...items,
        {
          kind: 'coach',
          said,
          reply,
          signature,
          drawn: report ? drawReply(report, reply) : { quotes: [], figures: [] },
        },
      ]);
    } finally {
      this.sending.set(false);
    }
  }
}
