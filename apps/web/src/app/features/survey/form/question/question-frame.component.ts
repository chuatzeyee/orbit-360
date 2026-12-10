import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { RatingScale, SurveyImageForRater, SurveyQuestion } from '@orbit360/contract';
import { SurveyImagesComponent } from '../../../../shared/ui/survey-images/survey-images.component';

/**
 * The wording a rater answers: the self-assessment wording on a self-assessment where
 * the survey version gives one, and the question text otherwise.
 */
export function wordingOf(question: SurveyQuestion, self: boolean): string {
  return self && question.selfText ? question.selfText : question.text;
}

/** The `id` of a question's frame, which a link of the summary of missing answers leads to. */
export function frameId(questionId: string): string {
  return `question-${questionId}`;
}

/** What the two ends of a scale mean, in the author's own words; '' where the version gives no label. */
function endsOf({ min, max, minLabel, maxLabel }: RatingScale): string {
  return [
    minLabel ? `${min} means ${minLabel}.` : '',
    maxLabel ? `${max} means ${maxLabel}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * What every question shows round its control, as a card of
 * its own: its number in a badge, its wording, "Required." in words, and what the two ends of a rating
 * scale mean, then the question's pictures under its wording. The
 * control, or one for each ratee, is projected.
 */
@Component({
  selector: 'app-question-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SurveyImagesComponent],
  styleUrl: './question-frame.component.scss',
  host: { class: 'card', '[id]': 'id()' },
  template: `
    <h3 class="q-h">
      <span class="q-num" aria-hidden="true">{{ number() }}</span>
      <span class="q-words"><span class="vh">Question {{ number() }}. </span>{{ wording() }}</span>
    </h3>
    <p class="q-meta" [id]="metaId()">
      {{ question().isRequired ? 'Required.' : 'Optional.' }}
      {{ state() }}
    </p>
    @if (ends()) {
      <p class="q-ends">{{ ends() }}</p>
    }
    @if (images().length > 0) {
      <app-survey-images class="q-pictures" [images]="images()" />
    }
    <div class="q-answer"><ng-content /></div>
  `,
})
export class QuestionFrameComponent {
  readonly question = input.required<SurveyQuestion>();
  /** The question's place in the whole form, counted from 1. */
  readonly number = input.required<number>();
  /** The form is the rater's self-assessment. */
  readonly self = input(false);
  /** What is still needed, after the word that says whether the question is required. */
  readonly state = input('');
  /** The question's pictures, in their order; none by default. */
  readonly images = input<readonly SurveyImageForRater[]>([]);

  protected readonly id = computed(() => frameId(this.question().id));
  /** The line that says whether an answer is required: a control is described by it. */
  readonly metaId = computed(() => `${this.id()}-meta`);

  protected readonly wording = computed(() =>
    wordingOf(this.question(), this.self()),
  );
  protected readonly ends = computed(() => {
    const question = this.question();
    return question.type === 'RATING' ? endsOf(question.scale) : '';
  });
}
