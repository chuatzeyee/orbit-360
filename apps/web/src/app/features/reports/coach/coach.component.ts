import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  COACH_CHOICES,
  COACH_MESSAGE_MAX,
  type CoachChoice,
  type CoachProvider,
  type CoachStatus,
  type RateeReportDetail,
} from '@orbit360/contract';
import { assistGuide } from '@orbit360/engine';
import { IconComponent } from '../../../shared/ui';
import { CoachReplyComponent } from './coach-reply.component';
import { CoachStore } from './coach.store';
import {
  CAN_RETRY,
  CHOICE_LABEL,
  COACH,
  REFUSED,
  noticeSentences,
} from './coach.words';
import { DistressPanelComponent } from './distress-panel.component';

/** From this width the coach is a column beside the report; below it, a sheet from the bottom. */
const BESIDE = '(min-width: 900px)';
/** From how many characters the count is shown. */
const COUNT_FROM = 500;

/**
 * The coach: a conversation about the reader's own report, beside the guide
 * and never in the report. On a phone it is a sheet from the bottom of the
 * window; on a desk a column at the side, so the report stays in view.
 *
 * It holds the conversation in memory only. What the reader types is checked
 * on the device before it is sent; a reply arrives whole and is drawn as
 * plain text, with comments and figures taken from the report on the page.
 * When the coach cannot answer, one line says so and the guide carries on.
 */
@Component({
  selector: 'app-coach',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, CoachReplyComponent, DistressPanelComponent],
  providers: [CoachStore],
  template: `
    <dialog
      #sheet
      class="sheet"
      aria-labelledby="coach-title"
      data-testid="coach"
      (cancel)="$event.preventDefault(); close()"
    >
      <header class="head">
        <!-- First focus goes to the title, not to the first button there happens to be. -->
        <h2 id="coach-title" tabindex="-1" autofocus>{{ words.title }}</h2>
        <button type="button" class="someone" (click)="store.showDistress()">
          {{ words.someone }}
        </button>
        <button type="button" class="x" [attr.aria-label]="words.close" (click)="close()">
          <app-icon name="close" [size]="20" />
        </button>
      </header>

      @if (store.distress()) {
        <div class="scroll">
          <app-distress-panel
            [supportContact]="status().supportContact ?? null"
            (toCoach)="store.leaveDistress()"
            (toReport)="leaveTo('report')"
            (toGuide)="leaveTo('guide')"
          />
        </div>
      } @else if (!store.noticeSeen()) {
        <div class="scroll">
          <section class="notice" aria-label="Notice" data-testid="coach-notice">
            @for (sentence of notice(); track sentence) {
              <p>{{ sentence }}</p>
            }
            <button type="button" class="btn primary" (click)="store.acceptNotice()">
              {{ words.start }}
            </button>
          </section>
        </div>
      } @else {
        <div #scroll class="scroll talk">
          @if (store.items().length === 0) {
            <section class="opening" data-testid="coach-opening">
              @if (opening().length) {
                <dl class="facts">
                  @for (fact of opening(); track fact.label) {
                    <div>
                      <dt>{{ fact.label }}</dt>
                      <dd>
                        <span>{{ fact.title }}</span><b>{{ fact.figure }}</b>
                      </dd>
                    </div>
                  }
                </dl>
              }
            </section>
          }
          <div class="said" aria-live="polite" [attr.aria-busy]="store.waiting()">
            @for (item of store.items(); track $index) {
              @if (item.kind === 'reader') {
                <p class="mine"><span class="vh">{{ words.you }}: </span>{{ item.text }}</p>
              } @else {
                <app-coach-reply [item]="item" />
              }
            }
            @if (store.waiting()) {
              <p class="dots" data-testid="coach-waiting">
                <span class="vh">{{ words.waiting }}</span>
                <i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i>
              </p>
            }
          </div>
          @if (store.partial()) {
            <p class="quiet">{{ words.partial }}</p>
          }
          @if (refusal(); as refusal) {
            <div class="stop" role="alert" data-testid="coach-refused">
              <p>{{ refusal.line }}</p>
              <div class="acts">
                @if (refusal.retry) {
                  <button type="button" class="btn secondary" (click)="store.retry()">
                    {{ words.tryAgain }}
                  </button>
                }
                <button type="button" class="btn primary" (click)="leaveTo('guide')">
                  {{ words.toGuide }}
                </button>
              </div>
            </div>
          }
          @if (store.askUseful()) {
            <div class="useful" data-testid="coach-useful">
              <span>{{ words.useful }}</span>
              <button type="button" class="chip" (click)="store.answerUseful(true)">
                {{ words.yes }}
              </button>
              <button type="button" class="chip" (click)="store.answerUseful(false)">
                {{ words.no }}
              </button>
            </div>
          } @else if (store.thanked()) {
            <p class="quiet" role="status">{{ words.thanks }}</p>
          }
        </div>

        @if (!ended()) {
          <footer class="foot">
            <!-- The four ways in stay for the whole conversation. While the
                 reader types they step aside: under a phone's keyboard the
                 room is the conversation's. -->
            @if (!typing()) {
              <div
                class="chips"
                [class.row]="store.items().length > 0"
                role="group"
                [attr.aria-label]="words.start"
                data-testid="coach-chips"
              >
                @for (choice of choices; track choice) {
                  <button
                    type="button"
                    class="chip"
                    [disabled]="store.waiting()"
                    (click)="choose(choice)"
                  >
                    {{ choiceLabel[choice] }}
                  </button>
                }
                @if (store.items().length > 0) {
                  <button type="button" class="chip" (click)="plan()">
                    <app-icon name="milestone" [size]="16" />{{ words.plan }}
                  </button>
                }
              </div>
            }
            <form class="composer" (submit)="send($event)">
              <textarea
                #box
                name="coach-message"
                rows="1"
                autocomplete="off"
                [attr.aria-label]="words.message"
                [attr.placeholder]="words.message"
                [attr.maxlength]="max"
                [value]="draft()"
                (input)="typed($event)"
                (focus)="focused.set(true)"
                (blur)="focused.set(false)"
                (keydown.enter)="enter($event)"
              ></textarea>
              @if (draft().length >= countFrom) {
                <span class="count" aria-live="polite">{{ draft().length }} / {{ max }}</span>
              }
              <button
                type="submit"
                class="send"
                [attr.aria-label]="words.send"
                [disabled]="store.waiting() || draft().trim() === ''"
              >
                <app-icon name="submit" [size]="20" />
              </button>
            </form>
          </footer>
        }
      }
    </dialog>
  `,
  styleUrl: './coach.component.scss',
})
export class CoachComponent {
  readonly cycleId = input.required<string>();
  readonly report = input.required<RateeReportDetail>();
  /** Who runs the model and whom the organisation named, as the status gave them. */
  readonly status = input.required<CoachStatus>();
  readonly open = model(false);
  /** The reader asked for the guide: the page shows it. */
  readonly toGuide = output<void>();
  /** The reader asked for the plan: the page shows the guide's own. */
  readonly toPlan = output<void>();
  /** The coach answered at least once: a plan copied now says so. */
  readonly used = output<void>();
  /** A switch was turned off in mid conversation. */
  readonly off = output<void>();

