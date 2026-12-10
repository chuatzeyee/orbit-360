import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import type { RequiredProgress } from '@orbit360/contract';
import {
  IconComponent,
  UnavailableDirective,
  uniqueName,
} from '../../../shared/ui';
import { FORM, allRequiredIn, answersToGo } from '../words';

/**
 * The count of required answers still to give, and "Submit feedback".
 * The control is always in its place. While an answer is missing it is unavailable,
 * not hidden or disabled: it stays focusable, says what would open it, and a press is
 * still told to the form, which then shows what is missing.
 */
@Component({
  selector: 'app-submit-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, UnavailableDirective],
  styleUrl: './submit-box.component.scss',
  template: `
    <p class="submit-left muted">
      @if (left() > 0) {
        <b class="submit-figure">{{ left() }}</b> {{ toGo() }}
      } @else {
        {{ allIn() }}
      }
    </p>
    <button
      type="button"
      class="btn go"
      [appUnavailable]="left() > 0"
      [attr.aria-describedby]="whyId"
      (unavailablePress)="pressed.emit()"
      (click)="pressed.emit()"
    >
      <app-icon name="publish" [size]="18" />{{ words.submit }}
    </button>
    <p class="small" [id]="whyId">
      {{ left() > 0 ? words.opensWhen : words.onceSubmitted }}
    </p>
    @if (problem()) {
      <p class="field-error" role="alert">
        <app-icon name="warning" [size]="16" />
        {{ problem() }}
      </p>
    }
  `,
})
export class SubmitBoxComponent {
  /** Required answers given out of required, as the form counts them from what is on screen. */
  readonly progress = input.required<RequiredProgress>();
  /** Why the last submission did not happen, in a sentence; '' when there is nothing to say. */
  readonly problem = input('');
  /** The control was activated, available or not. */
  readonly pressed = output<void>();

  protected readonly words = FORM;
  protected readonly whyId = uniqueName('submit-why');

  protected readonly left = computed(
    () => this.progress().required - this.progress().answered,
  );
  protected readonly toGo = computed(() => answersToGo(this.left()));
  protected readonly allIn = computed(() =>
    allRequiredIn(this.progress().required),
  );
}
