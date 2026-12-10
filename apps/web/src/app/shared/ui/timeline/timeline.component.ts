import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconName } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';
import { Tone } from '../status/status.component';

/** One event of a timeline: what happened, in a sentence, and when. */
export interface TimelineEvent {
  readonly text: string;
  /** When, as it is shown ("27 Nov, 09:36"), and as a machine-readable date. */
  readonly when: string;
  readonly datetime?: string;
  readonly icon: IconName;
  readonly tone?: Tone;
}

/**
 * A timeline: a vertical list of events, each a tone tile,
 * a sentence and a time, joined by a hairline. Only events the API returns.
 */
@Component({
  selector: 'app-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <ol class="tl">
      @for (event of events(); track $index) {
        <li>
          <span
            class="tile sm"
            [style.--tw]="'var(--' + (event.tone ?? 'royal') + '-wash)'"
            [style.--td]="'var(--' + (event.tone ?? 'royal') + '-deep)'"
          >
            <app-icon [name]="event.icon" [size]="16" />
          </span>
          <div>
            <p>{{ event.text }}</p>
            <time [attr.datetime]="event.datetime ?? null">{{ event.when }}</time>
          </div>
        </li>
      }
    </ol>
  `,
  styles: `
    li {
      position: relative;
      display: grid;
      grid-template-columns: 30px minmax(0, 1fr);
      gap: var(--space-3);
      padding-bottom: var(--space-4);
    }

    li:not(:last-child)::before {
      content: '';
      position: absolute;
      left: 14px;
      top: 34px;
      bottom: 4px;
      width: 2px;
      border-radius: 1px;
      background: var(--rule);
    }

    p {
      font: var(--type-dense);
      color: var(--ink);
    }

    time {
      font: var(--type-xs);
      color: var(--ink-3);
    }
  `,
})
export class TimelineComponent {
  readonly events = input.required<readonly TimelineEvent[]>();
}
