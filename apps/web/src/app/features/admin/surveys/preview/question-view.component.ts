import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { SurveyImageForRater } from '@orbit360/contract';
import {
  FIELD,
  ScaleComponent,
  SliderComponent,
  StarsComponent,
  uniqueName,
} from '../../../../shared/ui';
import { SurveyImagesComponent } from '../../../../shared/ui/survey-images/survey-images.component';
import type { DraftQuestion } from '../draft/draft-model';

/** The most values a scale can have and still be drawn; the rule allows 11. */
const MOST_VALUES = 11;

/**
 * One question as a reviewer will see it, in its read-only state: its number, its wording, whether it is required, its pictures under the
 * wording, and its control, with no answer. Nothing in it can be chosen
 * or typed, and nothing is stored; only a picture can be
 * focused, to open it at full size. Author text is drawn by interpolation only: markup in it is
 * shown as typed.
 *
 * The shared rating inputs take no step, so a scale whose step is above 1 is said as
 * its values and not drawn as a control that would show values nobody can give. When
 * answering has its one presentation of a question, this component gives way to it.
 */
@Component({
  selector: 'app-question-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FIELD,
    ScaleComponent,
    SliderComponent,
    StarsComponent,
    SurveyImagesComponent,
  ],
  styleUrl: './question-view.component.scss',
  template: `
    <span class="q-num num" aria-hidden="true">{{ number() }}</span>
    <div class="q-body">
      <p class="item" role="heading" [attr.aria-level]="level()">
        {{ wording() }}
      </p>
      <p class="q-meta">{{ meta() }}</p>
      @if (ends(); as ends) {
        <p class="q-ends">{{ ends }}</p>
      }
      @if (images().length > 0) {
        <app-survey-images class="q-pictures" [images]="images()" />
      }
      @if (rating(); as rating) {
        @if (values(); as values) {
          @if (rating.scale.step > 1) {
            <p class="q-values muted">Values: {{ values.join(', ') }}</p>
          } @else {
            <div class="q-control">
              @switch (rating.ratingDisplay) {
                @case ('STARS') {
                  <app-stars
                    [label]="wording()"
                    [min]="rating.scale.min"
                    [max]="rating.scale.max"
                    [readonly]="true"
                  />
                }
                @case ('NUMERIC') {
                  <app-scale
                    [label]="wording()"
                    [min]="rating.scale.min"
                    [max]="rating.scale.max"
                    [readonly]="true"
                  />
                }
                @case ('SLIDER') {
                  <app-slider
                    [label]="wording()"
                    [min]="rating.scale.min"
                    [max]="rating.scale.max"
                    [minLabel]="rating.scale.minLabel ?? ''"
                    [maxLabel]="rating.scale.maxLabel ?? ''"
                    [readonly]="true"
                  />
                }
              }
            </div>
          }
        }
      } @else if (choice(); as choice) {
        <fieldset class="choices q-control">
          <legend class="vh">{{ wording() }}</legend>
          @for (option of choice.options; track option.key) {
            <label class="check">
              <input
                [type]="choice.allowsMultiple ? 'checkbox' : 'radio'"
                [name]="group"
                disabled
              />
              {{ option.text }}
            </label>
          }
        </fieldset>
      } @else {
        <app-field class="q-control" label="Your comment">
          <textarea appFieldControl disabled></textarea>
        </app-field>
      }
    </div>
  `,
})
export class QuestionViewComponent {
  readonly question = input.required<DraftQuestion>();
  /** The number shown beside the question: its position as the reviewer counts it. */
  readonly number = input.required<number>();
  /** The view of someone rating themselves: the self-assessment wording, where there is one. */
  readonly selfAssessment = input(false);
  /** The level of the wording as a heading, under the heading of whatever holds it. */
  readonly level = input(3);
  /** The question's pictures, shown under its wording as the form shows them. */
  readonly images = input<readonly SurveyImageForRater[]>([]);

  protected readonly group = uniqueName('preview-options');

  protected readonly wording = computed(() => {
    const { text, selfText } = this.question();
    return (this.selfAssessment() && selfText?.trim()) || text;
  });

  protected readonly rating = computed(() => {
    const question = this.question();
    return question.type === 'RATING' ? question : null;
  });
  protected readonly choice = computed(() => {
    const question = this.question();
    return question.type === 'MCQ' ? question : null;
  });

  /** The values a reviewer can give, or null while the settings are not yet a scale. */
  protected readonly values = computed(() => {
    const scale = this.rating()?.scale;
    if (!scale) {
      return null;
    }
    const { min, max, step } = scale;
    const count = (max - min) / step + 1;
    const whole = [min, max, step, count].every(Number.isInteger);
    return whole && step >= 1 && count >= 2 && count <= MOST_VALUES
      ? Array.from({ length: count }, (_, index) => min + index * step)
      : null;
  });

  protected readonly meta = computed(() => {
    const choice = this.choice();
    const required = this.question().isRequired ? 'Required.' : 'Optional.';
    const how = choice?.allowsMultiple
      ? 'Choose any that apply.'
      : 'Choose one.';
    return choice ? `${required} ${how}` : required;
  });

  /** What the ends of the scale mean, said once under the wording; the slider says it under its own track. */
  protected readonly ends = computed(() => {
    const rating = this.rating();
    if (!rating || rating.ratingDisplay === 'SLIDER' || !this.values()) {
      return '';
    }
    const { min, max, minLabel, maxLabel } = rating.scale;
    return [[min, minLabel?.trim()] as const, [max, maxLabel?.trim()] as const]
      .filter(([, label]) => !!label)
      .map(([value, label]) => `${value} means ${label}.`)
      .join(' ');
  });
}
