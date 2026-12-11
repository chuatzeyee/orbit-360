import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { IconComponent } from '../../../shared/ui';
import type { Notice } from './cycle-messages';
import { COMMON } from './cycle-words';

// What the cycle screens draw where the alert and data view will stand: the alert classes that exist, and "Try again".
// puts the parts in their place.

/** What happened and what to do: an alert for a failure, a quieter note for information. */
@Component({
  selector: 'app-cycle-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    @if (notice(); as notice) {
      <div
        class="alert"
        [class.good]="notice.tone === 'information'"
        [attr.role]="notice.tone === 'failure' ? 'alert' : 'status'"
      >
        <app-icon [name]="notice.tone === 'failure' ? 'warning' : 'check'" />
        <div>
          <p class="alert-title">{{ notice.title }}</p>
          @if (notice.next) {
            <p>{{ notice.next }}</p>
          }
          <ng-content />
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: var(--measure);
    }
  `,
})
export class NoticeComponent {
  readonly notice = input.required<Notice | null>();
}

/** In place of a view that could not be loaded: what failed, and the way to ask again. */
@Component({
  selector: 'app-cycle-failed',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoticeComponent],
  template: `
    <app-cycle-notice [notice]="notice()" />
    <button type="button" class="btn quiet" (click)="tryAgain.emit()">
      {{ words.tryAgain }}
    </button>
  `,
  styles: `
    :host {
      display: block;
      max-width: var(--measure);
    }

    .btn {
      margin-top: var(--space-4);
    }
  `,
})
export class FailedComponent {
  readonly notice = input.required<Notice | null>();
  readonly tryAgain = output<void>();

  protected readonly words = COMMON;
}
