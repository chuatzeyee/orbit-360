import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../../shared/ui';
import { QUICK } from './dashboard-words';

/**
 * Ways to the pages an administrator starts work on that the dashboard does not already
 * lead to: solid cards, each a plain link to a page that
 * exists.
 */
@Component({
  selector: 'app-quick-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  host: { role: 'navigation', '[attr.aria-label]': 'words.label' },
  template: `
    @for (item of words.items; track item.link) {
      <a class="qa" [routerLink]="item.link">
        <span class="tile" [class]="'t-' + item.tone"
          ><app-icon [name]="item.icon"
        /></span>
        <span class="t">
          <b>{{ item.title }}</b>
          <small>{{ item.sub }}</small>
        </span>
        <app-icon class="arrow" name="chevron-right" [size]="18" />
      </a>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-4);
    }

    .qa {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-4);
      border: var(--border-hair);
      border-radius: var(--radius-float);
      background: var(--paper-raised);
      box-shadow: var(--shadow-1);
      color: var(--ink);
      text-decoration: none;
      transition:
        background-color var(--motion-open) var(--ease),
        border-color var(--motion-open) var(--ease);
    }

    .qa:hover {
      border-color: var(--rule-2);
      box-shadow: var(--shadow-2);
    }

    .t {
      flex: 1;
      min-width: 0;
    }

    .t b {
      display: block;
      font-weight: 620;
    }

    .t small {
      display: block;
      font: var(--type-xs);
      color: var(--ink-3);
    }

    .arrow {
      color: var(--ink-3);
    }

    @media (max-width: 640px) {
      :host {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class QuickActionsComponent {
  protected readonly words = QUICK;
}
