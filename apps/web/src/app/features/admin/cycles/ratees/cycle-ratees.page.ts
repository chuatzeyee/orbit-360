import { RowActionDirective } from '../../../../shared/ui/table/row-action.directive';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { ParamMap, Params } from '@angular/router';
import {
  type AddCycleRateesResult,
  type CycleRateeGroupCount,
  type CycleRateeSummary,
  type OrgUnitId,
  isId,
  orgUnitShort,
  type OrgUnitPlace,
} from '@orbit360/contract';
import { EMPTY, catchError, map, of } from 'rxjs';
import {
  AvatarComponent,
  DrawerComponent,
  EmptyStateComponent,
  FIELD,
  GROUP_ICON,
  IconComponent,
  SearchFieldComponent,
  TableFootComponent,
} from '../../../../shared/ui';
import { PagedList, type PageQuery } from '../../../../shared/ui/list/paged-list';
import { RATER_GROUP_MARK, RATER_GROUP_WORD } from '../cycle-labels';
import { type Notice, explain } from '../cycle-messages';
import { FailedComponent, NoticeComponent } from '../cycle-states.component';
import { COMMON, RATEES } from '../cycle-words';
import { CycleStore } from '../cycle.store';
import { CycleHeadComponent } from '../cycle/cycle-head.component';
import { CyclesApi } from '../cycles.api';
import { AddRateesDialogComponent } from './add-ratees-dialog.component';
import { RevieweePanelComponent } from './reviewee-panel.component';
import { PeopleApi } from '../../users/people.api';
import { pathWord } from '../../users/person-org';
import { SiteSettingsStore } from '../../../../core/site/site-settings.store';

/** The list's query: the page, the words searched for, and one entry of the organisation list when they are given. */
interface RateeQuery extends PageQuery {
  readonly search?: string;
  readonly unitId?: OrgUnitId;
}

/** `?page=2&search=ann&unit=<id>`; nothing for what is left at its default. */
const BY_PAGE_SEARCH_AND_UNIT = {
  fromAddress: (params: ParamMap): RateeQuery => {
    const page = Number(params.get('page'));
    const search = params.get('search')?.trim();
    const unit = params.get('unit');
    return {
      page: Number.isInteger(page) && page > 1 ? page : 1,
      ...(search ? { search } : {}),
      ...(isId<OrgUnitId>(unit) ? { unitId: unit } : {}),
    };
  },
  toAddress: (query: RateeQuery): Params => ({
    page: query.page > 1 ? query.page : null,
    search: query.search || null,
    unit: query.unitId ?? null,
  }),
} as const;

/** An entry as the filter offers it: its path, and a retired one marked. */
interface UnitChoice {
  readonly id: OrgUnitId;
  readonly label: string;
}

/** How long typing rests before the list is asked again. */
const TYPING_PAUSE_MS = 300;

/**
 * The reviewees of a cycle, which is also the overview by
 * reviewee: each person with their recorded manager and the reviewers
 * assigned in each rater group the cycle uses. A group that can never be shown is
 * marked in words. People are added only while the cycle is a draft; in any other
 * state the page has no control and says why. It holds assigned reviewers only, never
 * what has been submitted.
 */
@Component({
  selector: 'app-cycle-ratees-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AddRateesDialogComponent,
    AvatarComponent,
    CycleHeadComponent,
    DrawerComponent,
    EmptyStateComponent,
    FailedComponent,
    FIELD,
    IconComponent,
    NoticeComponent,
    RevieweePanelComponent,
    SearchFieldComponent,
    TableFootComponent,
    RowActionDirective,
  ],
  templateUrl: './cycle-ratees.page.html',
  styleUrl: './cycle-ratees.page.scss',
})
export class CycleRateesPage {
  private readonly api = inject(CyclesApi);
  private readonly directory = inject(PeopleApi);
  protected readonly store = inject(CycleStore);

  protected readonly words = RATEES;
  protected readonly label = RATER_GROUP_WORD;
  protected readonly mark = RATER_GROUP_MARK;
  protected readonly glyph = GROUP_ICON;
  protected readonly letters = { SELF: 'S', MANAGER: 'M', PEER: 'P', DIRECT_REPORT: 'DR' } as const;
  /** The words in the search field, sent once typing rests. */
  protected readonly term = signal('');
  /** The reviewee whose detail is open beside the table. */
  protected readonly chosen = signal<CycleRateeSummary | null>(null);
  protected readonly placeholders = [1, 2, 3, 4, 5];
  protected readonly adding = signal(false);
  /** What the last addition did, said beside the control. */
  protected readonly result = signal('');
  protected readonly notice = signal<Notice | null>(null);

  protected readonly list = new PagedList<CycleRateeSummary, RateeQuery>({
    ...BY_PAGE_SEARCH_AND_UNIT,
    read: (query) => {
      const cycle = this.store.cycle();
      return cycle ? this.api.ratees(cycle.id, query) : EMPTY;
    },
  });

