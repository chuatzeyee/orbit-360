import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { RateeReportDetail, RaterGroupType } from '@orbit360/contract';
import { assistGuide } from '@orbit360/engine';
import { IconComponent, todayInProductTime, formatDateOnly } from '../../../shared/ui';
import { COACH, PLAN_LINE } from '../coach/coach.words';

const STEP_NAME: Readonly<Record<assistGuide.GuideStep, string>> = {
  STRENGTHS: 'Strengths',
  GAPS: 'Gaps',
  SPREAD: 'Spread',
  COMMENTS: 'Comments',
  PLAN: 'Plan',
};

const GROUP: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'Self',
  MANAGER: 'Manager',
  PEER: 'Peers',
  DIRECT_REPORT: 'Direct reports',
};

/** How text reaches the clipboard and paper. Replaced in tests. */
export interface PlanOut {
  copy(text: string): Promise<void>;
  print(text: string): void;
}

const BROWSER: PlanOut = {
  copy: (text) => navigator.clipboard.writeText(text),
  print: (text) => {
    const sheet = window.open('', '_blank');
    if (!sheet) {
      return;
    }
    const pre = sheet.document.createElement('pre');
    pre.textContent = text;
    pre.style.font = '14px/1.6 sans-serif';
    pre.style.whiteSpace = 'pre-wrap';
    sheet.document.body.append(pre);
    sheet.print();
  },
};

/**
 * A guided reading of a person's own report, worked out on the device from
 * the report already on the page. It sends nothing and keeps nothing: the
 * plan lives in this component and is gone when it closes, unless copied or
 * printed.
 */
