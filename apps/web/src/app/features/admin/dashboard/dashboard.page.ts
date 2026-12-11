import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { AgreementDueComponent } from '../../data-protection/agreement-due.component';
import { SetupChecklistComponent } from '../../onboarding/setup-checklist.component';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../../core/auth/session.service';
import {
  EmptyStateComponent,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  SkeletonComponent,
} from '../../../shared/ui';
import { explain } from '../users/people-messages';
import { DASHBOARD, LOADING, STATES } from './dashboard-words';
import { HomeStore } from './home.store';
import { InstrumentDashboardComponent } from './instrument-dashboard.component';
import { nextActions } from './next-actions';

/**
 * The administrators' home: the state of the cycle in view and what needs the
 * administrator, drawn by one composition from the server's answer. The cycle is named
 * by the address, or chosen by the server where the address names none. The page shows
 * exactly one of loading, the view, not found and failed; it chooses words and computes
 * no figure, and a figure that could not be read is never shown as nought.
 */
@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HomeStore],
  imports: [
    AgreementDueComponent,
    SetupChecklistComponent,
    RouterLink,
    PAGE_HEADER,
    EmptyStateComponent,
    IconComponent,
    IllustrationComponent,
    SkeletonComponent,
    InstrumentDashboardComponent,
  ],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  /** The cycle the address names, from its query; absent where the server is to choose. */
  readonly cycle = input<string>();

  protected readonly store = inject(HomeStore);
  private readonly session = inject(SessionService);

  protected readonly title = DASHBOARD;
  protected readonly loading = LOADING;
  protected readonly states = STATES;
  protected readonly skeletons = [1, 2, 3, 4];

  /** The set-up's checklist is on the page: it holds the page's one main button. */
  protected readonly settingUp = signal(false);
  protected readonly state = this.store.state;
  protected readonly name = computed(
    () => this.session.person()?.displayName ?? null,
  );
  /** The answer as the server sent it, once there is one. */
  protected readonly home = computed(() => {
    const state = this.state();
    return state.kind === 'CONTENT' ? state.home : null;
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
