import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

/** How many answers took one value of the scale. */
export interface Bucket {
  readonly value: number;
  readonly count: number;
  /** The step's words: "Often". */
  readonly words?: string;
}

const RAMP = 5;

/**
 * The spread of ratings: one
 * ordinal iris ramp, never traffic lights. `histogram` draws a column per value with its
 * count above and the value and words below; `strip` one 100 % bar with the counts in
 * their parts and the end words beneath. Either is one image with a sentence for its
 * name, and a table of the same figures for assistive technology.
 */
@Component({
  selector: 'app-distribution',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (variant() === 'histogram') {
      <div
        class="hist"
        role="img"
        [attr.aria-label]="summary()"
        [style.--cols]="buckets().length"
      >
        @for (b of shaped(); track b.value) {
          <div class="col" aria-hidden="true">
            <span class="count">{{ b.count }}</span>
            <span class="well">
              <i
                [style.height.%]="b.height"
                [style.background]="b.fill"
                [style.--d]="$index"
              ></i>
            </span>
            <span class="v">{{ b.value }}</span>
            @if (b.words) {
              <span class="w">{{ b.words }}</span>
            }
          </div>
        }
      </div>
    } @else {
      <div class="strip" role="img" [attr.aria-label]="summary()">
        <span class="bar" aria-hidden="true">
          @for (b of shaped(); track b.value) {
            @if (b.count > 0) {
              <i
                [style.flex-grow]="b.count"
                [style.background]="b.fill"
                [style.color]="b.ink"
                >{{ b.count }}</i
              >
            }
          }
        </span>
        <span class="ends" aria-hidden="true">
          <span>{{ first() }}</span>
          <span>{{ last() }}</span>
        </span>
      </div>
    }
    <table class="vh">
      <caption>
        {{
          summary()
        }}
      </caption>
      <tr>
        <th scope="col">Rating</th>
        <th scope="col">Answers</th>
      </tr>
      @for (b of buckets(); track b.value) {
        <tr>
          <th scope="row">{{ b.value }}{{ b.words ? ', ' + b.words : '' }}</th>
          <td>{{ b.count }}</td>
        </tr>
      }
    </table>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
    }

    .hist {
      display: grid;
      grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
      gap: var(--space-2);
      align-items: end;
    }

    .col {
      display: grid;
      justify-items: center;
      gap: 6px;
      text-align: center;
    }

    .count {
      font: 650 0.8125rem/1 var(--font-body);
      font-variant-numeric: var(--numerals);
      color: var(--ink);
    }

    .well {
      position: relative;
      display: flex;
      align-items: flex-end;
      width: 100%;
      height: var(--chart-h, 120px);
      border-bottom: 1px solid var(--rule-2);
    }

    .well i {
      display: block;
      width: 100%;
      min-height: 3px;
      border-radius: 8px 8px 2px 2px;
      transform-origin: bottom;
      animation: rise var(--motion-enter) var(--ease) both;
      animation-delay: calc(var(--d) * var(--motion-stagger));
    }

    @keyframes rise {
      from {
        transform: scaleY(0);
      }
    }

    .v {
      font: 650 0.875rem/1 var(--font-body);
      font-variant-numeric: var(--numerals);
      color: var(--ink);
    }

    .w {
      font: var(--type-xs);
      color: var(--ink-3);
      overflow-wrap: anywhere;
    }

    .bar {
      display: flex;
      height: 22px;
      gap: 2px;
      border-radius: var(--radius-mark);
      overflow: hidden;
    }

    .bar i {
      display: grid;
      place-items: center;
      min-width: 18px;
      font: 680 0.6875rem/1 var(--font-body);
      font-style: normal;
      font-variant-numeric: var(--numerals);
    }

    .ends {
      display: flex;
      justify-content: space-between;
      margin-top: 6px;
      font: var(--type-xs);
      color: var(--ink-3);
    }
  `,
})
export class DistributionComponent {
  readonly buckets = input.required<readonly Bucket[]>();
  readonly variant = input<'histogram' | 'strip'>('histogram');
  /** What the spread shows, in a sentence: "84 ratings; most often 4, Usually". */
  readonly summary = input.required<string>();

  protected readonly shaped = computed(() => {
    const buckets = this.buckets();
    const most = Math.max(1, ...buckets.map((b) => b.count));
    const steps = buckets.length;
    return buckets.map((b, i) => {
      const step =
        steps <= 1 ? RAMP : Math.round((i / (steps - 1)) * (RAMP - 1)) + 1;
      return {
        ...b,
        height: (b.count / most) * 100,
        fill: `var(--seq-${step})`,
        ink: step >= 4 ? 'var(--on-seq-deep)' : 'var(--on-seq-light)',
      };
    });
  });

  protected readonly first = computed(() => this.label(this.buckets()[0]));
  protected readonly last = computed(() => this.label(this.buckets().at(-1)));

  private label(bucket: Bucket | undefined): string {
    if (!bucket) return '';
    return bucket.words
      ? `${bucket.value} ${bucket.words}`
      : String(bucket.value);
  }
}
