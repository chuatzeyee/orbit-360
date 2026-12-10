import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import type { RatingQuestion } from '@orbit360/contract';
import {
  IconComponent,
  ScaleComponent,
  SliderComponent,
  StarsComponent,
  type Who,
} from '../../../../shared/ui';
import { NO_ANSWER, type AnswerValue, rating } from '../answers';

/**
 * The answer to a rating question, for one ratee: the stars, numbered buttons or
 * slider, as the survey version's rating display says, on the question's own scale. The value is nothing until the rater chooses one.
 *
 * The inputs do not yet take a scale's step: a scale with a step above
 * 1 is drawn with every whole value between its ends.
 */
@Component({
  selector: 'app-rating-answer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, ScaleComponent, SliderComponent, StarsComponent],
  template: `
    @switch (question().ratingDisplay) {
      @case ('STARS') {
        <app-stars
          [label]="label()"
          [min]="question().scale.min"
          [max]="question().scale.max"
          [value]="chosen()"
          (valueChange)="take($event)"
          [invalid]="!!error()"
          [readonly]="readonly()"
          [person]="person()"
          [who]="who()"
        />
      }
      @case ('NUMERIC') {
        <app-scale
          [label]="label()"
          [min]="question().scale.min"
          [max]="question().scale.max"
          [value]="chosen()"
          (valueChange)="take($event)"
          [invalid]="!!error()"
          [readonly]="readonly()"
          [person]="person()"
          [who]="who()"
        />
      }
      @case ('SLIDER') {
        <app-slider
          [label]="label()"
          [min]="question().scale.min"
          [max]="question().scale.max"
          [minLabel]="question().scale.minLabel ?? ''"
          [maxLabel]="question().scale.maxLabel ?? ''"
          [value]="chosen()"
          (valueChange)="take($event)"
          [invalid]="!!error()"
          [readonly]="readonly()"
          [person]="person()"
          [who]="who()"
        />
      }
    }
    @if (error() && chosen() !== null) {
      <!-- A missing answer is said by the control's own caption; anything else is said here. -->
      <p class="field-error">
        <app-icon name="warning" [size]="16" />
        {{ error() }}
      </p>
    }
  `,
})
export class RatingAnswerComponent {
  readonly question = input.required<RatingQuestion>();
  /** The control's accessible name: the question's wording, after the ratee's name on a form for several. */
  readonly label = input.required<string>();
  readonly value = model<AnswerValue>(NO_ANSWER);
  /** What is wrong with the answer, in a sentence; '' when nothing is. */
  readonly error = input('');
  readonly readonly = input(false);
  /** A ratee's full name, which then opens the caption. */
  readonly person = input('');
  /** The ratee's colour. */
  readonly who = input<Who>();

  protected readonly chosen = computed(() => this.value().numericValue);

  protected take(value: number | null): void {
    this.value.set(value === null ? NO_ANSWER : rating(value));
  }
}
