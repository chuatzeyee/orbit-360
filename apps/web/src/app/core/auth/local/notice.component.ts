import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../../../shared/ui';
import { type Refusal, secondsToWait } from '../refusal';

/** What an alert says: what happened, then what to do. */
export interface Notice {
  readonly title: string;
  readonly next: string;
  /** Good news, such as a password that has been changed, is dressed as such. */
  readonly good?: boolean;
}

/** A failure nobody foresaw, or a call that had no answer: never "something went wrong" on its own. */
export function unforeseen(what: string, { requestId }: Refusal): Notice {
  return {
    title: `${what} could not be completed.`,
    next: requestId
      ? `Try again. If it keeps happening, quote this reference: ${requestId}.`
      : 'Orbit 360 could not be reached. Check your connection and try again.',
  };
}

/** How long a `RATE_LIMITED` refusal says to wait, as the next step of an alert. */
export function waitThenTryAgain(refusal: Refusal): string {
  const seconds = secondsToWait(refusal);
  const wait =
    seconds === null
      ? 'a minute'
      : `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
  return `Wait ${wait}, then try again.`;
}

/**
 * The alert of a provider's form, drawn with the shared alert styles. It is announced
 * when it appears, and the form refers to it by its identifier. A failure inside the
 * signed-out dialog is shown this way and never by toast.
 */
@Component({
  selector: 'app-auth-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    role: 'alert',
    '[class.alert]': '!!notice()',
    '[class.good]': '!!notice()?.good',
  },
  template: `
    @if (notice(); as notice) {
      <app-icon [name]="notice.good ? 'check' : 'warning'" />
      <div>
        <p class="alert-title">{{ notice.title }}</p>
        <p>{{ notice.next }}</p>
      </div>
    }
  `,
})
export class NoticeComponent {
  readonly notice = input.required<Notice | null>();
}
