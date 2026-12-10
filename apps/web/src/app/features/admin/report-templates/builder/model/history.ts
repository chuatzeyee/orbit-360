/**
 * Undo and redo. A design is a value that never changes, so history is a list
 * of designs: what came before, what stands now, what was undone. Edits that
 * carry the same key and follow one another without a rest (typing in one
 * field) are gathered into one step.
 */
export const HISTORY_DEPTH = 100;
/** Edits of one key closer together than this are one step. */
export const GATHER_MS = 600;

export interface History<T> {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
  /** The key and the time of the last edit, where it may still be added to. */
  readonly gather: { readonly key: string; readonly at: number } | null;
}

export interface CommitOptions {
  /** Edits with one key are gathered: `pages.0.name`, `theme.palette.custom.light.paper`. */
  readonly key?: string;
  /** The time of the edit in milliseconds. */
  readonly at?: number;
}

export const startHistory = <T>(present: T): History<T> => ({
  past: [],
  present,
  future: [],
  gather: null,
});

/** A new present. The same value changes nothing; anything undone is forgotten. */
export function commit<T>(
  history: History<T>,
  next: T,
  { key, at = 0 }: CommitOptions = {},
): History<T> {
  if (next === history.present) return history;
  const gather = key === undefined ? null : { key, at };
  const last = history.gather;
  const joins =
    key !== undefined &&
    last !== null &&
    last.key === key &&
    at - last.at < GATHER_MS;
  if (joins) {
    return { ...history, present: next, future: [], gather };
  }
  return {
    past: [...history.past, history.present].slice(-HISTORY_DEPTH),
    present: next,
    future: [],
    gather,
  };
}

export const canUndo = <T>(history: History<T>): boolean =>
  history.past.length > 0;
export const canRedo = <T>(history: History<T>): boolean =>
  history.future.length > 0;

export function undo<T>(history: History<T>): History<T> {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    gather: null,
  };
}

export function redo<T>(history: History<T>): History<T> {
  const [next, ...rest] = history.future;
  if (next === undefined) return history;
  return {
    past: [...history.past, history.present].slice(-HISTORY_DEPTH),
    present: next,
    future: rest,
    gather: null,
  };
}
