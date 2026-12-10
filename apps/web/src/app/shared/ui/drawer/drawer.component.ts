import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { uniqueName } from '../choice/unique-name';
import { IconComponent } from '../icon/icon.component';
import { SkeletonComponent } from '../state/skeleton.component';

const NARROW = '(max-width: 1239px)';

/**
 * A side panel or drawer: the detail of a row beside a
 * table (the cycle's reviewee panel, 340 pixels) on a wide window, and an overlay drawer
 * from the right on a narrow one. The overlay is a native modal dialog, so focus is held
 * inside and the page behind is out of reach; Escape and the close button close it, and
 * focus goes back to what opened it. `mode` forces one form; `auto` follows the window.
 */
@Component({
  selector: 'app-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, NgTemplateOutlet, SkeletonComponent],
  templateUrl: './drawer.component.html',
  styleUrl: './drawer.component.scss',
})
export class DrawerComponent {
  readonly open = model(false);
  readonly heading = input.required<string>();
  readonly sub = input('');
  readonly loading = input(false);
  readonly mode = input<'auto' | 'panel' | 'overlay'>('auto');

  protected readonly titleId = uniqueName('drawer');
  protected readonly narrow = signal(false);
  protected readonly overlay = computed(() =>
    this.mode() === 'auto' ? this.narrow() : this.mode() === 'overlay',
  );

  private readonly document = inject(DOCUMENT);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private opener: Element | null = null;

  constructor() {
    const media = this.document.defaultView?.matchMedia?.(NARROW);
    if (media) {
      this.narrow.set(media.matches);
      const changed = (event: MediaQueryListEvent) =>
        this.narrow.set(event.matches);
      media.addEventListener('change', changed);
      inject(DestroyRef).onDestroy(() =>
        media.removeEventListener('change', changed),
      );
    }
    // Remember what opened the drawer, in either form, so focus can go back to it.
    effect(() => {
      if (this.open())
        untracked(() => (this.opener ??= this.document.activeElement));
    });
    effect(() => {
      const element = this.dialog()?.nativeElement;
      const open = this.open();
      if (!element) return;
      untracked(() => {
        if (open && !element.open) element.showModal?.();
        else if (!open && element.open) element.close();
      });
    });
  }

  /** The close button, or the dialog closing itself (Escape): focus goes back. */
  protected close(): void {
    this.open.set(false);
    const opener = this.opener;
    this.opener = null;
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
  }
}
