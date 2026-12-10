/**
 * What the demonstration's backend and the page say to each other outside a
 * request. Kept apart from the backend itself, which is loaded only when the
 * first request is made.
 */

/**
 * The name of the event the backend sends on the document after it has read
 * the snapshot again because another tab of this browser changed it. Who is
 * signed in is part of the snapshot, so the page may no longer be drawn for
 * the person its requests are answered as.
 */
export const FOLLOWED_EVENT = 'orbit360:followed';

/**
 * How long what a visitor changes will last: `BROWSER` between visits,
 * `TAB` until this tab is closed, `NONE` only until the page is loaded again.
 */
export type Lasting = 'BROWSER' | 'TAB' | 'NONE';
