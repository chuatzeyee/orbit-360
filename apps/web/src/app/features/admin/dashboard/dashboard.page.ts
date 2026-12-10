import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../../core/auth/session.service';
import { LookService } from '../../../core/theme/look.service';
import {
  EmptyStateComponent,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  SkeletonComponent,
  uniqueName,
} from '../../../shared/ui';
import { explain } from '../users/people-messages';
import { CyclesGlanceComponent } from './cycles-glance.component';
import {
  BY_GROUP,
  DASHBOARD,
  LOADING,
  NOT_STARTED,
  OTHER_VIEWS,
  STATES,
} from './dashboard-words';
import { GetStartedComponent } from './get-started.component';
import { greeting, longDate } from './greeting';
import { headline } from './headline';
import { HomeHeroComponent } from './home-hero.component';
import { HomeStore } from './home.store';
import { InstrumentDashboardComponent } from './instrument-dashboard.component';
import { KeyFiguresComponent } from './key-figures.component';
import { nextActions } from './next-actions';
import { NotStartedTableComponent } from './not-started-table.component';
import { QuickActionsComponent } from './quick-actions.component';
import { RaterGroupTableComponent } from './rater-group-table.component';
import { ReportsAtRiskComponent } from './reports-at-risk.component';
import { ReviewerSplitComponent } from './reviewer-split.component';

/**
 * The administrators' home: a hero with the state
 * of the cycle in view and the one next action, then for an active cycle the key
 * figures and cards in rows of equal height, then the cycles and the quick actions.
 * Where there is no cycle to show, a greeting and the steps to a first cycle instead. The
 * cycle is named by the address, or chosen by the server where the address names none. The page shows exactly one of loading, the view, not found and
 * failed; it chooses words and computes no figure, and a figure that could not be read
 * is never shown as nought. Under the Instrument look (an A/B comparison,
 * LookService) the content is the Instrument composition instead; the loading, not found
 * and failed states are the same under both.
 */
@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HomeStore],
  imports: [
    RouterLink,
    PAGE_HEADER,
    EmptyStateComponent,
    IconComponent,
    IllustrationComponent,
    SkeletonComponent,
    CyclesGlanceComponent,
    GetStartedComponent,
    HomeHeroComponent,
    InstrumentDashboardComponent,
    KeyFiguresComponent,
    NotStartedTableComponent,
    QuickActionsComponent,
    RaterGroupTableComponent,
    ReportsAtRiskComponent,
    ReviewerSplitComponent,
  ],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  /** The cycle the address names, from its query; absent where the server is to choose. */
  readonly cycle = input<string>();

  protected readonly store = inject(HomeStore);
  private readonly session = inject(SessionService);
  private readonly looks = inject(LookService);

  protected readonly title = DASHBOARD;
  protected readonly loading = LOADING;
  protected readonly states = STATES;
  protected readonly byGroup = BY_GROUP;
  protected readonly notStarted = NOT_STARTED;
  protected readonly groupsId = uniqueName('by-rater-group');
  protected readonly notStartedId = uniqueName('not-started');
  protected readonly skeletons = [1, 2, 3, 4];

  protected readonly state = this.store.state;
  /** The look in force: the one place on the page that chooses between the two compositions. */
  protected readonly look = this.looks.look;
  protected readonly name = computed(
    () => this.session.person()?.displayName ?? null,
  );
  /** The answer as the server sent it, once there is one. */
  protected readonly home = computed(() => {
    const state = this.state();
    return state.kind === 'CONTENT' ? state.home : null;
  });
  protected readonly active = computed(() => {
    const view = this.home()?.view;
    return view?.status === 'ACTIVE' ? view : null;
  });
  /** Where there is no cycle to show: the date and the greeting above the steps. */
  protected readonly date = computed(() => {
    const home = this.home();
    return home ? longDate(home.today) : '';
  });
  protected readonly hello = computed(() => {
    const home = this.home();
    return home ? greeting(home.readAt, this.name()) : '';
  });
  protected readonly headline = computed(() => {
    const home = this.home();
    return home ? headline(home) : '';
  });
  protected readonly archived = computed(() => {
    const named = this.home()?.archivedCycleNamed;
    return named ? OTHER_VIEWS.archived(named, false) : '';
  });
  protected readonly actions = computed(() => {
    const home = this.home();
    return home ? nextActions(home) : [];
  });
  protected readonly failure = computed(() => {
    const state = this.state();
    return state.kind === 'FAILED'
      ? explain(state.error, STATES.failed).notice
      : null;
  });

  constructor() {
    effect(() => {
      const cycle = this.cycle();
      untracked(() => this.store.load(cycle));
    });
  }
}
