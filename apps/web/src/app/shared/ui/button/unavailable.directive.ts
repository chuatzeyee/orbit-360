import { DestroyRef, Directive, ElementRef, inject, input, output } from '@angular/core';
import { blockPress } from './block-press';

/**
 * A control whose action is not yet available. It keeps its place, stays
 * focusable and is reported as unavailable. A press does not run its action: it emits
 * `unavailablePress`, so that the screen can show what is missing. The sentence that
 * says what would make it available stands beside it and is the screen's.
 */
@Directive({
  selector: '[appUnavailable]',
  host: { '[attr.aria-disabled]': "appUnavailable() ? 'true' : null" },
})
export class UnavailableDirective {
  readonly appUnavailable = input.required<boolean>();
  readonly unavailablePress = output<void>();

  constructor() {
    const control: HTMLElement = inject(ElementRef).nativeElement;
    inject(DestroyRef).onDestroy(
      blockPress(
        control,
        () => this.appUnavailable(),
        () => this.unavailablePress.emit(),
      ),
    );
  }
}