@Component({
  selector: 'app-report-guide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, NgTemplateOutlet],
  template: `
    @let guide = reading();
    <section class="card pad guide" aria-labelledby="guide-title">
      <header class="head">
        <h2 id="guide-title">Guide</h2>
        <span class="ways">
          @if (coach()) {
            <button type="button" class="btn secondary sm talk" (click)="talk.emit()">
              <app-icon name="comment" [size]="16" />{{ talkLabel }}
            </button>
          }
          <button type="button" class="btn quiet sm" (click)="close()">
            <app-icon name="close" [size]="16" />Close
          </button>
        </span>
      </header>
      @if (leaving()) {
        <div class="leave" role="alertdialog" aria-labelledby="guide-leave">
          <p id="guide-leave">The plan is not saved. Close without copying it?</p>
          <div class="acts">
            <button type="button" class="btn danger sm" (click)="closed.emit()">
              Close and discard
            </button>
            <button type="button" class="btn secondary sm" (click)="leaving.set(false)">
              Keep writing
            </button>
          </div>
        </div>
      }

      <div class="steps" role="tablist" aria-label="Guide">
        @for (each of steps; track each) {
          <button
            type="button"
            role="tab"
            class="step"
            [attr.aria-selected]="step() === each"
            [class.on]="step() === each"
            (click)="step.set(each)"
          >
            {{ name[each] }}
          </button>
        }
      </div>

      <div class="body" role="tabpanel" [attr.data-step]="step()">
        @switch (step()) {
          @case ('STRENGTHS') {
            @if (guide.strengths.length) {
              <h3>Highest</h3>
              <ul class="items">
                @for (item of guide.strengths; track item.key) {
                  <li><b>{{ item.title }}</b><span>{{ item.figure }}</span></li>
                }
              </ul>
              <ul class="asks">
                @for (ask of guide.questions.strengths; track ask) {
                  <li>{{ ask }}</li>
                }
              </ul>
            } @else {
              <p class="none">Too few rated questions to compare</p>
            }
            @if (guide.lowest.length) {
              <h3>Lowest</h3>
              <ul class="items">
                @for (item of guide.lowest; track item.key) {
                  <li>
                    <b>{{ item.title }}</b><span>{{ item.figure }}</span>
                    <ng-container
                      *ngTemplateOutlet="
                        pick;
                        context: { key: 'L' + item.key, line: item.title + ', ' + item.figure }
                      "
                    />
                  </li>
                }
              </ul>
              <ul class="asks">
                @for (ask of guide.questions.lowest; track ask) {
                  <li>{{ ask }}</li>
                }
              </ul>
            }
          }
          @case ('GAPS') {
            @if (!guide.hasSelf) {
              <p class="none">No self rating</p>
            } @else {
              @for (gap of guide.gaps; track gap.questionId + gap.group) {
                <div class="gap">
                  <b>{{ gap.title }}</b>
                  <span>{{ gapLine(gap) }}</span>
                  <ng-container
                    *ngTemplateOutlet="
                      pick;
                      context: {
                        key: 'G' + gap.questionId + gap.group,
                        line: gap.title + ', ' + gapLine(gap),
                      }
                    "
                  />
                </div>
              } @empty {
                <p class="none">No gap of a step or more</p>
              }
              @if (higher()) {
                <h3>Where you rate yourself higher</h3>
                <ul class="asks">
                  @for (ask of guide.questions.gapHigher; track ask) {
                    <li>{{ ask }}</li>
                  }
                </ul>
              }
              @if (lower()) {
                <h3>Where others rate you higher</h3>
                <ul class="asks">
                  @for (ask of guide.questions.gapLower; track ask) {
                    <li>{{ ask }}</li>
                  }
                </ul>
              }
            }
            @for (hidden of guide.withheld; track hidden) {
              <p class="none" data-testid="withheld">{{ group[hidden] }} not shown</p>
            }
          }
          @case ('SPREAD') {
            <ul class="items">
              @for (spread of guide.spread; track spread.questionId + spread.group) {
                <li>
                  <b>{{ spread.title }}</b><span>{{ spreadLine(spread) }}</span>
                  <ng-container
                    *ngTemplateOutlet="
                      pick;
                      context: {
                        key: 'S' + spread.questionId + spread.group,
                        line: spread.title + ', ' + spreadLine(spread),
                      }
                    "
                  />
                </li>
              } @empty {
                <li class="none">No wide spread</li>
              }
            </ul>
            @if (guide.spread.length) {
              <ul class="asks">
                @for (ask of guide.questions.spread; track ask) {
                  <li>{{ ask }}</li>
                }
              </ul>
            }
          }
          @case ('COMMENTS') {
            @for (question of comments(); track question.id) {
              <div class="said">
                <b>{{ question.title }}</b>
                @for (from of question.groups; track from.type) {
                  <h3>{{ group[from.type] }}</h3>
                  <ul class="quotes">
                    @for (comment of from.comments; track $index) {
                      <li>{{ comment }}</li>
                    }
                  </ul>
                }
              </div>
            } @empty {
              <p class="none">No comments shown</p>
            }
            @if (guide.comments.length) {
              <ul class="asks">
                @for (ask of guide.questions.comments; track ask) {
                  <li>{{ ask }}</li>
                }
              </ul>
            }
          }
          @case ('PLAN') {
            <div class="plan">
              @if (carried().length) {
                <aside class="carried" aria-labelledby="guide-carried">
                  <h3 id="guide-carried">From your report</h3>
                  <ul>
                    @for (line of carried(); track line) {
                      <li>{{ line }}</li>
                    }
                  </ul>
                </aside>
              }
              <div class="write">
                <fieldset>
                  <legend>Goals</legend>
                  @for (goal of goals(); track $index) {
                    <textarea
                      rows="2"
                      [attr.aria-label]="'Goal ' + ($index + 1)"
                      [attr.maxlength]="limits.characters"
                      [value]="goal"
                      (input)="type(goals, $index, $event)"
                    ></textarea>
                  }
                </fieldset>
                <fieldset>
                  <legend>Questions for my manager</legend>
                  @for (ask of asks(); track $index) {
                    <textarea
                      rows="2"
                      [attr.aria-label]="'Question ' + ($index + 1)"
                      [attr.maxlength]="limits.characters"
                      [value]="ask"
                      (input)="type(asks, $index, $event)"
                    ></textarea>
                  }
                </fieldset>
              </div>
            </div>
            <p class="rule">Not saved in Orbit</p>
            <div class="acts">
              <button type="button" class="btn primary" [disabled]="empty()" (click)="copy()">
                <app-icon name="copy" [size]="18" />{{
                  copied() ? 'Copied' : coached() ? 'Copy my plan' : 'Copy'
                }}
              </button>
              <button
                type="button"
                class="btn secondary"
                [disabled]="empty()"
                (click)="print()"
              >
                <app-icon name="print" [size]="18" />Print
              </button>
            </div>
          }
        }
      </div>
    </section>

    <ng-template #pick let-key="key" let-line="line">
      <button
        type="button"
        class="pick"
        [attr.aria-pressed]="picked().has(key)"
        (click)="toggle(key, line)"
      >
        <app-icon [name]="picked().has(key) ? 'check' : 'add'" [size]="16" />
        {{ picked().has(key) ? 'In plan' : 'Add to plan' }}
      </button>
    </ng-template>
  `,
  styles: `
    .guide {
      display: grid;
      gap: var(--space-4);
      margin-bottom: var(--space-5);
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }
    .ways {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }
    h2 {
      margin: 0;
      font: var(--type-title);
    }
    h3 {
      margin: 0;
      color: var(--ink-3);
      font: var(--type-small);
      font-weight: 650;
    }
    .steps {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .step {
      min-height: 2.25rem;
      padding: 0 var(--space-4);
      border: var(--border-hair);
      border-radius: 999px;
      background: none;
      color: var(--ink-2);
      font: inherit;
      cursor: pointer;
    }
    .step.on {
      border-color: var(--primary);
      background: var(--primary);
      color: var(--on-primary);
    }
    .body {
      display: grid;
      gap: var(--space-3);
    }
    ul {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .items li,
    .gap {
      display: grid;
      gap: var(--space-1);
      padding: var(--space-3);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
    }
    .items span,
    .gap span {
      color: var(--ink-2);
    }
    .asks {
      padding-left: var(--space-3);
      border-left: 2px solid var(--primary);
    }
    .gap .asks {
      margin-top: var(--space-2);
    }
    .none,
    .rule {
      margin: 0;
      color: var(--ink-3);
    }
    .items .none {
      background: none;
      padding: 0;
    }
    fieldset {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      margin-bottom: var(--space-2);
      font-weight: 650;
    }
    textarea {
      min-height: 4rem;
      padding: var(--space-2) var(--space-3);
      border: var(--border-hair);
      border-radius: var(--radius-control);
      background: var(--paper);
      color: var(--ink);
      font: inherit;
      resize: vertical;
    }
    .plan {
      display: grid;
      gap: var(--space-4);
    }
    .write {
      display: grid;
      gap: var(--space-4);
      min-width: 0;
    }
    .carried {
      display: grid;
      gap: var(--space-2);
      align-content: start;
      padding: var(--space-3);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
    }
    .carried li {
      color: var(--ink-2);
      overflow-wrap: anywhere;
    }
    @media (min-width: 900px) {
      .plan:has(.carried) {
        grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
      }
    }
    .pick {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      justify-self: start;
      min-height: 2rem;
      padding: 0 var(--space-3);
      border: var(--border-hair);
      border-radius: 999px;
      background: none;
      color: var(--ink-2);
      font: var(--type-small);
      cursor: pointer;
    }
    .pick[aria-pressed='true'] {
      border-color: var(--primary);
      color: var(--primary);
    }
    .said {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-3);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
    }
    .quotes li {
      padding-left: var(--space-3);
      border-left: 2px solid var(--line, currentColor);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .leave {
      display: grid;
      gap: var(--space-3);
      padding: var(--space-3);
      border: var(--border-hair);
      border-radius: var(--radius-control);
    }
    .leave p {
      margin: 0;
    }
    .acts {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
  `,
})
export class ReportGuideComponent {
  readonly report = input.required<RateeReportDetail>();
  readonly out = input<PlanOut>(BROWSER);
  /** The coach is offered for this report: the way to it is shown. Nothing is drawn where it is not. */
  readonly coach = input(false);
  /** The reader talked the report through with the coach: a plan taken away says so in its first line. */
  readonly coached = input(false);
  readonly closed = output<void>();
  /** The reader asked for the coach. */
  readonly talk = output<void>();

