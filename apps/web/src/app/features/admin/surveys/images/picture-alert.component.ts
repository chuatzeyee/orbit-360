import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../../../../shared/ui';
import type { SurveyMessage } from '../interim/survey-messages';

/** Why a change to a picture was not made, and what to do, beside the picture. */
@Component({
  selector: 'app-picture-alert',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'alert', role: 'alert' },
  template: `
    <app-icon name="warning" />
    <div>
      <p class="alert-title">{{ message().title }}</p>
      @if (message().next) {
        <p>{{ message().next }}</p>
      }
    </div>
  `,
})
export class PictureAlertComponent {
  readonly message = input.required<SurveyMessage>();
}
