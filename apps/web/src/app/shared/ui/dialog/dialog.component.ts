import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { BusyDirective } from '../button/busy.directive';
import { uniqueName } from '../choice/unique-name';
import { IconName } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';
import { Tone } from '../status/status.component';

/** How the confirming button is dressed. */
export type DialogKind = 'primary' | 'send' | 'danger';

// At most one dialog is open at a time: the open one.
let openDialog: DialogComponent | null = null;
// The dialog put aside while the one that must be answered has its place.
let asideDialog: DialogComponent | null = null;

/** The one place goes to this dialog. */
function takePlace(dialog: DialogComponent): void {
  openDialog = dialog;
}

// The first field of a dialog that holds a form: one that is shown and can be used.
const FIRST_FIELD = 'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)';

/**
 * The one dialog: a native dialog element opened modally,
 * so the platform holds focus inside, puts the page behind out of reach, draws the
 * scrim and closes on Escape. The component adds the name from the title, where focus
 * starts, the refusal to close while busy, and the return of focus.
 *
 * The title asks the question; the confirming button carries the name of the button
 * that opened the dialog; the other button names the way back. The screen closes the
 * dialog when its request succeeds, and shows an alert inside when it fails.
 *
 * It may hold a short form, and focus then starts on its first field. One dialog must
 * be answered before the page can be used again, the one in which a person signs in
 * again after their session has ended: it is given no way back, and
 * then neither Escape nor a press outside closes it. It alone does not wait its turn:
 * it takes the place of a dialog that is open, which is put aside without its screen
 * being told, keeps what was typed in it, and is shown again once the person has
 * answered. A request sent from a dialog can so be answered "signed out" and still end.
 */
@Component({
  selector: 'app-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BusyDirective, IconComponent],
  template: `
    <!--
      The dialog element is not itself a control. Its key handler hears Escape from the
      controls inside it, and a press on its scrim has the way-back button and Escape as
      its keyboard forms, so nothing here needs the element to take focus.
    -->
    <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus -->
    <dialog
      #dialog
      class="modal"
      [attr.aria-labelledby]="titleId"
      (cancel)="refuse($event)"
      (keydown.escape)="refuse($event)"
      (close)="closed()"
      (click)="pressed($event)"
    >
      <div class="modal-in">
        <div class="modal-head">
          @if (icon(); as name) {
            <span class="tile" [class]="'t-' + tone()"><app-icon [name]="name" /></span>
          }
          <h2 [id]="titleId">{{ heading() }}</h2>
        </div>
        <ng-content />
        <div class="modal-actions">
          <button #confirm type="button" class="btn" [class]="kind()" [appBusy]="busy()" (click)="confirmed.emit()">
            {{ confirmLabel() }}
          </button>
          @if (!mustAnswer()) {
            <button #back type="button" class="btn quiet" [disabled]="busy()" (click)="goBack()">
              {{ backLabel() }}
            </button>
          }
        </div>
      </div>
    </dialog>
  `,
})
export class DialogComponent {
  readonly open = model(false);
  /** The question being asked: "Submit feedback for four reviewees?" */
  readonly heading = input.required<string>();
  /** The name of the action, the same as on the button that opened the dialog. */
  readonly confirmLabel = input.required<string>();
  /**
   * The way back, by name: "Keep editing". Null for the one dialog that must be
   * answered: it then has no way back and stays until the screen closes it.
   */
  readonly backLabel = input.required<string | null>();
  /** `danger` is for an action that destroys something: focus then starts on the way back. */
  readonly kind = input<DialogKind>('primary');
  /** The confirmed request is in flight: the button is busy and the dialog stays open. */
  readonly busy = input(false);
  /** The icon of the tile beside the title, and its hue. */
  readonly icon = input<IconName>();
  readonly tone = input<Tone>('royal');
  /** A press outside closes the dialog. Never set it on a dialog that holds a field. */
  readonly closeOnScrim = input(false);
  readonly confirmed = output<void>();

