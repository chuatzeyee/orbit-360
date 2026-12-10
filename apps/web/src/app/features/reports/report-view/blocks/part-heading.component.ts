import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The heading that opens a named part of a report: the part's name,
 * before its first block. The head's chips lead here.
 */
@Component({
  selector: 'app-part-heading',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'part-heading' },
  template: `<h2>{{ name() }}</h2>`,
  styles: `
    :host {
      display: block;
      margin-top: var(--space-6);
      padding-bottom: var(--space-2);
      border-bottom: 2px solid var(--royal);
      scroll-margin-top: var(--space-8);
    }

    h2 {
      font: 700 1.375rem/1.3 var(--font-display);
      color: var(--display);
    }

    h2:focus {
      outline: none;
    }

    h2:focus-visible {
      outline: 2px solid var(--focus);
      outline-offset: 4px;
    }

    // On paper a part's heading never ends a sheet: it stays with the part's first block.
    @media print {
      :host {
        break-after: avoid;
      }
    }
  `,
})
export class PartHeadingComponent {
  readonly name = input.required<string>();
}
