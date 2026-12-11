import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconName } from '../icon/icon-name';
import { IllustrationComponent, IllustrationName } from '../illustration/illustration.component';
import { Tone } from '../status/status.component';

/**
 * In place of content that does not exist yet: a graphic of the set where one is named, a display-3 title that says what
 * would be here, one sentence that says how it comes to be here, and the button that
 * makes it so, projected only for a person who may take that action. With a graphic the
 * state stands centred; without one it reads as two plain sentences in the flow.
 */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IllustrationComponent],
  host: { class: 'empty', '[class.illustrated]': '!!illustration()' },
  template: `
    @if (illustration(); as name) {
      <app-illustration [name]="name" [icon]="icon()" [tone]="tone()" />
    }
    <p class="item empty-title">{{ heading() }}</p>
    @if (detail()) {
      <p class="muted">{{ detail() }}</p>
    }
    <div class="empty-action"><ng-content /></div>
  `,
})
export class EmptyStateComponent {
  /** What would be here: "There are no surveys yet." */
  readonly heading = input.required<string>();
  /** How it comes to be here: "A survey is the set of questions a cycle asks." */
  readonly detail = input('');
  /** The graphic: `empty-list`, `empty-search`, `empty-inbox`, `error`, `no-access`. */
  readonly illustration = input<IllustrationName>();
  /** For `empty-list`, the area's tile: its icon and hue. */
  readonly icon = input<IconName>();
  readonly tone = input<Tone>();
}
