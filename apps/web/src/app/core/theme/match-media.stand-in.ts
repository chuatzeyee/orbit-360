// Test support. The unit runner's document has no matchMedia, so tests of the theme and
// of the bar install this stand-in for the device. Nothing in the application imports it.

export const DEVICE_IS_DARK = '(prefers-color-scheme: dark)';

type Listener = (event: { matches: boolean }) => void;

export interface MatchMediaStandIn {
  /** Makes a query match or not, and tells whoever listens to it. */
  set(query: string, matches: boolean): void;
}

/** Installs window.matchMedia; a query not named in `matching` does not match. */
export function standInForMatchMedia(
  matching: Readonly<Record<string, boolean>> = {},
): MatchMediaStandIn {
  const queries = new Map<
    string,
    { matches: boolean; listeners: Listener[] }
  >();
  const queryFor = (query: string) => {
    const known = queries.get(query);
    if (known) {
      return known;
    }
    const added = {
      matches: matching[query] ?? false,
      listeners: [] as Listener[],
    };
    queries.set(query, added);
    return added;
  };

  window.matchMedia = ((query: string) => {
    const state = queryFor(query);
    return {
      get matches() {
        return state.matches;
      },
      addEventListener: (_type: string, listener: Listener) =>
        state.listeners.push(listener),
      removeEventListener: (_type: string, listener: Listener) => {
        state.listeners = state.listeners.filter((kept) => kept !== listener);
      },
    };
  }) as unknown as typeof window.matchMedia;

  return {
    set(query: string, matches: boolean): void {
      const state = queryFor(query);
      state.matches = matches;
      state.listeners.forEach((listener) => listener({ matches }));
    },
  };
}
