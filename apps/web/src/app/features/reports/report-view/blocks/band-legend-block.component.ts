import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { BandLegendBlockView } from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../../shared/ui';
import { BandLabelComponent } from './band-label.component';

/**
 * The `BAND_LEGEND` block: for each band set of the scheme, its
 * bands in order, each label in words with its colour and its bounds as figures are
 * shown, and for a set read the other way the sentence that a higher figure is the
 * less favourable. Drawn from the layout, never from a picture.
 */
@Component({
  selector: 'app-band-legend-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BandLabelComponent, IconComponent],
  host: {
    class: 'card',
    role: 'region',
    '[attr.aria-labelledby]': 'id',
  },
  template: `
    <div class="card-h">
      <span class="tile t-lavender" aria-hidden="true"
        ><app-icon name="info"
      /></span>
      <div class="h">
        <h2 class="item" [id]="id">{{ block().title }}</h2>
      </div>
    </div>
    <div class="card-b sets">
      @for (set of block().bandSets; track set.key) {
        <section class="set">
          <h3 class="set-name">{{ set.name }}</h3>
          @if (set.directionSentence; as sentence) {
            <p class="small direction">{{ sentence }}</p>
          }
          <ul role="list">
            @for (band of set.bands; track band.position) {
              <li>
                <app-band-label [band]="band" />
                <span class="bounds">{{ band.bounds }}</span>
              </li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .sets {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: var(--space-6);
    }

    .set-name {
      font: var(--type-label);
      font-weight: 600;
      color: var(--ink);
    }

    .direction {
      margin-top: var(--space-1);
      color: var(--ink-2);
    }

    ul {
      display: grid;
      gap: var(--space-2);
      margin-top: var(--space-3);
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }

    .bounds {
      font: var(--type-small);
      font-variant-numeric: tabular-nums;
      color: var(--ink-2);
    }
  `,
})
export class BandLegendBlockComponent {
  readonly block = input.required<BandLegendBlockView>();

  protected readonly id = uniqueName('band-legend');
}