  protected readonly store = inject(CoachStore);
  private readonly document = inject(DOCUMENT);
  private readonly sheet = viewChild<ElementRef<HTMLDialogElement>>('sheet');
  private readonly scroll = viewChild<ElementRef<HTMLElement>>('scroll');

  protected readonly words = COACH;
  protected readonly choices = COACH_CHOICES;
  protected readonly choiceLabel = CHOICE_LABEL;
  protected readonly max = COACH_MESSAGE_MAX;
  protected readonly countFrom = COUNT_FROM;
  protected readonly draft = signal('');
  protected readonly focused = signal(false);
  /** How much of the window a keyboard on the screen covers, in pixels. */
  private readonly covered = signal(0);
  /** The reader is writing: something is in the box, or the box is in use above a keyboard. */
  protected readonly typing = computed(
    () => this.draft().trim() !== '' || (this.focused() && this.covered() > 0),
  );

  protected readonly notice = computed(() => {
    const { providerName, providerPlaces, retentionLine } = this.status();
    const provider: CoachProvider = {
      providerName: providerName ?? '',
      providerPlaces: providerPlaces ?? '',
      retentionLine: retentionLine ?? '',
    };
    return noticeSentences(provider);
  });

  /** A short opening from the reader's own report, worked out on the device: the highest and the lowest question. */
  protected readonly opening = computed(() => {
    const guide = assistGuide.guidedReading(this.report());
    const [highest] = guide.strengths;
    const [lowest] = guide.lowest;
    return [
      ...(highest ? [{ label: COACH.highest, ...highest }] : []),
      ...(lowest ? [{ label: COACH.lowest, ...lowest }] : []),
    ];
  });