  protected readonly talkLabel = COACH.open;

  protected readonly steps = assistGuide.GUIDE_STEPS;
  protected readonly name = STEP_NAME;
  protected readonly group = GROUP;
  protected readonly limits = assistGuide.PLAN_LIMITS;

  protected readonly step = signal<assistGuide.GuideStep>('STRENGTHS');
  protected readonly reading = computed(() =>
    assistGuide.guidedReading(this.report()),
  );
  protected readonly goals = signal<readonly string[]>(
    Array(assistGuide.PLAN_LIMITS.goals).fill(''),
  );
  protected readonly asks = signal<readonly string[]>(
    Array(assistGuide.PLAN_LIMITS.questions).fill(''),
  );
  protected readonly copied = signal(false);

  protected readonly empty = computed(() =>
    [...this.goals(), ...this.asks()].every((line) => line.trim() === ''),
  );
  protected readonly text = computed(() => {
    const plan = assistGuide.planText(
      this.report().cycle.name,
      formatDateOnly(todayInProductTime()),
      { goals: this.goals(), questions: this.asks() },
    );
    // The plan holds what the reader typed and nothing of a comment. Written
    // beside the coach, it says so first, so nobody takes it for feedback.
    return this.coached() ? `${PLAN_LINE}\n\n${plan}` : plan;
  });

