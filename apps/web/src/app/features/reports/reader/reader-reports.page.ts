import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AppDatePipe,
  AvatarComponent,
  CalloutComponent,
  EmptyStateComponent,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  SkeletonComponent,
  StatusComponent,
} from '../../../shared/ui';
import { refusalWords } from '../report-view/stand-ins/refusal-words';
import { ReaderListsStore } from './reader-lists.store';
import {
  ANONYMITY_RULE,
  MY_REPORTS,
  OPEN_REPORT,
  READER_WORDS,
  RELEASED,
  type ReaderView,
  TEAM_REPORTS,
  WHO_READS,
  closedOn,
  peopleCount,
} from './reader.words';

/**
 * My reports (`/reports`) and Team reports (`/reports/team`): one page with two views,
 * which the route's data chooses. Each row names a cycle, the
 * date it closed and the way to the report, and nothing derived from answers. Opened by its address with nothing to list, a view says that there is
 * no report to read yet and when one appears. The switch between the two
 * views is offered only to a person who has a team list.
 */
@Component({
  selector: 'app-reader-reports-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AppDatePipe,
    AvatarComponent,
    CalloutComponent,
    EmptyStateComponent,
    IconComponent,
    IllustrationComponent,
    PAGE_HEADER,
    SkeletonComponent,
    StatusComponent,
  ],
  providers: [ReaderListsStore],
  templateUrl: './reader-reports.page.html',
  styleUrl: './reader-reports.page.scss',
})
export class ReaderReportsPage {
  /** Which list, from the route's data. */
  readonly view = input<ReaderView>('mine');

  protected readonly store = inject(ReaderListsStore);
  protected readonly rule = ANONYMITY_RULE;
  protected readonly open = OPEN_REPORT;
  protected readonly released = RELEASED;
  protected readonly closedOn = closedOn;
  protected readonly peopleCount = peopleCount;
  protected readonly skeletons = [1, 2, 3];
  protected readonly views = [
    { view: 'mine', label: MY_REPORTS, icon: 'report-file', link: '/reports' },
    {
      view: 'team',
      label: TEAM_REPORTS,
      icon: 'group-report',
      link: '/reports/team',
    },
  ] as const;

  protected readonly words = computed(() => READER_WORDS[this.view()]);
  protected readonly whoReads = computed(() => WHO_READS[this.view()]);

  protected readonly mine = computed(() => {
    const state = this.store.lists();
    return state.kind === 'CONTENT' ? state.value.mine : [];
  });
  protected readonly team = computed(() => {
    const state = this.store.lists();
    return state.kind === 'CONTENT'
      ? state.value.team.filter((cycle) => cycle.ratees.length > 0)
      : [];
  });

  /** The rows of the view shown: none means the empty state. */
  protected readonly count = computed(() =>
    this.view() === 'mine' ? this.mine().length : this.team().length,
  );

  /** The two views side by side, for a person who has a team list or is on it. */
  protected readonly offerSwitch = computed(
    () => this.team().length > 0 || this.view() === 'team',
  );

  /** From an empty My reports to a team list that has rows. */
  protected readonly toTeam = computed(
    () => this.view() === 'mine' && this.team().length > 0,
  );

  protected readonly failure = computed(() => {
    const state = this.store.lists();
    return refusalWords(
      state.kind === 'FAILED'
        ? state
        : { code: null, details: undefined, requestId: null },
      'reports',
    );
  });

  /** How the load ended, said politely without moving focus. */
  protected readonly said = computed(() => {
    const state = this.store.lists();
    if (state.kind === 'FAILED') {
      return this.failure().title;
    }
    if (state.kind !== 'CONTENT') {
      return '';
    }
    return this.count() === 0
      ? this.words().emptyHeading
      : `${this.words().title} loaded`;
  });

  constructor() {
    this.store.load();
  }
}
