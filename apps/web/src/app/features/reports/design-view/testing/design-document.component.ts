// Test support only: a design as a document, every page of it in order, one under
// another, each on its own field, drawn at rest by the same blocks the stage plays. The
// specs of the blocks draw through it. A row that opens a page scrolls to it and gives
// its title the focus.
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  computed,
  forwardRef,
  inject,
  input,
} from '@angular/core';
import type { ResolvedDesign, ResolvedPage } from '@orbit360/contract';
import { DESIGN_NAV, type DesignNav, titleIdOf } from '../design-nav';
import { DesignStylesComponent } from '../design-styles.component';
import { DesignPageComponent } from '../page/design-page.component';
import {
  type StyleVars,
  fieldNameOf,
  fieldVars,
  themeVars,
} from '../page/theme-vars';

@Component({
  selector: 'app-design-document',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [DesignPageComponent, DesignStylesComponent],
  providers: [
    {
      provide: DESIGN_NAV,
      useExisting: forwardRef(() => DesignDocumentComponent),
    },
  ],
  styleUrl: '../styles/document.scss',
  host: { class: 'nv-stage dv-doc', '[style]': 'theme()' },
  template: `
    <app-design-styles />
    @for (page of design().pages; track page.key) {
      <section
        class="dv-doc__page"
        [class.nv-scene--data]="page.align === 'TOP'"
        [id]="'page-' + page.key"
        [attr.data-key]="page.key"
        [attr.data-field]="fieldOf(page)"
        [attr.aria-labelledby]="titleId(page.key)"
        [style]="varsOf(page)"
      >
        <app-design-page [page]="page" />
      </section>
    }
  `,
})
export class DesignDocumentComponent implements DesignNav {
  readonly design = input.required<ResolvedDesign>();

  protected readonly theme = computed(() => themeVars(this.design().theme));
  protected readonly titleId = titleIdOf;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  protected fieldOf(page: ResolvedPage): string {
    return fieldNameOf(page.field);
  }

  protected varsOf(page: ResolvedPage): StyleVars | null {
    return fieldVars(this.design().theme, page.field);
  }

  /** Scrolls to a page and gives its title the focus; the address is not touched. */
  open(pageKey: string): void {
    // Found by its key as text, never as a selector: a key is the design's own.
    const target = Array.from(
      this.host.querySelectorAll<HTMLElement>('.dv-doc__page'),
    ).find((page) => page.dataset['key'] === pageKey);
    if (!target) {
      return;
    }
    const reduce = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    target.scrollIntoView({
      behavior: reduce ? 'auto' : 'smooth',
      block: 'start',
    });
    const title =
      Array.from(target.querySelectorAll<HTMLElement>('[id]')).find(
        ({ id }) => id === titleIdOf(pageKey),
      ) ?? target;
    title.setAttribute('tabindex', '-1');
    title.focus({ preventScroll: true });
  }
}
