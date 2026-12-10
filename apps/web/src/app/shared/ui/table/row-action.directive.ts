import {
  Directive,
  ElementRef,
  HostListener,
  inject,
  input,
} from '@angular/core';

/** What a click lands on that is a control of its own, and so not the row's. */
const OWN_CONTROL =
  'a, button, input, select, textarea, label, summary, [role="button"]';

/**
 * A table row whose whole area does what its one main control does: a click
 * anywhere in the row, outside any other control, clicks that control
 * (`appRowAction` names it by a selector inside the row). The control stays
 * the real link or button, so the keyboard, the address on hover and screen
 * readers work through it.
 *
 * This replaces a link stretched over the row with `position: relative` on
 * the `<tr>`: Safari does not make a table row the box of an absolutely
 * positioned child, so every row's stretched link covered the whole table
 * and the last row took every click.
 */
@Directive({ selector: 'tr[appRowAction]' })
export class RowActionDirective {
  /** The row's main control, as a selector inside the row. */
  readonly appRowAction = input.required<string>();

  private readonly row: HTMLElement = inject(ElementRef).nativeElement;

  @HostListener('click', ['$event'])
  protected clicked(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (!target || target.closest(OWN_CONTROL)) return;
    // Text being selected is not a click on the row.
    if (window.getSelection()?.toString()) return;
    this.row.querySelector<HTMLElement>(this.appRowAction())?.click();
  }
}
