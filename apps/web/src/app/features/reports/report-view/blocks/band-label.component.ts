import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { BandMeaning } from '@orbit360/contract';

/** What a band label needs: its words and what it marks. Both a report's band and a legend's entry have them. */
export interface BandShown {
  readonly label: string;
  readonly meaning: BandMeaning;
}

/**
 * A band in words and colour: the label is always the words,
 * and the colour of what the band marks (a strength, an area to develop, neither) is
 * a mark beside them, hidden from assistive technology. A colour is never alone.
 */
@Component({
  selector: 'app-band-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-meaning]': 'band().meaning' },
  template: `<span class="swatch" aria-hidden="true"></span
    ><span class="words">{{ band().label }}</span>`,
  styles: `
    :host {
      --band: var(--band-neither);
      --band-deep: var(--band-neither-deep);
      --band-wash: var(--band-neither-wash);
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 10px 2px 6px;
      border: 1px solid color-mix(in srgb, var(--band) 55%, transparent);
      border-radius: var(--radius-round);
      background: var(--band-wash);
      color: var(--ink);
      font: 600 0.8125rem/1.3 var(--font-body);
      white-space: nowrap;
    }

    :host([data-meaning='STRENGTH']) {
      --band: var(--band-strength);
      --band-deep: var(--band-strength-deep);
      --band-wash: var(--band-strength-wash);
    }

    :host([data-meaning='AREA_TO_DEVELOP']) {
      --band: var(--band-develop);
      --band-deep: var(--band-develop-deep);
      --band-wash: var(--band-develop-wash);
    }

    .swatch {
      flex: none;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--band);
      box-shadow: 0 0 0 1px var(--band-deep);
    }

    @media (forced-colors: active) {
      :host {
        border-color: CanvasText;
      }
    }
  `,
})
export class BandLabelComponent {
  readonly band = input.required<BandShown>();
}
