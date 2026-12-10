import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { IconComponent, UnavailableDirective } from '../../../../shared/ui';
import type { Move } from '../draft/draft-edits';

/**
 * Stand-in for the "Move up" and "Move down" (replaced): reordering without dragging. The new position is announced
 * politely, and focus stays on the button of the item moved, which travels with it. At
 * either end the button that cannot move the item stays in place, unavailable, so that
 * the tab order does not change under the person.
 */
@Component({
  selector: 'app-move-buttons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, UnavailableDirective],
  host: { class: 'moves' },
  template: `
    <button #up type="button" class="icon-btn sm bordered" [appUnavailable]="position() <= 1"
      [attr.aria-label]="'Move up, ' + name()" title="Move up" (click)="move(-1)"
      ><app-icon name="move-up" [size]="16" /><span class="vh">Move up</span></button>
    <button #down type="button" class="icon-btn sm bordered" [appUnavailable]="position() >= count()"
      [attr.aria-label]="'Move down, ' + name()" title="Move down" (click)="move(1)"
      ><app-icon name="move-down" [size]="16" /><span class="vh">Move down</span></button>
    <span class="vh" role="status">{{ announced() }}</span>
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: var(--space-1);
    }

    .icon-btn[aria-disabled='true'] {
      border-style: dashed;
      box-shadow: none;
      background: var(--paper-sunk);
      color: var(--ink-4);
      cursor: not-allowed;
    }
  `,
})
export class MoveButtonsComponent {
  /** The item in an accessible name: "question 3, Communicates clearly". */
  readonly name = input.required<string>();
  /** The item as the announcement names it: "Communicates clearly". */
  readonly said = input.required<string>();
  /** Its place in its list, counted from 1, and how many the list holds. */
  readonly position = input.required<number>();
  readonly count = input.required<number>();
  readonly moved = output<Move>();

  protected readonly announced = signal('');
  private readonly up = viewChild.required<ElementRef<HTMLButtonElement>>('up');
  private readonly down = viewChild.required<ElementRef<HTMLButtonElement>>('down');
  private readonly injector = inject(Injector);

  protected move(by: Move): void {
    this.announced.set(`${this.said()} moved to position ${this.position() + by} of ${this.count()}.`);
    this.moved.emit(by);
    // Moving the row takes focus off its button: it is put back once the list is drawn again.
    const pressed = by < 0 ? this.up() : this.down();
    afterNextRender(() => pressed.nativeElement.focus(), { injector: this.injector });
  }
}
