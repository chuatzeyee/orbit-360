import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
  model,
} from '@angular/core';
import { AvatarComponent, Who } from '../avatar/avatar.component';
import { uniqueName } from '../choice/unique-name';
import { IconComponent } from '../icon/icon.component';
import { ScaleComponent } from './scale.component';
import { SliderComponent } from './slider.component';
import { StarsComponent } from './stars.component';

const NO_BREAK_SPACE = '\u00a0';

/**
 * One reviewee's answer to one question on the multi-reviewee form (the design;, built by the review sessions feature): the reviewee's identity, one control,
 * and what it holds in words. It carries `data-who`, which gives everything inside it
 * the reviewee colour of that position. The colour and the initials never stand
 * alone: the full name is in words in the cell at every width.
 *
 * With `display` set the control is the rating input of that kind. Without it the
 * cell holds a control the screen projects, such as the options of a multiple-choice
 * question, and `caption` says in words what that control holds.
 *
 * The cell lays itself out from the width of the nearest container named `sheet`. Above 959 pixels of sheet the reviewees are
 * columns: the control with its caption, which opens with the name. Below that each
 * reviewee is a row: avatar and name, what was chosen beneath them, the control
 * beside them; on a phone the control is by the thumb; under 340 pixels it is beneath.
 * The document is the same in every layout: identity, value, control.
 */