  /** The organisation's own words for its levels. */
  protected readonly structure = inject(SiteSettingsStore).words;

  /**
   * The entries the filter offers: those of the level written beside a name
   * and of the levels above it, since that entry is what a reviewee is known
   * by here. Retired ones are marked: a retired entry stays on the people who
   * hold it, so it still narrows the list. Read once; where it cannot be
   * read, or the organisation writes no entry beside a name, there is no
   * filter.
   */
  private readonly allUnits = toSignal(
    this.directory.overview().pipe(
      map((overview) => overview.units),
      catchError(() => of<readonly OrgUnitPlace[]>([])),
    ),
    { initialValue: [] as readonly OrgUnitPlace[] },
  );
  protected readonly units = computed<readonly UnitChoice[]>(() => {
    const words = this.structure();
    const lowest = words.position(words.nameLevel?.id);
    const all = this.allUnits();
    return all
      .filter((unit) => {
        const at = words.position(unit.levelId);
        return at > 0 && at <= lowest;
      })
      .map((unit) => {
        const label = pathWord(unit, all);
        return {
          id: unit.id,
          label: unit.isActive ? label : this.words.retired(label),
        };
      });
  });

  /** A search or an entry narrows the list: an empty answer is then "no match", not "none yet". */
  protected readonly narrowed = computed(
    () => !!this.list.query().search || !!this.list.query().unitId,
  );

  protected readonly loading = computed(() => this.list.status() === 'loading');
  /**
   * Nobody is on the list yet: "Add reviewees" is then offered once, as the empty
   * state's one action, and not also in the header. Either answer counts, so that the
   * header's control does not show and then vanish while the empty list loads.
   */
  protected readonly nobodyYet = computed(
    () =>
      !this.narrowed() &&
      (this.list.status() === 'empty' || this.store.cycle()?.rateeCount === 0),
  );
  protected readonly failure = computed(() =>
    explain(this.list.failure(), this.words.failed),
  );
  /** Reviewees on this page with a group that can never be shown. */
  protected readonly withheldHere = computed(
    () =>
      this.list
        .items()
        .filter((row) => row.groups.some((group) => group.cannotReachMinimum))
        .length,
  );

  constructor() {
    this.term.set(this.list.query().search ?? '');
    let timer: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const term = this.term().trim();
      untracked(() => {
        clearTimeout(timer);
        if (term === (this.list.query().search ?? '')) {
          return;
        }
        timer = setTimeout(
          () => this.list.show(term ? { search: term } : { search: undefined }),
          TYPING_PAUSE_MS,
        );
      });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }

  /** Narrows the list to one entry and those below it, or none for all of them. */
  protected chooseUnit(value: string): void {
    this.list.show({
      unitId: isId<OrgUnitId>(value) ? value : undefined,
    });
  }

  /** Every narrowing off: the whole list again. */
  protected clearAll(): void {
    this.term.set('');
    this.list.show({ search: undefined, unitId: undefined });
  }

  protected choose(row: CycleRateeSummary): void {
    this.chosen.set(this.chosen()?.ratee.id === row.ratee.id ? null : row);
  }

  protected closed(open: boolean): void {
    if (!open) {
      this.chosen.set(null);
    }
  }

  /** What the words of a withheld cell say past its figure. */
  protected neededTail(minimum: number | null): string {
    return minimum === null ? '' : ` of ${minimum} needed`;
  }

  /**
   * The entry beside the name alone beneath it (never the username), with
   * the mark of a deactivated account in words.
   */
  protected about(row: CycleRateeSummary): string {
    const parts = [
      row.ratee.unit ? orgUnitShort(row.ratee.unit) : '',
      row.ratee.isActive ? '' : COMMON.deactivated,
    ];
    return parts.filter(Boolean).join(', ');
  }


  /** How many reviewers a group holds, in words where the figure alone would mislead. */
  protected reviewers(
    group: CycleRateeGroupCount,
    minimum: number | null,
  ): string {
    if (group.cannotReachMinimum && minimum !== null) {
      return this.words.needed(group.assignedCount, minimum);
    }
    return group.assignedCount === 0
      ? this.words.nobody
      : String(group.assignedCount);
  }

  /** What the columns a phone hides said, as one line of facts under the name. */
  protected sub(row: CycleRateeSummary, minimum: number | null): string {
    const manager = `${this.words.manager}: ${row.manager?.displayName ?? this.words.noManager}`;
    const groups = row.groups.map(
      (group) =>
        `${this.label[group.raterGroupType]}: ${this.reviewers(group, minimum)}`,
    );
    return [manager, ...groups].join(', ');
  }

  protected added(result: AddCycleRateesResult): void {
    this.notice.set(null);
    this.result.set(this.words.added(result));
    this.list.refresh();
    // The counts of the overview and the readiness follow from the list.
    this.store.reload();
  }
}
