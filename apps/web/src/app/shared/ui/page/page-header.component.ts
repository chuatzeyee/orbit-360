import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  computed,
  contentChild,
  input,
} from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import type { IconName } from '../icon/icon-name';
import { SkeletonComponent } from '../state/skeleton.component';

/** Marks what sits above the title: the breadcrumbs, or what the page belongs to. */
@Directive({ selector: '[appPageLocator]' })
export class PageLocatorDirective {}

/** Marks what follows: the page's main action with the fact that prompts it, or the anonymity rule. */
@Directive({ selector: '[appPageAside]' })
export class PageAsideDirective {}

/** Marks the status pills beside the icon tile, above the title. */
@Directive({ selector: '[appPageStatus]' })
export class PageStatusDirective {}

/** Marks the meta row under the title: icons of 16 pixels with dates, counts, owner. */
@Directive({ selector: '[appPageMeta]' })
export class PageMetaDirective {}

/** Marks the actions at the right: secondary buttons, then at most one go button. */
@Directive({ selector: '[appPageActions]' })
export class PageActionsDirective {}

/** The hues an area's icon tile may take. */
export type PageTone =
  | 'royal'
  | 'lavender'
  | 'iris'
  | 'orchid'
  | 'rose'
  | 'coral'
  | 'amber'
  | 'emerald'
  | 'slate';

/**
 * The first row of a page: the breadcrumbs, then
 * the area's icon tile with the status pills, the display title, the meta row and the
 * lede on the left, and the actions on the right. A third column (the aside) appears
 * only when something is given for it. The title is the page's one main heading, a
 * noun; while the page loads, or has no heading to give yet, a placeholder stands for
 * it: the heading is never the word "Loading" and never empty.
 */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonComponent, IconComponent],
  host: {
    class: 'row page-head',
    '[class.r3]': '!!aside()',
    '[class.has-acts]': '!!actions()',
  },
  template: `
    <div class="m"><ng-content select="[appPageLocator]" /></div>
    <div class="c">
      @if (icon() || status()) {
        <div class="badges">
          @if (icon(); as icon) {
            <span class="tile" [style]="toneStyle()">
              <app-icon [name]="icon" [size]="24" />
            </span>
          }
          <ng-content select="[appPageStatus]" />
        </div>
      }
      @if (loading() || !heading().trim()) {
        <app-skeleton
          class="skeleton-headline"
          [label]="loadingLabel()"
          [lines]="2"
        />
      } @else {
        <h1 class="headline" [attr.title]="headingTitle() || null">{{ heading() }}</h1>
        @if (meta()) {
          <div class="meta"><ng-content select="[appPageMeta]" /></div>
        }
        @if (lede()) {
          <p class="lede">{{ lede() }}</p>
        }
      }
      <ng-content />
    </div>
    @if (actions()) {
      <div class="acts"><ng-content select="[appPageActions]" /></div>
    }
    @if (aside()) {
      <div class="a"><ng-content select="[appPageAside]" /></div>
    }
  `,
  styleUrl: './page-header.component.scss',
})
export class PageHeaderComponent {
  /** The title (a noun), or on a page that reports a situation, its opening sentence. */
  readonly heading = input('');
  /** The whole title, given where a phone may show it held to two lines. */
  readonly headingTitle = input('');
  /** One line beneath it: what the page counts. */
  readonly lede = input('');
  readonly loading = input(false);
  /** What is loading, as it is said after a second: "Loading the report". */
  readonly loadingLabel = input('');
  /** The area's icon, drawn in a 52 pixel tile beside the status pills. Decorative. */
  readonly icon = input<IconName>();
  /** The tile's hue: the area's own. */
  readonly tone = input<PageTone>('royal');

  protected readonly aside = contentChild(PageAsideDirective);
  protected readonly status = contentChild(PageStatusDirective);
  protected readonly meta = contentChild(PageMetaDirective);
  protected readonly actions = contentChild(PageActionsDirective);

  protected readonly toneStyle = computed(() => {
    const tone = this.tone();
    return { '--tw': `var(--${tone}-wash)`, '--td': `var(--${tone}-deep)` };
  });
}

/** Everything a screen imports to use the page header. */
export const PAGE_HEADER = [
  PageHeaderComponent,
  PageLocatorDirective,
  PageAsideDirective,
  PageStatusDirective,
  PageMetaDirective,
  PageActionsDirective,
] as const;
