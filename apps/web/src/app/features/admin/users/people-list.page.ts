import { RowActionDirective } from '../../../shared/ui/table/row-action.directive';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { SiteSettingsStore } from '../../../core/site/site-settings.store';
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
import { LIST, NONE } from './people-words';
import { pathWord } from './person-org';
import { ROLE_WORD, isPending, personStatusWord } from './stand-ins';

/** The icon of each status chip. */
const STATUS_ICON: Record<PeopleQuery['status'], IconName> = {
  ACTIVE: 'submitted',
  DEACTIVATED: 'person-off',
  ALL: 'people',
};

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
  protected readonly maxSearch = MAX_SEARCH_LENGTH;
  protected readonly findId = uniqueName('find-people');
  protected readonly searchId = uniqueName('people-search');
  protected readonly roleId = uniqueName('people-role');
  protected readonly unitFilterId = uniqueName('people-unit');
  /** The organisation's own words for its levels. */
  protected readonly structure = inject(SiteSettingsStore).words;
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

  /** The counts of the lede, the organisation list and the roles on offer; null until read. */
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
      Number(this.query().unitId !== null),
  );
  protected readonly lede = computed(() => {
    const overview = this.overview();
    return overview
      ? LIST.lede(overview.totalCount, overview.deactivatedCount)
      : '';
  });
  /**
   * How many people each status chip would list; null until the counts are read, and
   * null while a search, role, entry or manager narrows the list, since the counts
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

  /** The entries the filter offers, in the order of the list, each by its path; retired ones marked. */
  protected readonly units = computed(() => {
    const units = this.overview()?.units ?? [];
    return units.map((unit) => ({
      id: unit.id,
      label: unit.isActive
        ? pathWord(unit, units)
        : `${pathWord(unit, units)} (${NONE.retired})`,
    }));
  });
  /**
   * The orders the list offers, each a field and a direction, as one value
   * of the select. The entry beside a name is one only where the
   * organisation writes one, and in its own word.
   */
  protected readonly orders = computed(() => {
    const words = this.structure();
    return PERSON_SORT_FIELDS.filter(
      (sort) => sort !== 'unit' || words.nameLevel !== null,
    ).flatMap((sort) =>
      SORT_DIRECTIONS.map((direction) => ({
        value: `${sort}.${direction}`,
        sort,
        direction,
        label: `${sort === 'unit' ? words.one() : LIST.orders[sort]}, ${LIST.directions[direction]}`,
      })),
    );
  });
  /** Whom the people listed report to, where the list is narrowed to one manager's people. */
  protected readonly managerName = computed(
    () => this.list.items()[0]?.manager?.displayName ?? null,
  );

  /** A change of search, filter or order starts again from the first page. */
  protected show(change: Partial<PeopleQuery>): void {
    this.list.show(change);
  }

  protected orderBy(value: string): void {
    const order = this.orders().find((option) => option.value === value);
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

  protected unitOf(value: string): OrgUnitId | null {
    return this.units().find(({ id }) => id === value)?.id ?? null;
  }

  /** The entry beside a person's name: the code alone (the organisation list); the full name on hover. */
  protected readonly unitLabel = orgUnitShort;
  protected readonly unitFull = orgUnitLabel;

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
