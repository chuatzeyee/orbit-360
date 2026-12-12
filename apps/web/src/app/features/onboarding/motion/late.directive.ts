import {
  Directive,
  ElementRef,
  afterRenderEffect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { NO_STAGE, SETUP_STAGE } from './setup-stage';

/**
 * A part of a step that is drawn after the step itself has arrived, once
 * something has been read: each time what it is given changes, the part's
 * entrance is played as it then stands. Nothing where nothing moves.
 */
@Directive({ selector: '[appLate]' })
export class LateDirective {
  /** What the part waits on: any value that changes when the part is drawn anew. */
  readonly appLate = input.required<unknown>();

  constructor() {
    const stage = inject(SETUP_STAGE, { optional: true }) ?? NO_STAGE;
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let first = true;
    afterRenderEffect(() => {
      this.appLate();
      if (first) {
        first = false;
        return;
      }
      untracked(() => stage.replay(el));
    });
  }
}