  protected readonly mustAnswer = computed(() => this.backLabel() === null);
  protected readonly titleId = uniqueName('dialog');

  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly confirm = viewChild<ElementRef<HTMLButtonElement>>('confirm');
  private readonly back = viewChild<ElementRef<HTMLButtonElement>>('back');
  private opener: Element | null = null;
  /** Put aside for the dialog that must be answered: closed on the page, open to its screen. */
  private aside = false;

  constructor() {
    effect(() => {
      const element = this.dialog()?.nativeElement;
      const open = this.open();
      if (element) untracked(() => (open ? this.show(element) : this.hide(element)));
    });
    inject(DestroyRef).onDestroy(() => this.release());
  }

  private show(element: HTMLDialogElement): void {
    if (element.open || this.aside) return;
    // Read before an open dialog is put aside, which moves focus out of it.
    const opener = this.document.activeElement;
    if (openDialog && openDialog !== this) {
      if (!this.mustAnswer() || asideDialog) {
        this.open.set(false);
        return;
      }
      asideDialog = openDialog;
      asideDialog.stepAside();
    }
    takePlace(this);
    this.opener = opener;
    element.showModal();
    this.startOfFocus(element)?.focus();
    // A dialog drawn already open is shown before its way back has been drawn: where
    // the action destroys something, focus goes there as soon as it has.
    if (this.kind() === 'danger' && !this.mustAnswer() && !this.back()) {
      afterNextRender(
        () => {
          if (element.open) this.startOfFocus(element)?.focus();
        },
        { injector: this.injector },
      );
    }
  }

  /** Gives its place to the dialog that must be answered. Its screen is not told. */
  private stepAside(): void {
    this.aside = true;
    this.dialog()?.nativeElement.close();
  }

  /** The other dialog has been answered: open again as it was, unless its screen closed it meanwhile. */
  private comeBack(): boolean {
    this.aside = false;
    const element = this.dialog()?.nativeElement;
    if (!element || !this.open()) return false;
    takePlace(this);
    element.showModal();
    this.startOfFocus(element)?.focus();
    return true;
  }

  /**
   * Where focus starts: on the way back where the action destroys
   * something; otherwise on the first field of a dialog that holds a form; otherwise
   * on the confirming button.
   */
  private startOfFocus(element: HTMLDialogElement): HTMLElement | undefined {
    const back = this.back()?.nativeElement;
    if (this.kind() === 'danger' && back) return back;
    return element.querySelector<HTMLElement>(FIRST_FIELD) ?? this.confirm()?.nativeElement;
  }

  private hide(element: HTMLDialogElement): void {
    if (element.open) element.close();
  }

  /** The dialog has closed, by Escape or by the screen. */
  protected closed(): void {
    // Put aside, or shown again since: the platform reports a closing a moment after it.
    if (this.aside || this.dialog()?.nativeElement.open) return;
    this.release();
    this.open.set(false);
    this.returnFocus();
  }

  /** Escape is a way back: there is none while a request is in flight, or where the dialog must be answered. */
  protected refuse(event: Event): void {
    if (this.busy() || this.mustAnswer()) event.preventDefault();
  }

  protected goBack(): void {
    if (!this.busy()) this.open.set(false);
  }

  /** A press on the dialog element itself is a press on the scrim round its content. */
  protected pressed(event: Event): void {
    const onScrim = event.target === this.dialog()?.nativeElement;
    if (onScrim && this.closeOnScrim() && !this.mustAnswer()) this.goBack();
  }

  private release(): void {
    if (asideDialog === this) asideDialog = null;
    if (openDialog !== this) return;
    openDialog = null;
    const back = asideDialog;
    asideDialog = null;
    // Focus returns to where it was in the dialog that comes back; one that does not
    // come back hands on the control that had opened it.
    if (back && !back.comeBack()) {
      this.opener = back.opener;
      back.opener = null;
    }
  }

  /** To the control that opened the dialog, or to the main heading if it has gone. */
  private returnFocus(): void {
    const opener = this.opener;
    this.opener = null;
    if (opener instanceof HTMLElement && opener.isConnected) {
      opener.focus();
      return;
    }
    const heading = this.document.querySelector<HTMLElement>('main h1');
    if (!heading) return;
    if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
    heading.focus();
  }
}
