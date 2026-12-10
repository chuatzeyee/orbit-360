import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../icon/icon.component';
import type { IconName } from '../icon/icon-name';

/** One step of the way to a page. The last is the page itself and has no link. */
export interface Crumb {
  readonly label: string;
  /** Where the crumb leads; ignored on the last crumb. */
  readonly link?: string | unknown[];
  /** The area's icon, drawn at 15 pixels before the words. Decorative. */
  readonly icon?: IconName;
}

/**
 * Breadcrumbs: from the area down to the page,
 * each crumb with its area's icon, separated by chevrons; the page itself is plain text
 * marked as the current page. On phones the crumbs between the first and the last
 * collapse to an ellipsis that leads to the parent. Not used on area landing pages, the
 * administrators' home, My feedback or in focus mode.
 */
@Component({
  selector: 'app-breadcrumbs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    <nav aria-label="Breadcrumb">
      <ol>
        @for (crumb of crumbs(); track $index; let i = $index, last = $last) {
          @if (i > 0) {
            <li
              class="sep"
              aria-hidden="true"
              [class.mid]="i > 1 && isMiddle(i)"
            >
              <app-icon name="chevron-right" [size]="14" />
            </li>
          }
          @if (i === 1 && parent(); as parent) {
            <li class="more">
              <a [routerLink]="parent.link" [attr.aria-label]="parent.label"
                >…</a
              >
            </li>
          }
          <li [class.mid]="isMiddle(i)">
            @if (last || !crumb.link) {
              <span [attr.aria-current]="last ? 'page' : null">
                @if (crumb.icon) {
                  <app-icon [name]="crumb.icon" [size]="14" />
                }
                {{ crumb.label }}
              </span>
            } @else {
              <a [routerLink]="crumb.link">
                @if (crumb.icon) {
                  <app-icon [name]="crumb.icon" [size]="14" />
                }
                {{ crumb.label }}
              </a>
            }
          </li>
        }
      </ol>
    </nav>
  `,
  styleUrl: './breadcrumbs.component.scss',
})
export class BreadcrumbsComponent {
  readonly crumbs = input.required<readonly Crumb[]>();

  /** The parent of the page, which the ellipsis leads to; only when there are middle crumbs. */
  protected readonly parent = computed(() => {
    const crumbs = this.crumbs();
    const parent = crumbs.length > 2 ? crumbs[crumbs.length - 2] : undefined;
    return parent?.link ? parent : undefined;
  });

  /** The crumbs between the first and the last, which fold away on phones. */
  protected isMiddle(index: number): boolean {
    return !!this.parent() && index > 0 && index < this.crumbs().length - 1;
  }
}
