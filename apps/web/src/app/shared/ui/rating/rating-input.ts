import { Directive, computed, input, model } from '@angular/core';
import { Who } from '../avatar/avatar.component';
import { uniqueName } from '../choice/unique-name';

const NO_BREAK_SPACE = '\u00a0';

/**
 * The contract the three rating inputs share. The value is
 * nothing until the person has chosen one: an input that has not been answered never
 * looks or reads like an answered one.
 */
@Directive()
export abstract class RatingInput {
  protected readonly name = uniqueName('rating');
  protected readonly captionId = `${this.name}-caption`;

  /** The accessible name: the question, preceded on a multi-reviewee form by the reviewee's full name. */
  readonly label = input.required<string>();
  /** The lowest and highest values of the question's own scale. Nothing assumes five. */
  readonly min = input.required<number>();
  readonly max = input.required<number>();
  /** The chosen value, or null while the question is not answered. */
  readonly value = model<number | null>(null);
  /** The words of a value ("Often"). Without it a value reads "8 of 10". */
  readonly valueWords = input<(value: number) => string>();
  /** A reviewee's full name, which then opens the caption. */
  readonly person = input('');
  /** The reviewee colour of the marks. Without it they are royal blue. */
  readonly who = input<Who>();
  /** The answer is required and the person has tried to move on without it. */
  readonly invalid = input(false);
  /** Submitted: the marks are kept and nothing can be focused or changed. */
  readonly readonly = input(false);
  /**
   * The `id` of the control that takes focus, so that the link of an error summary can
   * lead to a rating left unanswered. A screen gives the one it lists.
   */
  readonly fieldId = input(this.name);

  protected readonly values = computed(() =>
    Array.from({ length: Math.max(0, this.max() - this.min() + 1) }, (_, index) => this.min() + index),
  );

  /** The choice that carries the identifier: the chosen one, where Tab enters the group, or else the first. */
  protected readonly entry = computed(() => {
    const value = this.value();
    return value !== null && this.values().includes(value) ? value : this.min();
  });

  /** An answer is missing only while there is none. */
  protected readonly missing = computed(() => this.invalid() && this.value() === null);

  /** What has been chosen, in words; or that nothing has. */
  protected readonly said = computed(() => {
    const value = this.value();
    if (this.missing()) return 'Answer needed';
    return value === null ? 'Not rated yet' : this.wordsFor(value);
  });

  protected readonly caption = computed(() =>
    this.person() ? `${this.person()}: ${this.said()}` : this.said(),
  );

  protected wordsFor(value: number): string {
    return this.valueWords()?.(value) ?? [value, 'of', this.max()].join(NO_BREAK_SPACE);
  }

  /** The name of one choice: "4, Often", or "4 of 5" where the scale has no words. */
  protected optionLabel(value: number): string {
    const words = this.valueWords()?.(value);
    return words ? `${value}, ${words}` : this.wordsFor(value);
  }
}

/** What every rating input puts on its own element. */
export const RATING_HOST = {
  class: 'rating',
  '[class.missing]': 'missing()',
  '[class.readonly]': 'readonly()',
  '[attr.data-who]': 'who() ?? null',
} as const;
