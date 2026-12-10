import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import type { SectionId, SectionProgress } from '@orbit360/contract';
import { type Step, StepperComponent } from '../../../shared/ui';
import { outOf } from '../stand-ins/words';
import { isAllAnswered } from './progress';

/**
 * The list of a form's sections: the stepper, given each section's
 * name and its state in words. A section is complete when every question in it,
 * optional ones included, is answered, wherever the rater is in the form. A move is asked for here and made by the form, which never
 * refuses it.
 */
@Component({
  selector: 'app-section-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StepperComponent],
  template: `
    <app-stepper
      label="Sections"
      [steps]="steps()"
      [current]="current()"
      (stepChange)="choose($event)"
    />
  `,
})
export class SectionNavComponent {
  /** Each section's answers given out of its questions, as the form counts them from what is on screen. */
  readonly sections = input.required<readonly SectionProgress[]>();
  readonly current = input.required<SectionId>();
  readonly sectionChange = output<SectionId>();

  /** The stepper names a step by a plain string: it is taken back to the section it names. */
  protected choose(id: string): void {
    const section = this.sections().find((s) => s.sectionId === id);
    if (section) {
      this.sectionChange.emit(section.sectionId);
    }
  }

  protected readonly steps = computed<readonly Step[]>(() =>
    this.sections().map((section) => ({
      id: section.sectionId,
      name: section.name,
      state: isAllAnswered(section) ? 'done' : 'todo',
      note: outOf(section.answeredCount, section.questionCount),
    })),
  );
}
