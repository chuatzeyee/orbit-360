import { RowActionDirective } from '../../../shared/ui/table/row-action.directive';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  MAX_SEARCH_LENGTH,
  PERSON_SORT_FIELDS,
  PERSON_STATUS_FILTERS,
  SORT_DIRECTIONS,
  USER_ROLES,
  type OrgUnitId,
  type PersonSummary,
  orgUnitLabel,
  orgUnitShort,
} from '@orbit360/contract';
import { BehaviorSubject, catchError, of, switchMap } from 'rxjs';
import {
  AvatarComponent,
  EmptyStateComponent,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  type IconName,
  StatusComponent,
  TableFootComponent,
  uniqueName,
} from '../../../shared/ui';
import { CanDirective } from '../../../shared/ui/can.directive';
import { PagedList } from '../../../shared/ui/list/paged-list';
import { PeopleApi } from './people.api';
import { explain } from './people-messages';
import {
  DEFAULT_QUERY,
  type PeopleQuery,
  addressOf,
  isNarrowed,
  queryFromAddress,
  requestOf,
} from './people-query';
import { ROLE_LOOK, toneStyle } from './people-look';
import { LIST, NONE, orgUnitWord } from './people-words';
import { ROLE_WORD, isPending, personStatusWord } from './stand-ins';

/** The icon of each status chip. */
const STATUS_ICON: Record<PeopleQuery['status'], IconName> = {
  ACTIVE: 'submitted',
  DEACTIVATED: 'person-off',
  ALL: 'people',
};

/** The orders the list offers, each a field and a direction, as one value of the select. */
const ORDERS = PERSON_SORT_FIELDS.flatMap((sort) =>
  SORT_DIRECTIONS.map((direction) => ({
    value: `${sort}.${direction}`,
    sort,
    direction,
    label: `${LIST.orders[sort]}, ${LIST.directions[direction]}`,
  })),
);

/**
 * People: everyone the product knows, paged, searched, filtered and ordered by the
 * server. The whole query is in the address, so a reload or
 * a bookmark shows the same people; a newer query replaces the one in flight, so an
 * older answer never overwrites a newer one. A role is plain text here and is never
 * changed from a row: a row has one action, which opens the person.
 */
@Component({
  selector: 'app-people-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    AvatarComponent,
    EmptyStateComponent,
    IconComponent,
    IllustrationComponent,
    StatusComponent,
    TableFootComponent,
    RowActionDirective,
    CanDirective,
  ],
  templateUrl: './people-list.page.html',
  styleUrl: './people-list.page.scss',
})
export class PeopleListPage {
  private readonly api = inject(PeopleApi);
  /** "Try again": the counts are read once more, with the list. */
  private readonly asked = new BehaviorSubject<void>(undefined);

  protected readonly words = LIST;
  protected readonly none = NONE;
  protected readonly roleWord = ROLE_WORD;
  protected readonly roles = USER_ROLES;
  protected readonly statuses = PERSON_STATUS_FILTERS;
  protected readonly orders = ORDERS;
  protected readonly maxSearch = MAX_SEARCH_LENGTH;
  protected readonly findId = uniqueName('find-people');
  protected readonly searchId = uniqueName('people-search');
  protected readonly roleId = uniqueName('people-role');
  protected readonly divisionFilterId = uniqueName('people-division');
  protected readonly orderId = uniqueName('people-order');
  protected readonly filtersId = uniqueName('people-filters');
  /** On a phone the three menus fold under one control; wider, they are always shown. */
  protected readonly filtersOpen = signal(false);
  protected readonly roleLook = ROLE_LOOK;
  protected readonly statusIcon = STATUS_ICON;

  /** The list's query, page and state: the holder, given this page's query and read. */
  protected readonly list = new PagedList<PersonSummary, PeopleQuery>({
    fromAddress: queryFromAddress,
    toAddress: addressOf,
    read: (query) => this.api.list(requestOf(query)),
  });
  protected readonly query = this.list.query;

  /** The counts of the lede, the Divisions and the roles on offer; null until read. */
  private readonly overview = toSignal(
    this.asked.pipe(
      switchMap(() => this.api.overview().pipe(catchError(() => of(null)))),
    ),
    { initialValue: null },
  );

  protected readonly failure = computed(
    () => explain(this.list.failure(), LIST.failed).notice,
  );
  protected readonly narrowed = computed(() => isNarrowed(this.query()));
  /** How many of the menus narrow the list, shown on the phone's folded control. */
  protected readonly filtersSet = computed(
    () =>
      Number(this.query().role !== null) +
      Number(this.query().divisionId !== null),
  );
  protected readonly lede = computed(() => {
    const overview = this.overview();
    return overview
      ? LIST.lede(overview.totalCount, overview.deactivatedCount)
      : '';
  });
  /**
   * How many people each status chip would list; null until the counts are read, and
   * null while a search, role, Division or manager narrows the list, since the counts
   * are of everyone and would then disagree with the table.
   */
  protected statusCount(status: PeopleQuery['status']): string | null {
    const overview = this.overview();
    if (
      !overview ||
      isNarrowed({ ...this.query(), status: DEFAULT_QUERY.status })
    ) {
      return null;
    }
    const counts = {
      ACTIVE: overview.totalCount - overview.deactivatedCount,
      DEACTIVATED: overview.deactivatedCount,
      ALL: overview.totalCount,
    };
    return String(counts[status]);
  }

  protected roleTone(role: PersonSummary['role']): Record<string, string> {
    return toneStyle(ROLE_LOOK[role].tone);
  }

  /** The Divisions the filter offers, retired ones marked. */
  protected readonly divisions = computed(() =>
    (this.overview()?.divisions ?? []).map((division) => ({
      id: division.id,
      label: orgUnitWord(division),
    })),
  );
  /** Whom the people listed report to, where the list is narrowed to one manager's people. */
  protected readonly managerName = computed(
    () => this.list.items()[0]?.manager?.displayName ?? null,
  );

  /** A change of search, filter or order starts again from the first page. */
  protected show(change: Partial<PeopleQuery>): void {
    this.list.show(change);
  }

  protected orderBy(value: string): void {
    const order = ORDERS.find((option) => option.value === value);
    if (order) {
      this.show({ sort: order.sort, direction: order.direction });
    }
  }

  protected clear(): void {
    this.list.show(DEFAULT_QUERY);
  }

  protected tryAgain(): void {
    this.asked.next();
    this.list.tryAgain();
  }

  protected divisionOf(value: string): OrgUnitId | null {
    return this.divisions().find(({ id }) => id === value)?.id ?? null;
  }

  /** A person's Division beside their name: the code alone (the organisation list); the full name on hover. */
  protected readonly divisionLabel = orgUnitShort;
  protected readonly divisionFull = orgUnitLabel;

  protected roleOf(value: string): PeopleQuery['role'] {
    return USER_ROLES.find((role) => role === value) ?? null;
  }

  protected statusWord(person: PersonSummary) {
    return personStatusWord(person.isActive, isPending(person));
  }

  /** The recorded manager, kept and marked when deactivated. */
  protected managerOf({ manager }: PersonSummary): string {
    if (!manager) {
      return NONE.manager;
    }
    return manager.isActive
      ? manager.displayName
      : `${manager.displayName} (${NONE.deactivated})`;
  }
}
