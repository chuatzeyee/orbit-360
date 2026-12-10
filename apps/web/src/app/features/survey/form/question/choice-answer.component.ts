import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import type { MultipleChoiceQuestion, OptionId } from '@orbit360/contract';
import { IconComponent, type Who, uniqueName } from '../../../../shared/ui';
import { NO_ANSWER, type AnswerValue, options } from '../answers';

/**
 * The answer to a multiple-choice question, for one ratee: one native group of radio
 * buttons where one option may be chosen, of checkboxes where several may. Each
 * question has a group of its own, so the arrow keys never leave it and a choice in
 * one never changes another. The answer is the list of chosen option
 * identifiers, in the options' own order; a single choice is a list of one.
 */
@Component({
  selector: 'app-choice-answer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <fieldset
      class="choices"
      [class.invalid]="!!error()"
      [attr.data-who]="who() ?? null"
      [attr.aria-describedby]="described()"
    >
      <legend class="vh">{{ label() }}</legend>
      @for (option of question().options; track option.id) {
        <label class="check">
          <input
            #box
            [type]="question().allowsMultiple ? 'checkbox' : 'radio'"
            [name]="name"
            [checked]="chosen().includes(option.id)"
            [disabled]="readonly()"
            (change)="choose(option.id, box.checked)"
          />
          {{ option.text }}
        </label>
      }
    </fieldset>
    @if (error()) {
      <p class="field-error" [id]="errorId">
        <app-icon name="warning" [size]="16" />
        {{ error() }}
      </p>
    }
  `,
})
export class ChoiceAnswerComponent {
  readonly question = input.required<MultipleChoiceQuestion>();
  /** The group's accessible name: the question's wording, after the ratee's name on a form for several. */
  readonly label = input.required<string>();
  readonly value = model<AnswerValue>(NO_ANSWER);
  /** What is wrong with the answer, in a sentence; '' when nothing is. */
  readonly error = input('');
  readonly readonly = input(false);
  /** The `id` of the line that says whether an answer is required. */
  readonly describedBy = input('');
  /** A ratee's full name. It is part of `label` there; nothing more is drawn from it here. */
  readonly person = input('');
  /** The ratee's colour. */
  readonly who = input<Who>();

  protected readonly name = uniqueName('choice');
  protected readonly errorId = `${this.name}-error`;

  protected readonly chosen = computed(
    () => this.value().selectedOptionIds ?? [],
  );
  protected readonly described = computed(
    () =>
      [this.describedBy(), this.error() ? this.errorId : '']
        .filter(Boolean)
        .join(' ') || null,
  );

  protected choose(optionId: OptionId, checked: boolean): void {
    const question = this.question();
    if (!question.allowsMultiple) {
      this.value.set(options([optionId]));
      return;
    }
    const chosen = this.chosen();
    this.value.set(
      options(
        question.options
          .map((option) => option.id)
          .filter((id) => (id === optionId ? checked : chosen.includes(id))),
      ),
    );
  }
}
