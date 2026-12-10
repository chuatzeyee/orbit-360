import { STATE_VERSION, type DemoState, type ReadState } from './state';
import type { DemoStorage } from './storage';

/** What is written to storage: the state, and the version of its shape. */
interface Snapshot {
  readonly version: number;
  readonly state: DemoState;
}

/** Builds the state the demonstration begins with, dated from the moment given. */
export type Seed = (now: Date) => DemoState;

/**
 * The demonstration's records, held in memory with a snapshot in storage.
 *
 * A read is given the state as it stands. A change is made on a copy: when
 * the function making it returns, the copy takes the place of the state and
 * is written to storage; when it throws, the copy is dropped and nothing has
 * changed. Rows are frozen once they are in place, so code that would change
 * one in place fails at once instead of corrupting a later read.
 */
export class DemoStore {
  private state: ReadState;
  private kept = true;

  /** Values too large for the snapshot, such as a picture's bytes. Lost on reload, emptied on reset. */
  readonly memory = new Map<string, unknown>();

  constructor(
    private readonly storage: DemoStorage,
    private readonly seed: Seed,
    private readonly clock: () => Date,
  ) {
    this.state = this.restored() ?? this.begin();
  }

  /** The state as it stands. Nothing of it may be changed. */
  read(): ReadState {
    return this.state;
  }

  /** Whether the last change reached storage. `false` means the demonstration is running in memory only. */
  get persisted(): boolean {
    return this.kept;
  }

  /**
   * Makes a change, whole or not at all. `change` is given a copy whose lists
   * it may replace; what it returns is handed back once the copy is in place.
   */
  apply<T>(change: (draft: DemoState) => T): T {
    const draft: DemoState = { ...this.state };
    const result = change(draft);
    this.put(draft);
    return result;
  }

  /** Puts every record back as the demonstration began, and signs out. */
  reset(): void {
    this.memory.clear();
    this.state = this.begin();
  }

  /** Reads the snapshot again: another tab of this browser has changed it. */
  reload(): void {
    this.state = this.restored() ?? this.state;
  }

  private begin(): ReadState {
    const state = deepFrozen(this.seed(this.clock()));
    this.keep(state);
    return state;
  }

  private put(next: DemoState): void {
    this.state = deepFrozen(next);
    this.keep(this.state);
  }

  private keep(state: ReadState): void {
    const snapshot: Snapshot = { version: STATE_VERSION, state };
    let text: string | null;
    try {
      text = JSON.stringify(snapshot);
    } catch {
      text = null;
    }
    this.kept = text !== null && this.storage.save(text);
  }

  /** The stored state, where there is one of this version that can be read. */
  private restored(): ReadState | null {
    const text = this.storage.load();
    if (text === null) {
      return null;
    }
    try {
      const snapshot = JSON.parse(text) as Partial<Snapshot> | null;
      const usable =
        snapshot !== null &&
        snapshot.version === STATE_VERSION &&
        typeof snapshot.state === 'object' &&
        snapshot.state !== null &&
        Array.isArray(snapshot.state.users);
      return usable ? deepFrozen(snapshot.state as DemoState) : null;
    } catch {
      return null;
    }
  }
}

/** The value with everything it holds frozen. What is already frozen is not walked again. */
function deepFrozen<T>(value: T): T {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) {
    return value;
  }
  Object.freeze(value);
  for (const held of Object.values(value)) {
    deepFrozen(held);
  }
  return value;
}

/** A list with the row in place of the one with its identifier, or added at the end where there is none. */
export function withRow<Row extends { readonly id: string }>(
  rows: readonly Row[],
  row: Row,
): readonly Row[] {
  return rows.some((each) => each.id === row.id)
    ? rows.map((each) => (each.id === row.id ? row : each))
    : [...rows, row];
}

/** A list without the row that has the identifier. */
export function withoutRow<Row extends { readonly id: string }>(
  rows: readonly Row[],
  id: string,
): readonly Row[] {
  return rows.filter((each) => each.id !== id);
}

/** The row with the identifier, or `undefined`. The identifier is plain text: it may come from an address. */
export function rowOf<Row extends { readonly id: string }>(
  rows: readonly Row[],
  id: string,
): Row | undefined {
  return rows.find((each) => each.id === id);
}
