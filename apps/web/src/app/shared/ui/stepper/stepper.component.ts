import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

export interface Step {
  readonly id: string;
  readonly name: string;
  /** A step is done only when the screen says so, never because of its position. */
  readonly state: 'todo' | 'done' | 'error';
  /** The state in words: "0 of 8", "12 of 12", "2 questions need a title". */
  readonly note: string;
}

/**
 * A sequence of steps: one numbered list, each step with
 * its name and its state in words, the current one reported as current. At 1239 and
 * below the shared styles show one select in its place, which names the current step
 * and its position and emits the same change. The screen moves between steps and puts
 * focus on the new step's title.
 */
@Component({
  selector: 'app-stepper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <nav [attr.aria-label]="label()" [class.strip]="layout() === 'strip'">
      <ol class="sec-list">
        @for (step of steps(); track step.id) {
          <li [class.done]="step.state === 'done'" [class.bad]="step.state === 'error'">
            <button
              type="button"
              [attr.aria-current]="step.id === current() ? 'step' : null"
              (click)="choose(step.id)"
            >
              <span class="n">
                @if (step.state === 'done') {
                  <app-icon name="check" [size]="14" /><span class="vh">{{ $index + 1 }}</span>
                } @else {
                  {{ $index + 1 }}
                }
              </span>
              <span class="step-name">{{ step.name }}</span>
              <span class="s" [class.done]="step.state === 'done'" [class.bad]="step.state === 'error'">
                @if (step.state === 'error') {
                  <app-icon name="warning" [size]="14" />
                }
                {{ step.note }}
              </span>
            </button>
          </li>
        }
      </ol>
      <div class="sec-select">
        <select #select [attr.aria-label]="label()" (change)="chooseFrom(select)">
          @for (step of steps(); track step.id) {
            <option [value]="step.id" [selected]="step.id === current()">
              {{ $index + 1 }} of {{ steps().length }}: {{ step.name }}
            </option>
          }
        </select>
        <app-icon name="chevron-down" />
      </div>
    </nav>
  `,
})
export class StepperComponent {
  /** The name of the sequence: "Sections", "Steps". */
  readonly label = input.required<string>();
  readonly steps = input.required<readonly Step[]>();
  /** The `id` of the current step. */
  readonly current = input.required<string>();
  /** A column of steps (a form's sections) or a pill strip (a builder's steps). */
  readonly layout = input<'list' | 'strip'>('list');
  readonly stepChange = output<string>();

  protected choose(id: string): void {
    if (id !== this.current()) this.stepChange.emit(id);
  }

  /**
   * The select names the current step, so it is put back at once and shows
   * the step asked for only when the screen has moved to it: a screen may refuse, or
   * wait for a save.
   */
  protected chooseFrom(select: HTMLSelectElement): void {
    const asked = select.value;
    select.value = this.current();
    this.choose(asked);
  }
}
