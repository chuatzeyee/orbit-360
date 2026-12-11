import type { TenantForm } from './tenant-address';

/**
 * In the subdomain form every organisation, and the root place, is a site of
 * its own to the browser, and a tab's sign-in is kept per site. Somebody who
 * signed in at one place and is taken on to another therefore meets the
 * front door again there. So that it does not look like the same page having
 * forgotten them, the address they are taken on to carries a mark, and the
 * front door that finds it says in one line that this is a second step.
 *
 * The mark says nothing but "you were sent here by Orbit": it names nobody,
 * opens nothing, and a person who writes it themselves only changes a line
 * of text on a page they could read anyway.
 */
export const ONWARD_PARAM = 'onward';
const ONWARD_KEY = 'orbit.onward';

/** Whether leaving this place for another is leaving this site: only in the subdomain form. */
export function crossesSites(
  form: TenantForm,
  from: string | null,
  to: string | null,
): boolean {
  return form.kind === 'subdomain' && from !== to;
}

/** An address with the mark added to its query. */
export function markOnward(address: string): string {
  const hash = address.indexOf('#');
  const head = hash < 0 ? address : address.slice(0, hash);
  const tail = hash < 0 ? '' : address.slice(hash);
  return `${head}${head.includes('?') ? '&' : '?'}${ONWARD_PARAM}=1${tail}`;
}

/** An address's query and fragment without the mark. */
export function withoutMark(search: string): string {
  const query = new URLSearchParams(search);
  query.delete(ONWARD_PARAM);
  const text = query.toString();
  return text ? `?${text}` : '';
}

interface Surroundings {
  readonly location: Pick<Location, 'pathname' | 'search' | 'hash'>;
  readonly history: Pick<History, 'replaceState' | 'state'>;
  readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

function surroundings(): Surroundings | null {
  try {
    const { location, history, sessionStorage } = globalThis;
    return location && history && sessionStorage
      ? { location, history, storage: sessionStorage }
      : null;
  } catch {
    return null;
  }
}

/**
 * Reads the mark from the address the page was opened at, keeps it for the
 * tab and takes it out of the address, so that it is never bookmarked,
 * shared or carried into where a sign-in returns to.
 */
export function noteArrival(around: Surroundings | null = surroundings()): void {
  if (!around) {
    return;
  }
  try {
    const { location, history, storage } = around;
    if (!new URLSearchParams(location.search).has(ONWARD_PARAM)) {
      return;
    }
    storage.setItem(ONWARD_KEY, '1');
    history.replaceState(
      history.state,
      '',
      `${location.pathname}${withoutMark(location.search)}${location.hash}`,
    );
  } catch {
    // A browser that forbids either keeps nothing: the front door then says what it always says.
  }
}

/** Whether the tab was sent on to this site by Orbit, read once and then forgotten. */
export function takeArrival(around: Surroundings | null = surroundings()): boolean {
  if (!around) {
    return false;
  }
  noteArrival(around);
  try {
    const marked = around.storage.getItem(ONWARD_KEY) === '1';
    around.storage.removeItem(ONWARD_KEY);
    return marked;
  } catch {
    return false;
  }
}

/** Forgets the mark: for the moment a sign-in is finished. */
export function forgetArrival(around: Surroundings | null = surroundings()): void {
  try {
    around?.storage.removeItem(ONWARD_KEY);
  } catch {
    // Nothing was kept.
  }
}