@Component({
  selector: 'app-answer-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The rules reach the rating input inside, which the shared styles draw.
  encapsulation: ViewEncapsulation.None,
  imports: [
    AvatarComponent,
    IconComponent,
    ScaleComponent,
    SliderComponent,
    StarsComponent,
  ],
  host: {
    class: 'cell',
    '[class.cell-rating]': '!!display()',
    '[class.cell-scale]': "display() === 'NUMERIC'",
    '[class.cell-wide]': "!display() || display() === 'SLIDER'",
    '[class.missing]': 'missing()',
    '[attr.data-who]': 'who()',
  },
  template: `
    <p class="cell-id">
      <app-avatar size="sm" [name]="person()" [who]="who()" />
      <span>{{ person() }}</span>
    </p>
    @if (said()) {
      <p class="cell-said" [class.empty]="empty()">
        @if (missing()) {
          <app-icon name="warning" [size]="16" />
        }
        {{ said() }}
      </p>
    }
    @switch (display()) {
      @case ('STARS') {
        <app-stars
          [label]="label()"
          [min]="min()"
          [max]="max()"
          [(value)]="value"
          [valueWords]="valueWords()"
          [person]="person()"
          [who]="who()"
          [invalid]="invalid()"
          [readonly]="readonly()"
          [fieldId]="fieldId()"
        />
      }
      @case ('NUMERIC') {
        <app-scale
          [round]="round()"
          [label]="label()"
          [min]="min()"
          [max]="max()"
          [(value)]="value"
          [valueWords]="valueWords()"
          [person]="person()"
          [who]="who()"
          [invalid]="invalid()"
          [readonly]="readonly()"
          [fieldId]="fieldId()"
        />
      }
      @case ('SLIDER') {
        <app-slider
          [label]="label()"
          [min]="min()"
          [max]="max()"
          [minLabel]="minLabel()"
          [maxLabel]="maxLabel()"
          [(value)]="value"
          [valueWords]="valueWords()"
          [person]="person()"
          [who]="who()"
          [invalid]="invalid()"
          [readonly]="readonly()"
          [fieldId]="fieldId()"
        />
      }
      @default {
        <div class="cell-ctl"><ng-content /></div>
      }
    }
  `,
  styles: `
    .cell {
      min-width: 0;
    }

    .cell-id {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: 600 0.9375rem/1.3 var(--font-body);
      color: var(--ink);
    }

    .cell-said {
      font: var(--type-dense);
      color: var(--ink-2);
    }

    .cell-said.empty {
      color: var(--ink-3);
    }

    .cell-said .ico {
      display: inline-block;
      vertical-align: -2px;
      margin-right: 3px;
    }

    .cell.missing > .cell-said {
      color: var(--bad);
      font-weight: 500;
    }

    /* Columns. A rating's own caption opens with the name, so the identity above
       it is kept for assistive technology only and the cell's line gives way. */
    .cell-rating > .cell-id {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    .cell-rating > .cell-said {
      display: none;
    }

    /* The caption wraps as one sentence, the name with what was chosen. */
    .cell .rating .cap {
      display: block;
    }

    .cell .rating .cap .ico {
      display: inline-block;
      vertical-align: -2px;
      margin-right: 3px;
    }

    .cell-wide > .cell-id {
      margin-bottom: var(--space-1);
    }

    .cell-wide > .cell-said {
      order: 1;
      margin-top: var(--space-1);
    }

    .cell-wide:not(.cell-rating) {
      display: flex;
      flex-direction: column;
    }

    /* Rows: the reviewee on the left, what was chosen beneath the name, the control
       beside them. */
    @container sheet (max-width: 959px) {
      .cell,
      .cell-wide:not(.cell-rating) {
        display: grid;
        grid-template-columns: 200px minmax(0, 1fr);
        grid-template-areas: 'id ctl' 'said ctl';
        column-gap: var(--space-4);
        align-items: center;
        padding: var(--space-2) 0;
        border-top: var(--border-hair);
      }

      .cell > .cell-id {
        grid-area: id;
        align-self: end;
        position: static;
        width: auto;
        height: auto;
        overflow: visible;
        clip-path: none;
        margin: 0;
      }

      .cell > .cell-said {
        grid-area: said;
        align-self: start;
        display: block;
        order: 0;
        margin: 0 0 0 36px;
      }

      .cell > .rating,
      .cell > .cell-ctl {
        grid-area: ctl;
      }

      /* With nothing to say beneath the name, the name stands level with the control. */
      .cell:not(:has(> .cell-said)) > .cell-id {
        grid-row: 1 / -1;
        align-self: center;
      }

      .cell .rating .cap {
        display: none;
      }

      .cell .stars {
        margin-left: 0;
      }
    }

    /* A phone: the control by the thumb; one that needs the width goes beneath. */
    @container sheet (max-width: 667px) {
      .cell {
        grid-template-columns: minmax(0, 1fr) 226px;
        column-gap: var(--space-3);
        padding: var(--space-1) 0;
      }

      .cell > .cell-id {
        font-size: 0.875rem;
      }

      .cell-scale {
        padding: 6px 0;
      }

      .cell-scale > .cell-id {
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-1);
      }

      .cell-scale > .cell-said {
        margin-left: 0;
      }

      .cell .stars {
        justify-content: flex-end;
      }

      .cell .scale {
        margin-left: auto;
      }

      .cell.cell-wide,
      .cell-wide:not(.cell-rating) {
        grid-template-columns: minmax(0, 1fr);
        grid-template-areas: 'id' 'said' 'ctl';
        row-gap: var(--space-1);
        padding: var(--space-2) 0;
      }

      .cell-wide:not(:has(> .cell-said)) > .cell-id {
        grid-row: auto;
      }
    }

    /* Under 340 pixels: name and value on one line, the control beneath. */
    @container sheet (max-width: 339px) {
      .cell {
        grid-template-columns: minmax(0, 1fr) auto;
        grid-template-areas: 'id said' 'ctl ctl';
        row-gap: var(--space-1);
      }

      .cell > .cell-said,
      .cell-scale > .cell-said {
        align-self: center;
        margin: 0;
        text-align: right;
      }

      .cell-scale > .cell-id {
        flex-direction: row;
        align-items: center;
        gap: var(--space-2);
      }

      .cell .stars {
        justify-content: flex-start;
        margin-left: -7px;
      }

      .cell .scale {
        margin-left: 0;
      }
    }
  `,
})
export class AnswerCellComponent {
  /** The reviewee's full name. */
  readonly person = input.required<string>();
  /** The reviewee's position in the review session, which gives the colour. */
  readonly who = input.required<Who>();
  /** How a rating is shown. Without it the cell holds the control that is projected. */
  readonly display = input<'STARS' | 'NUMERIC' | 'SLIDER'>();
  /** The rating's accessible name: the reviewee's full name, then the question. */
  readonly label = input('');
  /** The lowest and highest values of the question's own scale. */
  readonly min = input(1);
  readonly max = input(5);
  /** What the two ends of a slider's scale mean. */
  readonly minLabel = input('');
  readonly maxLabel = input('');
  /** The chosen rating, or null while there is none. */
  readonly value = model<number | null>(null);
  /** The words of a value ("Often"). Without it a value reads "4 of 5". */
  readonly valueWords = input<(value: number) => string>();
  /** The answer is required and the person has tried to move on without it. */
  readonly invalid = input(false);
  /** Submitted: the answer is kept and nothing can be changed. */
  readonly readonly = input(false);
  /** The `id` of the rating's control that takes focus, which a link of an error summary leads to. */
  readonly fieldId = input(uniqueName('answer'));
  /** Round 48-pixel scale targets, for a row of the review-session matrix. */
  readonly round = input(false);
  /** What a projected control holds, in words; '' where the control says it itself. */
  readonly caption = input('');

  /** A rating is missing only while there is none; of a projected control the screen says. */
  protected readonly missing = computed(
    () => this.invalid() && (!this.display() || this.value() === null),
  );
  protected readonly empty = computed(
    () => !!this.display() && this.value() === null && !this.missing(),
  );

  /** What the cell holds, in words, as the rating input's own caption says it. */
  protected readonly said = computed(() => {
    if (!this.display()) {
      return this.caption();
    }
    const value = this.value();
    if (value === null) {
      return this.missing() ? 'Answer needed' : 'Not rated yet';
    }
    return (
      this.valueWords()?.(value) ??
      [value, 'of', this.max()].join(NO_BREAK_SPACE)
    );
  });
}
