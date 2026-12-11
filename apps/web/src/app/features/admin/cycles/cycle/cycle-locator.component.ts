import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  type IsActiveMatchOptions,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import {
  BreadcrumbsComponent,
  type Crumb,
  IconComponent,
  type IconName,
} from '../../../../shared/ui';
import { FRAME } from '../cycle-words';
import { CycleStore } from '../cycle.store';
import { CYCLES_PATH, sectionsFor } from './cycle-sections';

/**
 * The way back: Cycles, then the cycle, then the page.
 * Without a cycle in the store (creating one, or while one loads) it is Cycles alone,
 * followed by `here` where it is given.
 */
@Component({
  selector: 'app-cycle-crumbs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BreadcrumbsComponent],
  template: `<app-breadcrumbs [crumbs]="crumbs()" />`,
})
export class CycleCrumbsComponent {
  /** The page itself, after the cycle: "Reviewees". Empty on the cycle's overview. */
  readonly here = input('');

  private readonly store = inject(CycleStore, { optional: true });

  protected readonly crumbs = computed((): readonly Crumb[] => {
    const cycles: Crumb = { label: 'Cycles', link: CYCLES_PATH, icon: 'cycle' };
    const cycle = this.store?.cycle();
    const here = this.here();
    const trail: Crumb[] = [cycles];
    if (cycle) {
      trail.push({ label: cycle.name, link: [CYCLES_PATH, cycle.id] });
    }
    if (here) {
      trail.push({ label: here });
    }
    // A single crumb would be drawn as the current page, with no way back.
    return trail.length === 1 ? [cycles, { label: 'This cycle' }] : trail;
  });
}

const SECTION_ICON: Readonly<Record<string, IconName>> = {
  '': 'gauge',
  reviewees: 'people',
  assignments: 'choice',
};

/**
 * A cycle's sections as underline tabs that are links:
 * each with its icon and, where the cycle counts them, a badge; the current one marked
 * for assistive technology. It is the one list of sections, `CYCLE_SECTIONS`.
 */
@Component({
  selector: 'app-cycle-locator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  template: `
    @if (sections().length > 0) {
      <nav class="tabs" [attr.aria-label]="words.sections">
        @for (section of sections(); track section.path) {
          <a
            class="tab"
            [routerLink]="section.link"
            routerLinkActive="current"
            ariaCurrentWhenActive="page"
            [routerLinkActiveOptions]="activeWhen"
          >
            <span class="tab-line">
              <app-icon [name]="section.icon" [size]="18" />
              {{ section.label }}
              @if (section.count !== null) {
                <span class="badge">{{ section.count }}</span>
              }
            </span>
          </a>
        }
      </nav>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-top: var(--space-6);
    }

    /* On a phone the three sections share the width, so none is cut off at the edge:
       the icons go and the labels centre in equal tabs. */
    @media (max-width: 720px) {
      :host {
        margin-top: var(--space-5);
      }

      .tab {
        flex: 1 1 auto;
        align-items: center;
        min-width: 0;
        padding-inline: var(--space-1);
      }

      .tab-line {
        gap: 6px;
      }

      .tab app-icon {
        display: none;
      }
    }

    /* The narrowest phones: the words alone fill the row; the counts are in the head above. */
    @media (max-width: 359px) {
      .badge {
        display: none;
      }
    }
  `,
})
export class CycleLocatorComponent {
  protected readonly store = inject(CycleStore);
  protected readonly words = FRAME;
  /** A section is current on its own path, whatever its list's search, filters or page. */
  protected readonly activeWhen: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };

  protected readonly sections = computed(() => {
    const cycle = this.store.cycle();
    if (!cycle) {
      return [];
    }
    const counts: Readonly<Record<string, number | null>> = {
      '': null,
      reviewees: cycle.rateeCount,
      assignments: cycle.assignmentCount,
    };
    return sectionsFor(cycle.status).map((section) => ({
      ...section,
      icon: SECTION_ICON[section.path] ?? 'cycle',
      count: counts[section.path] ?? null,
      link: [CYCLES_PATH, cycle.id, ...(section.path ? [section.path] : [])],
    }));
  });
}
