// A design on paper: every page of it in order, a page a sheet, drawn at rest with no
// control on it, in the light half of its colours. The sheets are mounted only for the
// length of a print and stand directly under the document's body, where the print sheet
// hides everything else: whichever view is open, the stage or the document, paper is
// the same.
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import type { ResolvedDesign, ResolvedPage } from '@orbit360/contract';
import { DesignStylesComponent } from '../design-styles.component';
import { DesignPageComponent } from '../page/design-page.component';
import {
  type StyleVars,
  fieldNameOf,
  fieldVars,
  themeVars,
} from '../page/theme-vars';

@Component({
  selector: 'app-design-print',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [DesignPageComponent, DesignStylesComponent],
  styleUrl: '../styles/print.scss',
  host: {
    class: 'nv-stage nv-print',
    'aria-hidden': 'true',
    // Nothing on a sheet is a control: a row that opens a page is only drawn here.
    inert: '',
    '[style]': 'theme()',
    '(window:beforeprint)': 'fill()',
    '(window:afterprint)': 'clear()',
  },
  template: `
    <app-design-styles />
    @for (page of sheets(); track page.key) {
      <div class="nv-sheet">
        <section
          class="nv-scene"
          [class.nv-scene--data]="page.align === 'TOP'"
          [class.nv-scene--story]="page.align !== 'TOP'"
          [attr.data-key]="page.key"
          [attr.data-field]="fieldOf(page)"
          [style]="varsOf(page)"
        >
          <div class="nv-scene__in">
            <div class="nv-scene__field"></div>
            <div class="nv-scene__body"><app-design-page [page]="page" /></div>
          </div>
        </section>
      </div>
    }
  `,
})
export class DesignPrintComponent {
  readonly design = input.required<ResolvedDesign>();

  private readonly printing = signal(false);
  protected readonly sheets = computed(() =>
    this.printing() ? this.design().pages : [],
  );
  protected readonly theme = computed(() => themeVars(this.design().theme));

  private readonly changes = inject(ChangeDetectorRef);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const view = inject(DOCUMENT);
    // Moved once it stands in its parent: created, it has no place yet, and the parent would put it back.
    afterNextRender(() => view.body.appendChild(host));
    // A print asked for by a script, or shown as a preview, changes the medium without the two events.
    const medium = view.defaultView?.matchMedia?.('print');
    const heard = (event: MediaQueryListEvent): void =>
      event.matches ? this.fill() : this.clear();
    medium?.addEventListener?.('change', heard);
    inject(DestroyRef).onDestroy(() => {
      medium?.removeEventListener?.('change', heard);
      host.remove();
    });
  }

  protected fieldOf(page: ResolvedPage): string {
    return fieldNameOf(page.field);
  }

  /** Paper takes the light half of a page's colours alone. */
  protected varsOf(page: ResolvedPage): StyleVars | null {
    return fieldVars(this.design().theme, page.field, true);
  }

  /** The print begins: the sheets are drawn at once, before the browser lays the paper out. */
  protected fill(): void {
    if (!this.printing()) {
      this.printing.set(true);
      this.changes.detectChanges();
    }
  }

  protected clear(): void {
    if (this.printing()) {
      this.printing.set(false);
      this.changes.detectChanges();
    }
  }
}
