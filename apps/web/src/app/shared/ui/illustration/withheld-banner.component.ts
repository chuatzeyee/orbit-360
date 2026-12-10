import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

/**
 * The withheld banner of a report: a rose-hatched band
 * with a shield in a white disc, a heading such as "Direct reports are kept private in
 * this report", the reason projected beneath it, and the count that falls short on the
 * right ("2 of 3 needed"). Shown once per report. Withheld reads as protection, never as
 * an error, so it is a note and not an alert.
 */
@Component({
  selector: 'app-withheld-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { role: 'note', class: 'withheld-banner' },
  template: `
    <span class="disc"><app-icon name="anonymity" [size]="20" /></span>
    <div class="body">
      <p class="item">{{ heading() }}</p>
      <div class="small"><ng-content /></div>
    </div>
    @if (needed()) {
      <span class="needed"
        ><app-icon name="withheld" [size]="14" />{{ needed() }}</span
      >
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: var(--space-4);
      padding: var(--space-5) var(--space-6);
      border-radius: var(--radius-float);
      background: var(--hatch-withheld);
      box-shadow: inset 0 0 0 1px
        color-mix(in srgb, var(--rose) 40%, transparent);
    }

    .disc {
      display: grid;
      place-items: center;
      flex: none;
      width: 44px;
      height: 44px;
      border-radius: var(--radius-round);
      background: var(--paper-raised);
      color: var(--rose-deep);
      box-shadow: var(--shadow-1);
    }

    .body {
      flex: 1;
      min-width: 0;
    }

    .body .small {
      margin-top: 2px;
      color: var(--ink-2);
      max-width: 80ch;
    }

    .needed {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex: none;
      padding: 4px 10px;
      border-radius: var(--radius-round);
      background: var(--paper-raised);
      color: var(--rose-deep);
      font: 650 0.8125rem/1.2 var(--font-body);
      font-variant-numeric: var(--numerals);
    }

    @media (max-width: 720px) {
      :host {
        flex-wrap: wrap;
        padding: var(--space-4);
      }
    }
  `,
})
export class WithheldBannerComponent {
  readonly heading = input.required<string>();
  /** The count that falls short, in words: "2 of 3 needed". */
  readonly needed = input('');
}
