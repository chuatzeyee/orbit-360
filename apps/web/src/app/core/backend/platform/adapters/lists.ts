import type { Page } from '@orbit360/contract';
import type { DemoRequest } from '../../demo/answers';
import { PAGING, pageWindow, readQuery, type PageWindow } from '../../demo/query';
import type { Asked } from '../context';

/** The page a request asks for, whatever else its query holds. */
export function windowOf(query: DemoRequest['query']): PageWindow {
  const paging = new Map(
    [...query].filter(([name]) => name === 'page' || name === 'pageSize'),
  );
  return pageWindow(readQuery(paging, PAGING));
}

/** A list the database paged, with the page it was asked for: the database answers the items and the total only. */
export function pageFrom<T>(
  listed: { readonly items: readonly T[]; readonly total: number },
  window: PageWindow,
): Page<T> {
  return { items: listed.items, total: listed.total, ...window };
}

/** The largest page the database gives. */
const WHOLE_PAGE = 100;

/**
 * Every row of a list the database pages, read a page at a time. For lists a
 * plan bounds to a few hundred rows, where the browser must see them all to
 * fold or to search them.
 */
export async function everyRow<T>(
  asked: Asked,
  name: string,
  args: Readonly<Record<string, unknown>>,
  filter: Readonly<Record<string, unknown>> = {},
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; ; page += 1) {
    const read = await asked.call<{
      readonly items: readonly T[];
      readonly total: number;
    }>(name, {
      ...args,
      filter: JSON.stringify({ ...filter, page, pageSize: WHOLE_PAGE }),
    });
    rows.push(...read.items);
    if (read.items.length === 0 || rows.length >= read.total) {
      return rows;
    }
  }
}
