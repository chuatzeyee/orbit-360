import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type CycleId,
  type Page,
  type RateeReportSummary,
  orgUnitShort,
} from '@orbit360/contract';
import {
  AvatarComponent,
  EmptyStateComponent,
  FIELD,
  IconComponent,
  type IconName,
  ProgressRingComponent,
  TableFootComponent,
  uniqueName,
} from '../../../shared/ui';
import { GROUP_NAME } from '../../reports/report-view/stand-ins/group-words';
import type { Loaded } from '../../reports/data/loaded';
import { refusalWords } from '../../reports/report-view/stand-ins/refusal-words';
import type { ListQuery } from './list-query';
import { ORDERS, groupsNotShown, orderOf } from './reports.words';

const SKELETON_ROWS = [1, 2, 3, 4, 5];

/** The glyph of each anonymous rater group. */
const GROUP_GLYPH: Readonly<Record<'PEER' | 'DIRECT_REPORT', IconName>> = {
  PEER: 'group-peer',
  DIRECT_REPORT: 'group-report',
};

/**
 * The list of a cycle's reports: the search and the order, then one row
 * for each reviewee with the entry beside their name, responses out of those assigned and the groups
 * not shown, named without a number. It shows exactly one of loading, rows, an empty
 * search and a failure. It holds no figure derived from an answer and
 * offers no order by one. What is asked for goes to the page, which puts
 * it in the address.
 */
@Component({
  selector: 'app-reports-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    FIELD,
    AvatarComponent,
    IconComponent,
    EmptyStateComponent,
    ProgressRingComponent,
    TableFootComponent,
  ],
  host: { role: 'region', '[attr.aria-labelledby]': 'id' },
  templateUrl: './reports-list.component.html',
  styleUrl: './reports-list.component.scss',
})
export class ReportsListComponent {
  readonly cycleId = input.required<CycleId>();
  readonly cycleName = input.required<string>();
  /** One page of the list; null before it has been asked for. */
  readonly list = input.required<Loaded<Page<RateeReportSummary>> | null>();
  /** The page, the search and the order that the address names. */
  readonly query = input.required<ListQuery>();

  /** Another page, search or order is wanted: what changes, for the page to put in the address. */
  readonly queryChange = output<Partial<ListQuery>>();
  /** The list failed to load and is to be read again. */
  readonly retry = output<void>();

  protected readonly id = uniqueName('reviewees');
  protected readonly orders = ORDERS;
  protected readonly skeletonRows = SKELETON_ROWS;

  protected readonly order = computed(() => orderOf(this.query()));

  /** A list that could not be loaded: never the words of an empty one. */
  protected readonly listFailed = computed(() => {
    const list = this.list();
    return list?.kind === 'FAILED' ? refusalWords(list, 'reports') : null;
  });

  /** The page of the list that is shown, or null while there is none. */
  protected readonly shown = computed(() => {
    const list = this.list();
    return list?.kind === 'CONTENT' ? list.value : null;
  });

  protected readonly rows = computed(() =>
    (this.shown()?.items ?? []).map(
      ({ ratee, completion, groupsNotShown: groups }) => ({
        id: ratee.id,
        name: ratee.displayName,
        address: ['/admin/reports', this.cycleId(), ratee.id],
        active: ratee.isActive,
        unit: ratee.unit ? orgUnitShort(ratee.unit) : '',
        responses: `${completion.submittedCount} of ${completion.assignedCount}`,
        share:
          completion.assignedCount > 0
            ? (completion.submittedCount / completion.assignedCount) * 100
            : 0,
        complete:
          completion.assignedCount > 0 &&
          completion.submittedCount === completion.assignedCount,
        notShownSaid:
          groups.length === 0 ? 'Every group shown' : groupsNotShown(groups),
        withheld: groups.map((group) => ({
          type: group,
          name: GROUP_NAME[group],
          icon: GROUP_GLYPH[group],
        })),
      }),
    ),
  );

  protected find(event: Event): void {
    event.preventDefault();
    const typed = new FormData(event.target as HTMLFormElement).get('search');
    this.queryChange.emit({
      search: typeof typed === 'string' ? typed.trim() : '',
      page: 1,
    });
  }

  protected clearSearch(): void {
    this.queryChange.emit({ search: '', page: 1 });
  }

  protected reorder(event: Event): void {
    const chosen = (event.target as HTMLSelectElement).value;
    const { sort, direction } =
      ORDERS.find((entry) => entry.value === chosen) ?? ORDERS[0];
    this.queryChange.emit({ sort, direction, page: 1 });
  }

  protected toPage(page: number): void {
    this.queryChange.emit({ page });
  }
}
