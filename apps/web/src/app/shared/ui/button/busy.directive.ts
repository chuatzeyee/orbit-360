import { DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { blockPress } from './block-press';

/**
 * A control whose request is in flight. It reports that it is busy, keeps
 * its label, its place in the tab order and, by the shared button styles, its width,
 * and ignores a second activation.
 */
@Directive({
  selector: '[appBusy]',
  host: { '[attr.aria-busy]': "appBusy() ? 'true' : null" },
})
export class BusyDirective {
  readonly appBusy = input.required<boolean>();

  constructor() {
    const control: HTMLElement = inject(ElementRef).nativeElement;
    inject(DestroyRef).onDestroy(blockPress(control, () => this.appBusy()));
  }
}
