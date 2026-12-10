//
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { WithheldMarker } from '@orbit360/contract';
import { IconComponent } from '../../../../shared/ui';
import { NOT_AN_ERROR, NOT_SHOWN, notShownReason } from './anonymity-words';

/**
 * What stands in the place of a result that is not shown: hatched, with a lock, the words "Not shown" and one sentence with the reason.
 * It takes a marker and nothing else, so it has no way to be given a count. It is words
 * first: the hatching and the lock are decoration, and it is not an alert.
 */
@Component({
  selector: 'app-not-shown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { '[class.compact]': 'compact()' },
  template: `
    <p class="held-title">
      <app-icon name="withheld" [size]="compact() ? 14 : 20" />
      <span>{{ notShown }}</span>
    </p>
    <p [class.vh]="compact()">
      {{ reason() }}
      @if (reassure()) {
        {{ notAnError }}
      }
    </p>
  `,
  styles: `
    :host {
      display: block;
      padding: var(--space-4) 18px;
      border: 1px solid color-mix(in srgb, var(--rose) 45%, transparent);
      border-radius: var(--radius-control);
      background: var(--hatch-withheld);
      color: var(--ink);
    }

    .held-title {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-weight: 600;
    }

    .held-title {
      color: var(--rose-deep);
    }

    app-icon {
      color: var(--rose-deep);
    }

    // A group the report's banner already explains: a small locked pill, the reason
    // kept for assistive technology (no repeated boxes).
    :host(.compact) {
      display: inline-flex;
      padding: 3px 10px 3px 8px;
      border-radius: var(--radius-round);
      font: 600 0.75rem/1.2 var(--font-body);
    }

    :host(.compact) .held-title {
      gap: 5px;
    }

    p + p {
      margin-top: var(--space-1);
      font: var(--type-dense);
      color: var(--ink-2);
    }
  `,
})
export class NotShownComponent {
  /** The marker of a group, or of a question within a shown group: its group, its kind of reason and its minimum. */
  readonly marker =
    input.required<
      Pick<WithheldMarker, 'raterGroupType' | 'reason' | 'minimum'>
    >();
  /** Adds that this is not an error: for the first notice among the comments. */
  readonly reassure = input(false);
  /** Drawn as a small pill, its reason heard but not shown: for a group the banner explains. */
  readonly compact = input(false);

  protected readonly notShown = NOT_SHOWN;
  protected readonly notAnError = NOT_AN_ERROR;

  protected readonly reason = computed(() => {
    const { raterGroupType, reason, minimum } = this.marker();
    return notShownReason(raterGroupType, reason, minimum);
  });
}
