import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { ToastService } from '../../services/toast.service';
import { IconComponent } from '../../ui/icon/icon.component';
import { TooltipDirective } from '../../ui/tooltip/tooltip.directive';

/**
 * Where toasts are shown: at the bottom right, the newest lowest. A confirmation is
 * announced politely and a failure at once, without moving focus.
 *
 * The stack stays in place while the page scrolls, so it must never cover a control
 * that has focus. The outlet tells the page how tall the stack stands, and
 * the shared styles keep that much room at the foot of the window and of the page. The
 * control that has focus is brought into that room when the stack appears or grows, and
 * when focus moves while a toast stands: left to itself the browser shows the caret of
 * a text area, not all of it.
 */
@Component({
  selector: 'app-toast-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TooltipDirective],
  host: { class: 'toast-outlet', '(document:focusin)': 'bringFocusClear()' },
  template: `
    <div class="toasts" #stack>
      @for (toast of service.toasts(); track toast.id) {
        <div
          class="toast"
          [class.bad]="toast.kind === 'failure'"
          [attr.role]="toast.kind === 'failure' ? 'alert' : 'status'"
          (mouseenter)="service.hold(toast.id)"
          (mouseleave)="service.release(toast.id)"
          (focusin)="service.hold(toast.id)"
          (focusout)="service.release(toast.id)"
        >
          <span class="toast-tile"><app-icon [name]="toast.kind === 'failure' ? 'warning' : 'check'" [size]="18" /></span>
          <p>{{ toast.text }}</p>
          @if (toast.kind === 'failure') {
            <button
              type="button"
              class="icon-btn tip-up"
              aria-label="Close"
              appTooltip="Close"
              (click)="service.dismiss(toast.id)"
            >
              <app-icon name="close" [size]="16" />
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  protected readonly service = inject(ToastService);

  private readonly document = inject(DOCUMENT);
  private readonly stack = viewChild.required<ElementRef<HTMLElement>>('stack');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const stack = this.stack().nativeElement;
      const observer = new ResizeObserver(() =>
        this.keepRoomFor(stack.offsetHeight),
      );
      observer.observe(stack);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        this.document.documentElement.style.removeProperty('--toasts-h');
      });
    });
  }

  /** The stack has grown, shrunk or gone: the page is told its height. */
  private keepRoomFor(height: number): void {
    const root = this.document.documentElement;
    if (height > 0) root.style.setProperty('--toasts-h', `${height}px`);
    else root.style.removeProperty('--toasts-h');
    this.bringFocusClear();
  }

  /**
   * While a toast stands, the control of the page that has focus is scrolled into the
   * room kept for it. A region that took focus by script, as the main region does after
   * a move to another page, is not a control and stays where it is.
   */
  protected bringFocusClear(): void {
    const focused = this.document.activeElement;
    const isControl = focused instanceof HTMLElement && focused.tabIndex >= 0;
    if (!isControl || this.stack().nativeElement.contains(focused)) return;
    if (this.service.toasts().length > 0)
      focused.scrollIntoView({ block: 'nearest' });
  }
}
