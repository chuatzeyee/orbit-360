import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** One short phrase of the strip under the title: "Active, day 13 of 28". */
export interface HeadMeta {
  readonly text: string;
  /** `live` reads in the accent's deep, `muted` in the third ink; plain is the second. */
  readonly tone?: 'live' | 'muted';
}

/**
 * The head of a page in the Instrument look: the one
 * serif title of the page, a strip of short phrases beneath it, the page's actions at
 * the end of the line, and a hairline rule under it all.
 */
@Component({
  selector: 'app-instrument-head',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'head' },
  template: `
    <div class="text">
      <h1>{{ title() }}</h1>
      @if (meta().length) {
        <p class="sub">
          @for (item of meta(); track $index) {
            <span
              [class.live]="item.tone === 'live'"
              [class.muted]="item.tone === 'muted'"
              >{{ item.text }}</span
            >
          }
        </p>
      }
    </div>
    <div class="actions"><ng-content select="[actions]" /></div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-6);
      padding-bottom: var(--space-5);
      margin-bottom: var(--space-7);
      border-bottom: var(--border-hair);
    }

    .text {
      min-width: 0;
    }

    h1 {
      margin: 0;
      font: var(--type-headline);
      letter-spacing: var(--track-headline);
      color: var(--display);
      overflow-wrap: break-word;
      text-wrap: balance;
    }

    .sub {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-4);
      margin: var(--space-2) 0 0;
      font: var(--type-body);
      color: var(--ink-2);
      font-variant-numeric: var(--numerals);
    }

    .sub .live {
      color: var(--royal-deep);
    }

    .sub .muted {
      color: var(--ink-3);
    }

    .actions {
      display: flex;
      flex: none;
      gap: var(--space-2);
    }

    .actions:empty {
      display: none;
    }

    @media print {
      :host {
        break-inside: avoid;
        break-after: avoid;
        margin-bottom: var(--space-5);
      }
    }

    @media (max-width: 720px) {
      :host {
        flex-direction: column;
        align-items: stretch;
        gap: var(--space-4);
      }

      // On a phone the actions are one column of equal buttons, the main one first.
      .actions {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
      }

      :host ::ng-deep .actions > * {
        display: block;
        width: 100%;
      }

      :host ::ng-deep .actions > .btn {
        display: inline-flex;
      }

      :host ::ng-deep .actions > * .btn {
        width: 100%;
      }

      :host ::ng-deep .actions > .btn.secondary,
      :host ::ng-deep .actions > .btn.ghost {
        order: 1;
      }
    }
  `,
})
export class InstrumentHeadComponent {
  /** The page's title, the one line in the serif. */
  readonly title = input.required<string>();
  /** The short phrases under it, in order. */
  readonly meta = input<readonly HeadMeta[]>([]);
}
