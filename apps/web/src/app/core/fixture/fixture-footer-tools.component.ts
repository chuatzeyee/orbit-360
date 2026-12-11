import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DEMO_ROUTES } from '@orbit360/contract';
import { ToastService } from '../../shared/services/toast.service';
import { DialogComponent } from '../../shared/ui';
import { ApiClientService } from '../api/api-client.service';
import { FRESH_LOAD, SIGN_IN_PATH } from '../auth';
import { DemoKeeping } from '../backend/demo-keeping';

/** What is said for each length of time a change lasts; nothing while the browser keeps it. */
const UNKEPT = {
  BROWSER: null,
  TAB: 'This browser is not keeping the demonstration between visits. What you change lasts until this tab is closed.',
  NONE: 'This browser is not keeping the demonstration. What you change is lost when you sign out or load the page again.',
} as const;

/**
 * The footer tools of the test-only build: the plain statement that its
 * people and figures are invented, how long a change will last where the
 * browser does not keep it between visits, and the one control that puts
 * everything back as it started, asked once more first.
 */
@Component({
  selector: 'app-fixture-footer-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent],
  template: `
    <div class="lines">
      <p class="copy demo">
        Demonstration mode. Every person and every figure here is invented.
      </p>
      @if (unkept(); as unkept) {
        <p class="unkept" role="status">{{ unkept }}</p>
      }
    </div>
    <button class="link reset" type="button" (click)="asking.set(true)">
      Reset the demonstration
    </button>
    <app-dialog
      [(open)]="asking"
      heading="Reset the demonstration?"
      confirmLabel="Reset"
      backLabel="Keep it as it is"
      kind="danger"
      icon="warning"
      [busy]="resetting()"
      (confirmed)="reset()"
    >
      <p>
        Everything goes back to how it started, and you are signed out. What
        you changed in this browser is discarded.
      </p>
    </app-dialog>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-5);
      flex: 1 1 100%;
    }
    .lines {
      flex: 1;
      min-width: 0;
    }
    p {
      margin: 0;
      color: var(--ink-3);
      font: var(--type-small);
    }
    .unkept {
      color: var(--ink-2);
    }
    .link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--ink-2);
      font: var(--type-small);
      text-decoration: underline;
      cursor: pointer;
    }
  `,
})
export class FixtureFooterToolsComponent {
  private readonly api = inject(ApiClientService);
  private readonly freshLoad = inject(FRESH_LOAD);
  private readonly toasts = inject(ToastService);
  private readonly keeping = inject(DemoKeeping);

  protected readonly asking = signal(false);
  protected readonly resetting = signal(false);
  /** How long a change lasts, said only where it is less than between visits. */
  protected readonly unkept = computed(() => UNKEPT[this.keeping.lasting()]);

  /** Restores the invented data, then loads the sign-in page afresh: nothing the page held is kept. */
  protected reset(): void {
    if (this.resetting()) {
      return;
    }
    this.resetting.set(true);
    this.api.post(DEMO_ROUTES.reset, null).subscribe({
      next: () => this.freshLoad(SIGN_IN_PATH),
      error: () => {
        this.resetting.set(false);
        this.asking.set(false);
        this.toasts.fail('The demonstration could not be reset. Try again.');
      },
    });
  }
}
