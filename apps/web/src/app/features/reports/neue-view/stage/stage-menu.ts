// The Pages menu of the stage as its state: open or shut, and where the focus goes
// when the keyboard shuts it. The story holds while it is open, so each change of it
// is told to the story's pace.
import { signal } from '@angular/core';
import { LIVE_CHROME } from './stage-parts';

export class StageMenu {
  /** Whether the menu is open. */
  readonly open = signal(false);

  constructor(
    private readonly on: {
      readonly stage: () => HTMLElement;
      readonly pace: () => void;
    },
  ) {}

  show(): void {
    this.open.set(true);
    this.on.pace();
  }

  /** Closes the menu; focus goes back to its control when the keyboard closed it. */
  shut(refocus: boolean): void {
    if (!this.open()) {
      return;
    }
    this.open.set(false);
    this.on.pace();
    if (refocus) {
      this.on
        .stage()
        .querySelector<HTMLElement>(`${LIVE_CHROME} [data-act="pages"]`)
        ?.focus({ preventScroll: true });
    }
  }

  toggle(): void {
    if (this.open()) {
      this.shut(true);
    } else {
      this.show();
    }
  }
}
