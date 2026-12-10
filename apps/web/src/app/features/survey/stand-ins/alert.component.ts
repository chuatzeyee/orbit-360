// STAND-IN for the alert (`shared/ui/state/alert.component.ts`), of which it is
// the shared alert styles and nothing of its own. Each use is to be pointed at the
// shared component.

import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../../../shared/ui';

/**
 * What went wrong and what to do about it: an icon,
 * a title, a sentence, then any links or buttons that are projected.
 */
@Component({
  selector: 'app-survey-alert',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    class: 'alert',
    role: 'alert',
    '[class.caution]': "kind() === 'caution'",
  },
  template: `
    <app-icon name="warning" />
    <div>
      <p class="alert-title">{{ heading() }}</p>
      @if (detail()) {
        <p>{{ detail() }}</p>
      }
      <ng-content />
    </div>
  `,
})
export class AlertComponent {
  /** What happened. */
  readonly heading = input.required<string>();
  /** What to do next. */
  readonly detail = input('');
  readonly kind = input<'bad' | 'caution'>('bad');
}
