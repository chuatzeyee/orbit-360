import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { GROUP_ICON, GROUP_WORDS, Group } from '../illustration/arcs';

/**
 * A rater-group chip: a glyph disc in the group's
 * base and the word on its wash. Every group keeps one hue and one glyph everywhere.
 * `withheld` draws the rose hatch and a lock in place of the glyph, and the word says
 * so. `text` replaces the word ("Peers (5)", "2 of 3 needed"). As a filter toggle, use
 * the classes on a button: `<button class="grp g-peer" aria-pressed="true">`.
 */
@Component({
  selector: 'app-group-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { '[class]': "'grp g-' + (withheld() ? 'withheld' : group())" },
  template: `<span class="gi"><app-icon [name]="withheld() ? 'withheld' : icon()" [size]="14" /></span>
    {{ text() || word() }}`,
})
export class GroupChipComponent {
  readonly group = input.required<Group>();
  readonly withheld = input(false);
  readonly text = input('');

  protected readonly icon = computed(() => GROUP_ICON[this.group()]);
  protected readonly word = computed(() =>
    this.withheld() ? `${GROUP_WORDS[this.group()]}, not shown` : GROUP_WORDS[this.group()],
  );
}
