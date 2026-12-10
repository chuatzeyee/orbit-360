import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconName } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';
import { SkeletonComponent } from '../state/skeleton.component';
import { Tone } from '../status/status.component';

/**
 * A card: white, hairline, soft lift, a 20-pixel radius.
 * An optional header of a 40-pixel tone tile, the heading, a sub-line and an action
 * (project it with the attribute `card-action`); the body; and an optional footer on
 * paper-sunk (project it with `card-foot`). `hover` lifts a card that is a whole link,
 * `selected` gives it the 2-pixel iris edge, `loading` shows skeleton lines in place of
 * the body. The heading is a real heading at `level` (default 2).
 *
 * The plain classes `.card`, `.card-h`, `.card-b` and `.card-f` draw the same card
 * where a page needs its own markup.
 */
@Component({
  selector: 'app-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, SkeletonComponent],
  host: {
    class: 'card',
    '[class.hover]': 'hover()',
    '[class.selected]': 'selected()',
    '[attr.aria-busy]': "loading() ? 'true' : null",
  },
  template: `
    @if (heading()) {
      <div class="card-h">
        @if (icon(); as name) {
          <span class="tile" [style.--tw]="'var(--' + tone() + '-wash)'" [style.--td]="'var(--' + tone() + '-deep)'">
            <app-icon [name]="name" />
          </span>
        }
        <div class="h">
          <span class="item" role="heading" [attr.aria-level]="level()">{{ heading() }}</span>
          @if (sub()) {
            <span class="small">{{ sub() }}</span>
          }
        </div>
        <ng-content select="[card-action]" />
      </div>
    }
    <div class="card-b" [class.flush]="flush()">
      @if (loading()) {
        <app-skeleton [label]="'Loading ' + (heading() || 'this card')" [lines]="3" />
      } @else {
        <ng-content />
      }
    </div>
    <ng-content select="[card-foot]" />
  `,
  styles: `
    :host .card-b.flush {
      padding: 0;
    }

    :host .card-h + .card-b.flush {
      margin-top: var(--space-5);
    }
  `,
})
export class CardComponent {
  readonly heading = input('');
  readonly sub = input('');
  readonly icon = input<IconName>();
  readonly tone = input<Tone>('royal');
  /** The level of the heading in the page's outline. */
  readonly level = input(2);
  /** The body runs to the card's edges: a table, a list of rows. */
  readonly flush = input(false);
  readonly hover = input(false);
  readonly selected = input(false);
  readonly loading = input(false);
}
