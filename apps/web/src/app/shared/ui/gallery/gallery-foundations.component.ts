import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { contrastOf } from './contrast';

const HUES = [
  'royal',
  'lavender',
  'iris',
  'orchid',
  'rose',
  'coral',
  'amber',
  'emerald',
  'slate',
] as const;

const OWNS: Record<(typeof HUES)[number], string> = {
  royal: 'Manager, Active, Dashboard, info',
  lavender: 'Self, My feedback, anonymity',
  iris: 'Peers, Surveys, current step',
  orchid: 'People, comments',
  rose: 'Not shown, Not started, destructive',
  coral: 'Direct reports, Needs you, blind spot',
  amber: 'Attention, In progress, Closed, Cycles',
  emerald: 'Submitted, Released, Reports',
  slate: 'Draft, archived, neutral',
};

/**
 * Gallery: the tokens. Each hue's base, deep and wash, with the contrast of its deep on
 * white and on its own wash measured in the theme shown; the ink and surface steps; the
 * sequential ramp; and the type scale.
 */
@Component({
  selector: 'app-gallery-foundations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="row" aria-labelledby="g-colour">
      <div class="m">
        <h2 class="side" id="g-colour">Colour</h2>
        <p class="small">
          One meaning per hue. Contrast is measured in the theme shown: deep on
          a card, and deep on its own wash.
        </p>
      </div>
      <div class="c">
        <ul class="swatches" data-demo="swatches">
          @for (hue of hues; track hue) {
            <li>
              <span class="sw" [style.background]="'var(--' + hue + ')'"></span>
              <div class="sw-text">
                <b class="side">{{ hue }}</b>
                <span class="xs">{{ owns[hue] }}</span>
                <span class="pair">
                  <span
                    class="on-white"
                    [style.color]="'var(--' + hue + '-deep)'"
                    >Aa {{ measured()[hue + '-w'] }}</span
                  >
                  <span
                    class="on-wash"
                    [style.color]="'var(--' + hue + '-deep)'"
                    [style.background]="'var(--' + hue + '-wash)'"
                    >Aa {{ measured()[hue + '-ww'] }}</span
                  >
                </span>
              </div>
            </li>
          }
        </ul>
        <div class="demos">
          <div class="demo">
            <p class="small">Ink, on a card</p>
            <ul class="inks">
              <li style="color: var(--ink)">Ink {{ measured()['ink'] }}</li>
              <li style="color: var(--ink-2)">
                Ink 2 {{ measured()['ink-2'] }}
              </li>
              <li style="color: var(--ink-3)">
                Ink 3 {{ measured()['ink-3'] }}
              </li>
              <li>
                <span class="dot" style="background: var(--ink-4)"></span
                ><span class="xs">Ink 4: decoration only</span>
              </li>
            </ul>
          </div>
          <div class="demo">
            <p class="small">Surfaces</p>
            <div class="surfaces">
              <span style="background: var(--paper)">paper</span>
              <span style="background: var(--paper-raised)">raised</span>
              <span style="background: var(--paper-sunk)">sunk</span>
              <span style="background: var(--paper-sunk-2)">sunk 2</span>
            </div>
          </div>
          <div class="demo">
            <p class="small">Sequential ramp: rating spreads only</p>
            <div class="ramp">
              @for (step of [1, 2, 3, 4, 5]; track step) {
                <span
                  [style.background]="'var(--seq-' + step + ')'"
                  [style.color]="
                    step >= 4 ? 'var(--on-seq-deep)' : 'var(--on-seq-light)'
                  "
                  >{{ step }}</span
                >
              }
            </div>
          </div>
          <div class="demo">
            <p class="small">Go, primary and focus</p>
            <p class="line">
              <span class="chip-go">Go</span>
              <span class="chip-primary">Primary</span>
              <span class="chip-focus">Focus ring</span>
            </p>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-type">
      <div class="m">
        <h2 class="side" id="g-type">Type</h2>
        <p class="small">
          The serif for display at 20 pixels and more; IBM Plex Sans for
          everything else and every figure.
        </p>
      </div>
      <div class="c type-scale" data-demo="type">
        <div>
          <span class="xs">Hero</span>
          <p class="hero">Good morning, Barnaby</p>
        </div>
        <div>
          <span class="xs">Display 1, headline</span>
          <p class="headline">Caspian Wrenlow</p>
        </div>
        <div>
          <span class="xs">Display 2, title</span>
          <p class="title">Question by question</p>
        </div>
        <div>
          <span class="xs">Display 3, statement</span>
          <p class="statement">To do</p>
        </div>
        <div>
          <span class="xs">Heading, item</span>
          <p class="item">
            Listens to other views before settling on an approach
          </p>
        </div>
        <div>
          <span class="xs">Lede</span>
          <p class="lede">
            Others rate Caspian highest on integrity and lowest on developing
            others.
          </p>
        </div>
        <div>
          <span class="xs">Body</span>
          <p>Peer and direct report answers are never shown one by one.</p>
        </div>
        <div>
          <span class="xs">Small and extra small</span>
          <p class="small">Computed 3 Oct 2026, 07:28</p>
          <p class="xs">9 of 11 raters responded</p>
        </div>
        <div>
          <span class="xs">Overline</span>
          <p class="overline">Overall, others</p>
        </div>
        <div>
          <span class="xs">Figures: XL, figure, small</span>
          <p class="line">
            <span class="numeral-xl">4.1</span><span class="numeral">3.8</span
            ><span class="numeral-sm">18 of 24</span>
          </p>
        </div>
      </div>
    </section>
  `,
  styles: `
    .swatches {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: var(--space-3);
      margin-bottom: var(--space-7);
    }

    .swatches li {
      display: flex;
      gap: var(--space-3);
      padding: var(--space-3);
      border: var(--border-hair);
      border-radius: var(--radius-control);
    }

    .sw {
      width: 44px;
      flex: none;
      border-radius: var(--radius-sm);
    }

    .sw-text {
      display: grid;
      gap: 4px;
      min-width: 0;
    }

    .sw-text b {
      text-transform: capitalize;
    }

    .pair {
      display: flex;
      gap: 6px;
      font: 650 0.75rem/1 var(--font-body);
      font-variant-numeric: var(--numerals);
    }

    .pair span {
      padding: 5px 8px;
      border-radius: var(--radius-mark);
    }

    .on-white {
      background: var(--paper-raised);
      box-shadow: inset 0 0 0 1px var(--rule);
    }

    .inks {
      display: grid;
      gap: 6px;
      font-weight: 600;
    }

    .inks li {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .dot {
      width: 14px;
      height: 14px;
      border-radius: var(--radius-round);
    }

    .surfaces,
    .ramp {
      display: flex;
      overflow: hidden;
      border-radius: var(--radius-control);
      border: var(--border-hair);
    }

    .surfaces span,
    .ramp span {
      flex: 1;
      padding: 18px 6px;
      text-align: center;
      font: var(--type-xs);
      color: var(--ink-2);
    }

    .ramp span {
      font-weight: 700;
    }

    .chip-go,
    .chip-primary,
    .chip-focus {
      padding: 8px 14px;
      border-radius: var(--radius-round);
      font: 600 0.8125rem/1 var(--font-body);
    }

    .chip-go {
      background: var(--go);
      color: var(--on-go);
    }

    .chip-primary {
      background: var(--primary);
      color: var(--on-primary);
    }

    .chip-focus {
      outline: var(--focus-width) solid var(--focus);
      outline-offset: var(--focus-offset);
    }

    .type-scale {
      display: grid;
      gap: var(--space-5);
    }

    .type-scale > div {
      display: grid;
      grid-template-columns: 180px minmax(0, 1fr);
      gap: var(--space-4);
      align-items: baseline;
      padding-bottom: var(--space-4);
      border-bottom: var(--border-hair);
    }

    @media (max-width: 720px) {
      .type-scale > div {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class GalleryFoundationsComponent {
  protected readonly hues = HUES;
  protected readonly owns = OWNS;
  protected readonly measured = signal<Record<string, string>>({});

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.measure();
      // The theme is changed on the root element; measure again in the new one.
      const observer = new MutationObserver(() =>
        requestAnimationFrame(() => this.measure()),
      );
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  private measure(): void {
    const root = this.host.nativeElement;
    const found: Record<string, string> = {};
    root.querySelectorAll('.swatches li').forEach((item, index) => {
      const hue = HUES[index];
      const white = item.querySelector('.on-white');
      const wash = item.querySelector('.on-wash');
      if (white) found[`${hue}-w`] = contrastOf(white);
      if (wash) found[`${hue}-ww`] = contrastOf(wash);
    });
    root.querySelectorAll('.inks li[style]').forEach((item, index) => {
      found[['ink', 'ink-2', 'ink-3'][index]] = contrastOf(item);
    });
    this.measured.set(found);
  }
}