  /** Why the last turn was not answered, in one line, and whether it may be tried again. */
  protected readonly refusal = computed(() => {
    const code = this.store.refused();
    return code === null || this.store.waiting()
      ? null
      : { line: REFUSED[code], retry: CAN_RETRY.has(code) };
  });

  /** A limit or a report too large: nothing more can be sent today, so the composer goes. */
  protected readonly ended = computed(() => {
    const code = this.store.refused();
    return code !== null && !CAN_RETRY.has(code) && !this.store.waiting();
  });

  constructor() {
    // A keyboard on the screen does not shorten the page on a phone: it
    // covers the bottom of it, composer and all. The part of the window
    // that can be seen is asked for, and the sheet is fitted into it.
    const view = this.document.defaultView;
    const seen = view?.visualViewport;
    if (view && seen) {
      const fit = () => {
        const element = this.sheet()?.nativeElement;
        const under = Math.max(0, Math.round(view.innerHeight - seen.height - seen.offsetTop));
        this.covered.set(under > 40 ? under : 0);
        element?.style.setProperty('--coach-lift', `${under > 40 ? under : 0}px`);
        element?.style.setProperty('--coach-room', `${Math.round(seen.height)}px`);
      };
      seen.addEventListener('resize', fit);
      seen.addEventListener('scroll', fit);
      inject(DestroyRef).onDestroy(() => {
        seen.removeEventListener('resize', fit);
        seen.removeEventListener('scroll', fit);
      });
      effect(() => {
        if (this.open() && this.sheet()) {
          untracked(fit);
        }
      });
    }
    effect(() => {
      const [cycleId, report] = [this.cycleId(), this.report()];
      untracked(() => this.store.about(cycleId, report));
    });
    effect(() => {
      const element = this.sheet()?.nativeElement;
      const open = this.open();
      if (!element) {
        return;
      }
      untracked(() => {
        if (open && !element.open) {
          // Beside the report on a desk, where both stay in use; over it on a phone.
          if (this.document.defaultView?.matchMedia?.(BESIDE).matches) {
            element.show?.();
          } else {
            element.showModal?.();
          }
        } else if (!open && element.open) {
          element.close();
        }
      });
    });
    effect(() => {
      if (this.store.off()) {
        untracked(() => {
          this.open.set(false);
          this.off.emit();
        });
      }
    });
    let answered = false;
    effect(() => {
      const replies = this.store.items().some(({ kind }) => kind === 'coach');
      if (replies && !answered) {
        answered = true;
        untracked(() => this.used.emit());
      }
    });
    // What was just said is brought into view.
    effect(() => {
      this.store.items();
      this.store.waiting();
      this.store.refused();
      const element = this.scroll()?.nativeElement;
      if (element) {
        queueMicrotask(() =>
          element.scrollTo?.({ top: element.scrollHeight, behavior: 'smooth' }),
        );
      }
    });
  }

  /** Closed, the coach is put back as it was found: no panel, nothing half typed. */
  protected close(): void {
    this.store.leaveDistress();
    this.clear();
    this.open.set(false);
  }

  private clear(): void {
    this.draft.set('');
    const box = this.sheet()?.nativeElement.querySelector('textarea');
    if (box) {
      box.value = '';
      box.style.height = 'auto';
    }
  }

  /** Out of the coach, to the guide or to the report: the panel for distress is put away with it. */
  protected leaveTo(where: 'guide' | 'report'): void {
    this.store.leaveDistress();
    this.clear();
    this.open.set(false);
    if (where === 'guide') {
      this.toGuide.emit();
    }
  }

  protected plan(): void {
    this.toPlan.emit();
  }

  protected choose(choice: CoachChoice): void {
    void this.store.choose(choice);
  }

  protected typed(event: Event): void {
    const box = event.target as HTMLTextAreaElement;
    this.draft.set(box.value);
    // Grows with what is typed, to four lines.
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight, 112)}px`;
  }

  /** Enter sends; with Shift it is a new line. */
  protected enter(event: Event): void {
    const key = event as KeyboardEvent;
    if (!key.shiftKey && !key.isComposing) {
      this.send(event);
    }
  }

  protected send(event: Event): void {
    event.preventDefault();
    const text = this.draft();
    if (text.trim() === '' || this.store.waiting()) {
      return;
    }
    // A message the device's check stopped is sent nowhere and joins no
    // conversation. It stays in the box, on this device, in case the check
    // was wrong: the reader may come back to it, change it or delete it.
    // Closing the coach empties the box.
    if (this.store.stops(text)) {
      this.store.showDistress();
      return;
    }
    this.clear();
    void this.store.send(text);
  }
}
