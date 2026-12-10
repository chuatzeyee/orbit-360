import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { CycleRef, ExportFormat, PersonRef } from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../shared/ui';
import { ExportDialogComponent } from './export-dialog.component';
import { ExportJobStore } from './export-job.store';
import { MENU_WORD, TABLE_FORMATS, exportLabel } from './export-words';

/**
 * The export control. For the list of a cycle's reports it is
 * a split button: the main part, "Export"
 * (read in full as "Export as CSV or XLSX"), opens the dialog; the chevron opens a menu
 * of the two file formats, each of which opens the same dialog with that format chosen.
 * On a phone the main part is the download icon alone. For one reviewee's report it is
 * given one format and is one button, "Export PDF", with no menu.
 *
 * Its inputs say what is exported, and nothing in it can make that differ. The page
 * that mounts it decides whether it is offered: only to administrators, and only while
 * the cycle's results are computed.
 *
 * The store is provided here, so each control follows its own job and the job
 * outlives the dialog being closed.
 */
@Component({
  selector: 'app-export-control',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ExportDialogComponent, IconComponent],
  providers: [ExportJobStore],
  host: {
    '(document:keydown.escape)': 'closeMenu(true)',
    '(document:pointerdown)': 'pressed($event)',
  },
  template: `
    @if (formats().length === 1) {
      <button
        type="button"
        class="btn one"
        [class.primary]="primary()"
        [class.secondary]="!primary()"
        (click)="openWith(null)"
      >
        <app-icon name="download" [size]="16" /><span>{{ label().shown }}</span>
      </button>
    } @else {
      <div class="split" [class.primary]="primary()">
        <button
          type="button"
          class="btn split-main"
          [class.primary]="primary()"
          [class.secondary]="!primary()"
          (click)="openWith(null)"
        >
          <app-icon name="download" [size]="16" /><span class="lbl">{{
            label().shown
          }}</span
          ><span class="vh">{{ label().rest }}</span>
        </button>
        <button
          #toggle
          type="button"
          class="btn split-more"
          [class.primary]="primary()"
          [class.secondary]="!primary()"
          aria-haspopup="menu"
          [attr.aria-expanded]="menu()"
          [attr.aria-controls]="menuId"
          aria-label="Choose a file format"
          (click)="flip()"
        >
          <app-icon name="chevron-down" [size]="16" />
        </button>
        @if (menu()) {
          <ul
            class="split-menu"
            role="menu"
            [id]="menuId"
            aria-label="File format"
          >
            @for (format of formats(); track format) {
              <li role="none">
                <button
                  type="button"
                  role="menuitem"
                  (click)="openWith(format)"
                  (keydown)="step($event)"
                >
                  <app-icon name="export-file" [size]="18" />
                  <span>{{ formatWord[format] }}</span>
                </button>
              </li>
            }
          </ul>
        }
      </div>
    }
    <app-export-dialog
      [(open)]="open"
      [cycle]="cycle()"
      [ratee]="ratee()"
      [formats]="formats()"
    />
  `,
  styleUrl: './export-control.component.scss',
})
export class ExportControlComponent {
  /** The cycle whose results are exported. */
  readonly cycle = input.required<CycleRef>();
  /** The reviewee whose report is exported; null for every reviewee of the cycle. */
  readonly ratee = input.required<PersonRef | null>();
  /** Drawn as the page's filled button (the report cover), or as a secondary one. */
  readonly primary = input(false);
  /** The formats offered. One is a single button named for it; more are the split button and its menu. */
  readonly formats = input<readonly ExportFormat[]>(TABLE_FORMATS);

  /**
   * Whether the dialog is open. When the sign-in session ends while it is, the shared
   * dialog puts it aside for the signed-out dialog and shows it again, as it was, once
   * the same person has signed in again; the store reads the job at once then.
   */
  protected readonly open = signal(false);
  protected readonly menu = signal(false);
  protected readonly menuId = uniqueName('export-formats');
  protected readonly formatWord = MENU_WORD;
  protected readonly label = computed(() => exportLabel(this.formats()));

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  /** The chevron; a control of one format has none. */
  private readonly toggle = viewChild<ElementRef<HTMLButtonElement>>('toggle');
  private readonly store = inject(ExportJobStore);
  private readonly injector = inject(Injector);

  /** Opens or closes the menu; on opening, the first format takes focus. */
  protected flip(): void {
    const opening = !this.menu();
    this.menu.set(opening);
    if (opening) {
      afterNextRender(
        () =>
          this.host.querySelector<HTMLElement>('[role="menuitem"]')?.focus(),
        { injector: this.injector },
      );
    }
  }

  /**
   * Opens the dialog; from the menu, with that format already chosen. Without one the
   * store's format stands where the control offers it, and the first offered otherwise:
   * a control of PDF alone always asks for a PDF.
   */
  protected openWith(format: ExportFormat | null): void {
    const { store } = this;
    const offered = this.formats();
    if (!store.job()) {
      store.format.set(
        format ??
          (offered.includes(store.format()) ? store.format() : offered[0]),
      );
    }
    this.closeMenu(false);
    this.open.set(true);
  }

  /** Up and Down move between the two formats. */
  protected step(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    event.preventDefault();
    const items = Array.from(
      this.host.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    );
    const at = items.indexOf(event.target as HTMLButtonElement);
    const by = event.key === 'ArrowDown' ? 1 : -1;
    items[(at + by + items.length) % items.length]?.focus();
  }

  protected closeMenu(returnFocus: boolean): void {
    if (!this.menu()) {
      return;
    }
    this.menu.set(false);
    if (returnFocus) {
      this.toggle()?.nativeElement.focus();
    }
  }

  protected pressed(event: Event): void {
    if (this.menu() && !this.host.contains(event.target as Node)) {
      this.menu.set(false);
    }
  }
}
