import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdminHome, AdminHomeView } from '@orbit360/contract';
import {
  type HeadMeta,
  IconComponent,
  type IconName,
  InstrumentHeadComponent,
  formatDate,
  formatDateOnly,
  uniqueName,
} from '../../../shared/ui';
import { DASHBOARD, HERO, OTHER_VIEWS, QUICK } from './dashboard-words';
import { longDate } from './greeting';
import { headline, statusLine } from './headline';
import { InstrumentAnonymityComponent } from './instrument-anonymity.component';
import { InstrumentChaseComponent } from './instrument-chase.component';
import { InstrumentCyclesComponent } from './instrument-cycles.component';
import { InstrumentFiguresComponent } from './instrument-figures.component';
import { InstrumentGroupsComponent } from './instrument-groups.component';
import { InstrumentNeedsYouComponent } from './instrument-needs-you.component';
import { HEAD_ACTION, META, OTHER } from './instrument-words';
import { type NextAction, actionIcon } from './next-actions';

/** The strip under the title for the cycle in view: where it stands in the calendar. */
function metaOf(view: AdminHomeView | null): readonly HeadMeta[] {
  if (view === null) {
    return [];
  }
  const start = formatDateOnly(view.cycle.startDate);
  const end = formatDateOnly(view.cycle.endDate);
  switch (view.status) {
    case 'ACTIVE': {
      const closes =
        view.daysLeft < 0
          ? META.ended(end)
          : view.daysLeft === 0
            ? META.closesToday(end)
            : META.closes(end, view.daysLeft);
      return [{ text: statusLine(view), tone: 'live' }, { text: closes }];
    }
    case 'DRAFT':
      return [{ text: OTHER.draft }, { text: META.plannedFor(start, end) }];
    case 'CLOSED':
      return [
        { text: META.closedOn(formatDate(view.closedAt)) },
        { text: META.responses(view.submittedCount, view.totalCount) },
        { text: view.resultsReleased ? HERO.released : HERO.notReleased },
      ];
  }
}

/**
 * The Instrument composition of the administrators' home: the page head with the cycle's name as its one serif title, the
 * strip of where the cycle stands and today's date, and the actions; then for an
 * active cycle the forms submitted beside the dial by rater group, what needs the
 * administrator beside the anonymity check, and the cycles beside the quick actions.
 * No greeting, no icon tiles, no ring. Every figure is the server's.
 */
@Component({
  selector: 'app-instrument-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    IconComponent,
    InstrumentHeadComponent,
    InstrumentAnonymityComponent,
    InstrumentChaseComponent,
    InstrumentCyclesComponent,
    InstrumentFiguresComponent,
    InstrumentGroupsComponent,
    InstrumentNeedsYouComponent,
  ],
  templateUrl: './instrument-dashboard.component.html',
  styleUrl: './instrument-dashboard.component.scss',
})
export class InstrumentDashboardComponent {
  readonly home = input.required<AdminHome>();
  /** The next actions of the home, already narrowed to the pages that are built. */
  readonly actions = input.required<readonly NextAction[]>();
  /** The signed-in administrator's display name. The Instrument head has no greeting, so it is not shown. */
  readonly name = input<string | null>(null);
  /** Another part of the page holds its one main button: the first action here is an ordinary one. */
  readonly calm = input(false);

  protected readonly words = HEAD_ACTION;
  protected readonly quick = QUICK;
  protected readonly quickId = uniqueName('quick-actions');

  protected readonly active = computed(() => {
    const view = this.home().view;
    return view?.status === 'ACTIVE' ? view : null;
  });
  protected readonly title = computed(
    () => this.home().view?.cycle.name ?? DASHBOARD,
  );
  protected readonly meta = computed((): readonly HeadMeta[] => [
    ...metaOf(this.home().view),
    { text: longDate(this.home().today), tone: 'muted' },
  ]);
  /** The headline of the rule, where there is no active cycle to draw. */
  protected readonly headline = computed(() => headline(this.home()));
  protected readonly needsSurvey = computed(() => {
    const { view, surveyVersionOnOffer } = this.home();
    return view === null && !surveyVersionOnOffer
      ? OTHER_VIEWS.needsSurvey
      : '';
  });
  protected readonly archived = computed(() => {
    const { archivedCycleNamed, view } = this.home();
    return archivedCycleNamed
      ? OTHER_VIEWS.archived(archivedCycleNamed, view !== null)
      : '';
  });

  protected iconOf(action: NextAction): IconName {
    return actionIcon(action);
  }
}
