import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { ToastService } from '../../services/toast.service';
import { DialogComponent } from '../dialog/dialog.component';
import { FIELD } from '../field/field-control.directive';
import { IconComponent } from '../icon/icon.component';

/** Gallery: dialog and toast. */
@Component({
  selector: 'app-gallery-overlays',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, FIELD, IconComponent],
  template: `
    <section class="row" aria-labelledby="g-dialog">
      <div class="m"><h2 class="side" id="g-dialog">Dialog</h2></div>
      <div class="c">
        <div class="demos" data-demo="dialogs">
          <div class="demo">
            <p class="small">Confirming something final</p>
            <button type="button" class="btn send" data-demo="open-dialog" (click)="submitOpen.set(true)">Submit feedback</button>
          </div>
          <div class="demo">
            <p class="small">An action that destroys something</p>
            <button type="button" class="btn quiet" data-demo="open-destructive" (click)="deleteOpen.set(true)">Delete draft</button>
          </div>
          <div class="demo">
            <p class="small">A small input, and a failure shown inside</p>
            <button type="button" class="btn quiet" data-demo="open-input" (click)="exportOpen.set(true)">Export report</button>
          </div>
          <div class="demo">
            <p class="small">One that must be answered: no way back, and Escape does not close it</p>
            <button type="button" class="btn quiet" data-demo="open-signed-out" (click)="signedOutOpen.set(true)">
              End the sign-in session
            </button>
          </div>
        </div>

        <app-dialog
          [(open)]="submitOpen"
          heading="Submit feedback for four reviewees?"
          confirmLabel="Submit feedback"
          backLabel="Keep editing"
          kind="send"
          [busy]="sending()"
          (confirmed)="send()"
        >
          <p>Once submitted, your feedback cannot be changed. This is how it will be shown.</p>
          <dl>
            <div><dt>Combined with other peers' answers</dt><dd>Tansy Wynn Lowe, Rajesh Keswick, Nurul Hartley</dd></div>
            <div><dt>Shown with your name</dt><dd>Lise Jo Hurst</dd></div>
          </dl>
        </app-dialog>

        <app-dialog
          [(open)]="deleteOpen"
          heading="Delete the draft of Year-end 360 survey?"
          confirmLabel="Delete draft"
          backLabel="Keep the draft"
          kind="danger"
          [closeOnScrim]="true"
          (confirmed)="deleteOpen.set(false)"
        >
          <p>The draft and its 14 questions will be removed. Published versions are not affected.</p>
        </app-dialog>

        <app-dialog
          [(open)]="exportOpen"
          heading="Export the report for Tansy Wynn Lowe?"
          confirmLabel="Start export"
          backLabel="Go back to the report"
          (confirmed)="exportFailed.set(true)"
        >
          <p>The file follows the same anonymity rule as the report and is kept for seven days.</p>
          @if (exportFailed()) {
            <div class="alert" role="alert">
              <app-icon name="warning" />
              <div>
                <p class="alert-title">The export could not be started.</p>
                <p>Try again. What you chose is still here.</p>
              </div>
            </div>
          }
          <app-field label="Name of the file" hint="Letters, figures and hyphens.">
            <input appFieldControl type="text" value="tansy-wynn-lowe-mid-year-2026" />
          </app-field>
        </app-dialog>

        <!-- The words are those of the design; the dialog's own are the identity feature's. -->
        <app-dialog
          [(open)]="signedOutOpen"
          heading="You have been signed out."
          confirmLabel="Sign in again"
          [backLabel]="null"
          (confirmed)="signInAgain(password.value)"
        >
          <p>Everything up to 10:42 is saved. Sign in again to carry on where you were.</p>
          @if (signInRefused()) {
            <div class="alert" role="alert">
              <app-icon name="warning" />
              <div>
                <p class="alert-title">Username or password is incorrect, or the account is temporarily locked.</p>
                <p>Try again in a few minutes or ask an administrator.</p>
              </div>
            </div>
          }
          <app-field label="Username"><input appFieldControl type="text" autocomplete="off" /></app-field>
          <app-field label="Password" hint="In this gallery any password signs in, and an empty one is refused.">
            <input appFieldControl type="password" autocomplete="off" #password />
          </app-field>
        </app-dialog>
      </div>
    </section>

    <section class="row" aria-labelledby="g-toast">
      <div class="m"><h2 class="side" id="g-toast">Toast</h2></div>
      <div class="c">
        <div class="demos" data-demo="toasts">
          <div class="demo">
            <p class="small">Confirmation: leaves after 5 seconds</p>
            <button type="button" class="btn quiet" data-demo="toast-confirm" (click)="confirmToast()">Copy 154 e-mail addresses</button>
          </div>
          <div class="demo">
            <p class="small">Failure: stays until closed</p>
            <button type="button" class="btn quiet" data-demo="toast-fail" (click)="failToast()">Copy, and fail</button>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class GalleryOverlaysComponent {
  private readonly toasts = inject(ToastService);
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly submitOpen = signal(false);
  protected readonly deleteOpen = signal(false);
  protected readonly exportOpen = signal(false);
  protected readonly exportFailed = signal(false);
  protected readonly signedOutOpen = signal(false);
  protected readonly signInRefused = signal(false);
  protected readonly sending = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  /** Stands in for a request: busy for a moment, then the dialog closes on success. */
  protected send(): void {
    this.sending.set(true);
    this.timer = setTimeout(() => {
      this.sending.set(false);
      this.submitOpen.set(false);
      this.toasts.confirm('Your feedback for four reviewees has been submitted.');
    }, 2500);
  }

  /** Stands in for the sign-in: an empty password is refused, and the dialog stays. */
  protected signInAgain(password: string): void {
    this.signInRefused.set(!password);
    if (password) this.signedOutOpen.set(false);
  }

  protected confirmToast(): void {
    this.toasts.confirm('154 e-mail addresses copied. Paste them into the Bcc line of your message.');
  }

  protected failToast(): void {
    this.toasts.fail('The addresses could not be copied. Select them in the list and copy them yourself.');
  }
}
