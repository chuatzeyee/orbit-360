import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import type {
  AssignmentId,
  RatingQuestion,
  SurveyImageForRater,
} from '@orbit360/contract';
import { AvatarComponent, IconComponent } from '../../../shared/ui';
import { TickScaleComponent } from '../../../shared/ui/instrument/tick-scale.component';
import { SurveyImagesComponent } from '../../../shared/ui/survey-images/survey-images.component';
import { NO_ANSWER, isAnswered, rating } from '../form/answers';
import { frameId } from '../form/question/question-frame.component';
import { outOf } from '../stand-ins/words';
import { type Reviewee, fieldIdOf } from './review-session.state';
import { ReviewSessionStore } from './review-session.store';

/**
 * One rating question of the form for several reviewees, in the Instrument look:
 * the number as a small mark, the
 * wording as a plain heading, how many of the reviewees have an answer, the words of
 * the scale once above the rows, then a row for each reviewee: avatar, name with a
 * tick once answered, and a tick scale bound to the same value in the store as the
 * Luminous answer grid. Only ever rendered under Instrument;
 * it never tests the look itself.
 */
@Component({
  selector: 'app-instrument-question-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    IconComponent,
    SurveyImagesComponent,
    TickScaleComponent,
  ],
  styleUrl: './instrument-question-block.component.scss',
  host: { class: 'q', '[id]': 'id()', '[style.--n]': 'marks()' },
  template: `
    @let asked = question();
    <header class="q-head">
      <span class="qn" aria-hidden="true">{{ number() }}</span>
      <h3 class="qh"><span class="vh">{{ lead() }}</span>{{ asked.text }}</h3>
      <span class="state" [class.done]="allIn()"
        >{{ count() }}<span class="vh"> answered</span></span
      >
    </header>
    @if (images().length > 0) {
      <app-survey-images class="q-pictures" [images]="images()" />
    }
    <div class="scale-head">
      <span></span>
      <span></span>
      @for (word of words(); track $index; let first = $first; let last = $last) {
        <span [class.first]="first" [class.last]="last">{{ word }}</span>
      }
      <span></span>
    </div>
    @for (reviewee of store.reviewees(); track reviewee.assignmentId) {
      @let id = reviewee.assignmentId;
      <div class="pr">
        <app-avatar size="sm" [name]="reviewee.name" [who]="reviewee.position" />
        <span class="nm">
          {{ reviewee.name }}
          @if (answered(id)) {
            <app-icon class="tick" name="check" [size]="14" />
          }
        </span>
        <app-tick-scale
          [label]="label(reviewee)"
          [min]="asked.scale.min"
          [max]="asked.scale.max"
          [value]="store.value(id, asked.id).numericValue"
          (valueChange)="rate(id, $event)"
          [person]="reviewee.name"
          [who]="reviewee.position"
          [invalid]="store.needs(id, asked.id)"
          [readonly]="!store.canAnswer(id)"
          [fieldId]="fieldId(id)"
        />
      </div>
    }
  `,
})
export class InstrumentQuestionBlockComponent {
  readonly question = input.required<RatingQuestion>();
  /** The question's pictures, shown under its wording. */
  readonly images = input<readonly SurveyImageForRater[]>([]);

  protected readonly store = inject(ReviewSessionStore);

  protected readonly id = computed(() => frameId(this.question().id));
  protected readonly number = computed(() =>
    this.store.numberOf(this.question().id),
  );
  /** Read before the wording: its number, and whether an answer is required. */
  protected readonly lead = computed(
    () =>
      `Question ${this.number()}. ${this.question().isRequired ? 'Required' : 'Optional'}. `,
  );

  /** How many marks the scale has, which sets the columns of the head and the rows. */
  protected readonly marks = computed(() => {
    const { min, max } = this.question().scale;
    return Math.max(0, max - min + 1);
  });
  /** The author's words under the first and the last mark; nothing under the rest. */
  protected readonly words = computed(() => {
    const { minLabel, maxLabel } = this.question().scale;
    const count = this.marks();
    return Array.from({ length: count }, (_, index) => {
      if (index === 0) return minLabel ?? '';
      return index === count - 1 ? (maxLabel ?? '') : '';
    });
  });

  private readonly answeredCount = computed(
    () =>
      this.store
        .reviewees()
        .filter((reviewee) => this.answered(reviewee.assignmentId)).length,
  );
  /** "2 of 3": the reviewees with an answer, out of all of them. */
  protected readonly count = computed(() =>
    outOf(this.answeredCount(), this.store.reviewees().length),
  );
  protected readonly allIn = computed(() => {
    const total = this.store.reviewees().length;
    return total > 0 && this.answeredCount() === total;
  });

  protected answered(assignmentId: AssignmentId): boolean {
    const question = this.question();
    return isAnswered(question, this.store.value(assignmentId, question.id));
  }

  /** The control's accessible name: the reviewee's full name, then the question as asked of a rater. */
  protected label(reviewee: Reviewee): string {
    return `${reviewee.name}: ${this.question().text}`;
  }

  protected fieldId(assignmentId: AssignmentId): string {
    return fieldIdOf(assignmentId, this.question().id);
  }

  protected rate(assignmentId: AssignmentId, value: number | null): void {
    this.store.answer(
      assignmentId,
      this.question().id,
      value === null ? NO_ANSWER : rating(value),
    );
  }
}
