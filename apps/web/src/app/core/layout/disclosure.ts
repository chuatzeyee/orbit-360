import { signal } from '@angular/core';

/** What takes focus of its own accord when it is pressed. */
const CONTROLS =
  'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/**
 * The disclosure pattern the shell's menus follow: a button that reports
 * whether its panel is expanded, and ordinary links and buttons inside it reached with
 * Tab. Escape, a press outside and the choice of an entry close it and return focus to
 * the button; a press on another control leaves focus to that control.
 */
export class Disclosure {
  readonly open = signal(false);

  /**
   * @param opener the button that opens the panel, when it is shown.
   * @param inside a selector for everything that counts as inside: panel and button.
   */
  constructor(
    private readonly opener: () => HTMLElement | undefined,
    private readonly inside: string,
  ) {}

  toggle(): void {
    this.open.update((open) => !open);
  }

  /** Closes, and returns focus to the button unless told otherwise. */
  close(returnFocus = true): void {
    if (!this.open()) {
      return;
    }
    this.open.set(false);
    if (returnFocus) {
      this.opener()?.focus();
    }
  }

  onEscape(event: Event): void {
    // A tooltip that was showing has used the key up; it closes first.
    if (!event.defaultPrevented) {
      this.close();
    }
  }

  /**
   * A press outside closes the panel. Focus returns to the button and the press is used
   * up, so that the browser does not then take focus off it; a press on another control
   * is left alone, so that the control the person chose takes focus.
   */
  onPress(event: Event): void {
    const pressed = event.target instanceof Element ? event.target : null;
    if (!this.open() || pressed?.closest(this.inside)) {
      return;
    }
    if (pressed?.closest(CONTROLS)) {
      this.close(false);
      return;
    }
    this.close();
    event.preventDefault();
  }
}