  /** What the reader marked on the way, by key, as the line the plan shows beside the boxes. */
  protected readonly picked = signal<ReadonlyMap<string, string>>(new Map());
  /** Close was pressed over a plan that was typed and not taken away. */
  protected readonly leaving = signal(false);
  private taken = false;

  protected readonly higher = computed(() =>
    this.reading().gaps.some(({ direction }) => direction === 'HIGHER'),
  );
  protected readonly lower = computed(() =>
    this.reading().gaps.some(({ direction }) => direction === 'LOWER'),
  );

  /**
   * The released comments of the report, exactly as the report holds them,
   * under their question and their group. Nothing is chosen, shortened or
   * reworded, and a group that is not released is not mentioned here.
   */
  protected readonly comments = computed(() =>
    this.report().questions.flatMap((question) => {
      if (question.type !== 'TEXT') {
        return [];
      }
      const groups = question.cells.flatMap((cell) =>
        cell.outcome === 'RELEASED' && cell.comments.length > 0
          ? [{ type: cell.raterGroupType, comments: cell.comments }]
          : [],
      );
      return groups.length > 0
        ? [{ id: question.id, title: question.title, groups }]
        : [];
    }),
  );

  /** What stands beside the plan: what the reader marked, or the gaps and the lowest where nothing was. */
  protected readonly carried = computed<readonly string[]>(() => {
    const marked = [...this.picked().values()];
    if (marked.length > 0) {
      return marked;
    }
    const guide = this.reading();
    return [
      ...guide.gaps.map((gap) => `${gap.title}, ${this.gapLine(gap)}`),
      ...guide.lowest.map((item) => `${item.title}, ${item.figure}`),
    ].slice(0, 4);
  });

  protected gapLine(gap: assistGuide.GuideGap): string {
    return `Self ${gap.self}, ${GROUP[gap.group]} ${gap.other}`;
  }

  protected spreadLine(spread: assistGuide.GuideSpread): string {
    return `${GROUP[spread.group]}, ${spread.lowest} to ${spread.highest}`;
  }

  /** Shows the plan: where the coach leads when the reader is ready to write. */
  showPlan(): void {
    this.step.set('PLAN');
  }

  protected toggle(key: string, line: string): void {
    this.picked.update((before) => {
      const after = new Map(before);
      if (!after.delete(key)) {
        after.set(key, line);
      }
      return after;
    });
  }

  protected close(): void {
    if (this.empty() || this.taken) {
      this.closed.emit();
    } else {
      this.leaving.set(true);
    }
  }

  protected print(): void {
    this.out().print(this.text());
    this.taken = true;
  }

  protected type(
    list: ReturnType<typeof signal<readonly string[]>>,
    at: number,
    event: Event,
  ): void {
    const value = (event.target as HTMLTextAreaElement).value;
    list.update((lines) => lines.map((line, i) => (i === at ? value : line)));
    this.copied.set(false);
    this.taken = false;
  }

  protected async copy(): Promise<void> {
    try {
      await this.out().copy(this.text());
      this.copied.set(true);
      this.taken = true;
    } catch {
      this.copied.set(false);
    }
  }
}
