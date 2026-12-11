import { TourComponent } from '../../../onboarding/tour/tour.component';
import { CYCLE_TOUR } from '../../../onboarding/tour/tours';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  IconComponent,
  type IconName,
  nameLength,
  PAGE_HEADER,
  type PageTone,
  StatusComponent,
} from '../../../../shared/ui';
import { CYCLE_STATUS_KIND, CYCLE_STATUS_WORD } from '../cycle-labels';
import { counted, surveyOf } from '../cycle-words';
import { CycleStore } from '../cycle.store';
import { dateRange, resultsKind, timeLeft } from './cycle-glance';
import {
  CycleCrumbsComponent,
  CycleLocatorComponent,
} from './cycle-locator.component';

/**
 * The header of every page of one cycle: the
 * breadcrumbs; the page's icon tile with the cycle's status pills and its survey; the
 * title; a meta row of dates, time left, reviewees, forms and the minimum; the actions
 * the page projects with the attribute `cycleActions`, on the right; and the cycle's
 * sections as tabs beneath.
 */
@Component({
  selector: 'app-cycle-head',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.long-name]': "fit() !== 'short'",
    '[class.longest-name]': "fit() === 'longest'",
  },
  imports: [
    PAGE_HEADER,
    CycleCrumbsComponent,
    CycleLocatorComponent,
    IconComponent,
    StatusComponent,
    TourComponent,
  ],
  template: `
    @if (store.cycle(); as cycle) {
      <app-page-header
        [heading]="heading() || cycle.name"
        [headingTitle]="fit() === 'longest' ? heading() || cycle.name : ''"
        [lede]="lede()"
        [icon]="icon()"
        [tone]="tone()"
      >
        <app-cycle-crumbs appPageLocator [here]="here()" />
        <div appPageStatus class="pills">
          <app-status [kind]="kind()" [large]="true">{{ word() }}</app-status>
          @if (results(); as results) {
            <app-status [kind]="results.kind" [large]="true">{{
              results.word
            }}</app-status>
          }
          <span class="pill lg outline">
            <app-icon name="survey" [size]="14" />{{ survey() }}
          </span>
          @if (tour()) {
            <app-tour name="cycle" [marks]="marks" />
          }
        </div>
        <div appPageMeta class="facts">
          <span><app-icon name="date-range" [size]="16" />{{ range() }}</span>
          @if (left(); as left) {
            <span><app-icon name="time-left" [size]="16" />{{ left }}</span>
          }
          <span><app-icon name="people" [size]="16" />{{ reviewees() }}</span>
          <span><app-icon name="choice" [size]="16" />{{ forms() }}</span>
          @if (cycle.minimum !== null) {
            <span class="minimum">
              <app-icon name="anonymity" [size]="16" />Minimum
              {{ cycle.minimum }} per anonymous group
            </span>
          }
        </div>
        <div appPageActions class="cycle-actions">
          <ng-content select="[cycleActions]" />
        </div>
      </app-page-header>
      <app-cycle-locator data-tour="cycle-parts" />
      <ng-content />
    }
  `,
  styles: `
    :host {
      display: block;
    }

    /* The title column never grows past the page for a long survey or a long name. */
    :host ::ng-deep .page-head > .c {
      grid-template-columns: minmax(0, 1fr);
    }

    .pill.outline {
      max-width: 100%;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .pills {
      display: contents;
    }

    /* Doubled to win over the header's own rule for what its meta row holds. */
    .facts.facts {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 18px;
      min-width: 0;
    }

    .facts > span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }

    .facts app-icon {
      color: var(--ink-3);
    }

    .cycle-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: var(--space-3);
      max-width: 560px;
    }

    .cycle-actions:empty {
      display: none;
    }

    @media (max-width: 899px) {
      .cycle-actions {
        justify-content: flex-start;
        max-width: none;
      }
    }

    /* A phone puts the cycle's content first: the decorative tile goes, the pills and
       the facts tighten, and the minimum, which the overview's details repeat, is left
       to them. */
    @media (max-width: 720px) {
      :host ::ng-deep .page-head .badges > .tile {
        display: none;
      }

      .facts.facts {
        gap: 4px 14px;
      }

      .facts .minimum {
        display: none;
      }

      .cycle-actions {
        width: 100%;
      }

      /* A long cycle name steps down a display size and balances its two lines; the
         longest is held to two, its whole name in the title and in the breadcrumbs. */
      :host(.long-name) ::ng-deep .page-head .headline {
        font: var(--type-title);
        letter-spacing: var(--track-title);
        overflow-wrap: anywhere;
      }

      :host(.longest-name) ::ng-deep .page-head .headline {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        overflow: hidden;
        font: var(--type-statement);
        letter-spacing: var(--track-statement);
      }
    }
  `,
})
export class CycleHeadComponent {
  /** The page's title; the cycle's name where none is given (the overview). */
  readonly heading = input('');
  /** The page itself in the breadcrumbs, after the cycle. */
  readonly here = input('');
  readonly lede = input('');
  /** Offers the walkthrough of the cycle page: the overview does. */
  readonly tour = input(false);
  protected readonly marks = CYCLE_TOUR;

  readonly icon = input<IconName>('cycle');
  readonly tone = input<PageTone>('amber');

  protected readonly store = inject(CycleStore);

  private readonly cycle = computed(() => this.store.cycle());
  /** How long the title is, so that a phone can keep it to two lines. */
  protected readonly fit = computed(() =>
    nameLength(this.heading() || (this.cycle()?.name ?? '')),
  );
  protected readonly kind = computed(
    () => CYCLE_STATUS_KIND[this.cycle()?.status ?? 'DRAFT'],
  );
  protected readonly word = computed(
    () => CYCLE_STATUS_WORD[this.cycle()?.status ?? 'DRAFT'].word,
  );
  protected readonly results = computed(() => {
    const cycle = this.cycle();
    return cycle ? resultsKind(cycle) : null;
  });
  protected readonly survey = computed(() => {
    const cycle = this.cycle();
    return cycle ? surveyOf(cycle.surveyVersion) : '';
  });
  protected readonly range = computed(() => {
    const cycle = this.cycle();
    return cycle ? dateRange(cycle) : '';
  });
  protected readonly left = computed(() => {
    const cycle = this.cycle();
    return cycle ? timeLeft(cycle) : '';
  });
  protected readonly reviewees = computed(() =>
    counted(this.cycle()?.rateeCount ?? 0, 'reviewee', 'reviewees'),
  );
  protected readonly forms = computed(() =>
    counted(this.cycle()?.assignmentCount ?? 0, 'assignment', 'assignments'),
  );
}
