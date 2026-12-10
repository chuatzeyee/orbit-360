import { type Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  type ParamMap,
  type Params,
  Router,
} from '@angular/router';
import {
  BehaviorSubject,
  type Observable,
  catchError,
  combineLatest,
  concat,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';

/** The four things a list can be showing, of which it shows exactly one. */
export type ListStatus = 'loading' | 'content' | 'empty' | 'failed';

/** One page of a list as the server answers it: the contract's `Page<T>` is one. */
export interface PageOfItems<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** What every list's query holds: the page, counted from 1. */
export interface PageQuery {
  readonly page: number;
}

export interface PagedListOptions<T, Q extends PageQuery> {
  /** The query the address holds. Anything in it that is not a value of the query is read as absent. */
  readonly fromAddress: (params: ParamMap) => Q;
  /** The query as the address holds it; null for what is left out. */
  readonly toAddress: (query: Q) => Params;
  /** Reads one page under a query. The holder knows no API: it is given its read. */
  readonly read: (query: Q) => Observable<PageOfItems<T>>;
}

interface Held<T> {
  readonly status: ListStatus;
  readonly page: PageOfItems<T> | null;
  readonly failure: unknown;
}

const LOADING: Held<never> = { status: 'loading', page: null, failure: null };

/** For a list whose whole query is its page: `?page=2`, and nothing for the first. */
export const BY_PAGE = {
  fromAddress: (params: ParamMap): PageQuery => {
    const page = Number(params.get('page'));
    return { page: Number.isInteger(page) && page > 1 ? page : 1 };
  },
  toAddress: (query: PageQuery): Params => ({
    page: query.page > 1 ? query.page : null,
  }),
} as const;

/**
 * The state of a paged list: its query, read from and kept in the address
 * so that a reload or a shared link shows the same rows; the page the server answered
 * with; and exactly one of loading, content, empty and failed. A new query cancels the
 * read in flight, so an older answer never overwrites a newer one. Its totals feed
 * `<app-table-foot>`.
 *
 * Make one in a component's field initialiser: it reads the route the component is on.
 */
export class PagedList<T, Q extends PageQuery> {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  /** Asks for the page again; `quiet` keeps the rows on screen until the answer comes. */
  private readonly again = new BehaviorSubject({ quiet: false });
  private readonly held: Signal<Held<T>>;

  readonly query: Signal<Q>;
  readonly status = computed(() => this.held().status);
  readonly items = computed(() => this.held().page?.items ?? []);
  readonly total = computed(() => this.held().page?.total ?? 0);
  readonly pageSize = computed(() => this.held().page?.pageSize);
  /** What a failed read threw: the screen chooses its words from it. */
  readonly failure = computed(() => this.held().failure);

  constructor(private readonly options: PagedListOptions<T, Q>) {
    const query = this.route.queryParamMap.pipe(map(options.fromAddress));
    this.query = toSignal(query, { requireSync: true });
    let last: Held<T> = LOADING;
    let answered: object | null = null;
    this.held = toSignal(
      combineLatest([query, this.again]).pipe(
        switchMap(([asked, again]) => {
          // Quiet only for the refresh itself, not for a later change of query.
          const quietly =
            again.quiet && again !== answered && last.status === 'content';
          answered = again;
          return concat(
            of(quietly ? last : LOADING),
            options.read(asked).pipe(
              map((page) => this.holding(page)),
              catchError((failure: unknown) =>
                of<Held<T>>({ status: 'failed', page: null, failure }),
              ),
            ),
          );
        }),
        tap((held) => (last = held)),
      ),
      { initialValue: LOADING },
    );
  }

  /** Changes the query in the address. A change that names no page returns to the first. */
  show(change: Partial<Q>): void {
    const query = { ...this.query(), page: 1, ...change };
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: this.options.toAddress(query),
    });
  }

  /** "Try again": the list is loading once more. */
  tryAgain(): void {
    this.again.next({ quiet: false });
  }

  /** Reads the page again after a change, keeping its rows on screen until the answer comes. */
  refresh(): void {
    this.again.next({ quiet: true });
  }

  private holding(page: PageOfItems<T>): Held<T> {
    if (page.items.length === 0 && page.total > 0 && page.page > 1) {
      // The page asked for is beyond the last: go to the last one that holds rows.
      const lastPage = Math.ceil(page.total / page.pageSize);
      this.show({ page: lastPage } as Partial<Q>);
      return LOADING;
    }
    return {
      status: page.items.length > 0 ? 'content' : 'empty',
      page,
      failure: null,
    };
  }
}
