import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type ParamMap,
  type Params,
  Router,
  provideRouter,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { type Observable, Subject } from 'rxjs';
import { BY_PAGE, PagedList, type PageOfItems } from './paged-list';

interface Query {
  readonly page: number;
  readonly search: string;
}

const fromAddress = (params: ParamMap): Query => ({
  page: Number(params.get('page')) || 1,
  search: params.get('search') ?? '',
});
const toAddress = (query: Query): Params => ({
  page: query.page > 1 ? query.page : null,
  search: query.search || null,
});

let read: (query: Query) => Observable<PageOfItems<string>>;

/** A page that holds a list, as a screen does: the list reads the route the page is on. */
@Component({ template: '' })
class Host {
  readonly list = new PagedList<string, Query>({
    fromAddress,
    toAddress,
    read: (query) => read(query),
  });
}

const page = (
  items: readonly string[],
  total = items.length,
  at = 1,
): PageOfItems<string> => ({
  items,
  total,
  page: at,
  pageSize: 2,
});

async function setUp(url = '/list') {
  const asked: {
    readonly query: Query;
    readonly answer: Subject<PageOfItems<string>>;
  }[] = [];
  read = (query) => {
    const answer = new Subject<PageOfItems<string>>();
    asked.push({ query, answer });
    return answer;
  };
  TestBed.configureTestingModule({
    providers: [provideRouter([{ path: 'list', component: Host }])],
  });
  const router = TestBed.inject(Router);
  const harness = await RouterTestingHarness.create(url);
  const { list } = harness.routeDebugElement?.componentInstance as Host;
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();
  };
  await settle();
  return { list, asked, router, settle };
}

describe('PagedList', () => {
  it('reads the query from the address, so that the page in it survives a reload', async () => {
    const { list, asked } = await setUp('/list?page=3&search=tan');

    expect(list.query()).toEqual({ page: 3, search: 'tan' });
    expect(asked.map(({ query }) => query)).toEqual([
      { page: 3, search: 'tan' },
    ]);
    expect(list.status()).toBe('loading');
  });

  it('shows exactly one of loading, content, empty and failed', async () => {
    const { list, asked, settle } = await setUp();
    expect(list.status()).toBe('loading');

    asked[0].answer.next(page(['a', 'b'], 5));
    await settle();
    expect(list.status()).toBe('content');
    expect([list.items(), list.total(), list.pageSize()]).toEqual([
      ['a', 'b'],
      5,
      2,
    ]);

    list.tryAgain();
    await settle();
    expect(list.status()).toBe('loading');
    asked[1].answer.next(page([]));
    await settle();
    expect(list.status()).toBe('empty');
  });

  it('a failed read is failed, never empty, and holds what failed', async () => {
    const { list, asked, settle } = await setUp();
    const failure = new Error('no answer');

    asked[0].answer.error(failure);
    await settle();

    expect(list.status()).toBe('failed');
    expect(list.failure()).toBe(failure);
    expect(list.items()).toEqual([]);
  });

  it('drops the answer to an older query when a newer one has been asked', async () => {
    const { list, asked, settle } = await setUp();

    list.show({ search: 'new' });
    await settle();
    asked[0].answer.next(page(['old']));
    asked[1].answer.next(page(['new']));
    await settle();

    expect(list.items()).toEqual(['new']);
  });

  it('keeps the query in the address, and returns to the first page when a filter changes', async () => {
    const { list, router, settle } = await setUp('/list?page=4');

    list.show({ search: 'tan' });
    await settle();
    expect(router.url).toBe('/list?search=tan');

    list.show({ page: 2 });
    await settle();
    expect(router.url).toBe('/list?page=2&search=tan');
    expect(list.query()).toEqual({ page: 2, search: 'tan' });
  });

  it('refreshes without hiding the rows it has, so that focus can stay among them', async () => {
    const { list, asked, settle } = await setUp();
    asked[0].answer.next(page(['a', 'b']));
    await settle();

    list.refresh();
    await settle();
    expect(list.status()).toBe('content');
    expect(list.items()).toEqual(['a', 'b']);

    asked[1].answer.next(page(['a']));
    await settle();
    expect(list.items()).toEqual(['a']);
  });

  it('goes back to the last page that holds rows when the page asked for is beyond it', async () => {
    const { asked, router, settle } = await setUp('/list?page=3');

    asked[0].answer.next(page([], 4, 3));
    await settle();

    expect(router.url).toBe('/list?page=2');
  });

  it('BY_PAGE holds a list whose whole query is its page', () => {
    const params = (value: string | null) =>
      ({ get: () => value }) as unknown as ParamMap;

    expect(BY_PAGE.fromAddress(params('3'))).toEqual({ page: 3 });
    expect(BY_PAGE.fromAddress(params('x'))).toEqual({ page: 1 });
    expect(BY_PAGE.fromAddress(params('-2'))).toEqual({ page: 1 });
    expect(BY_PAGE.toAddress({ page: 1 })).toEqual({ page: null });
    expect(BY_PAGE.toAddress({ page: 2 })).toEqual({ page: 2 });
  });
});
