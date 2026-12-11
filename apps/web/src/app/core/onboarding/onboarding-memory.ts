/**
 * What this device remembers of a person's first steps: that they have seen
 * the welcome, which walkthroughs they have been shown, which steps of the
 * set-up they passed over and whether they put its checklist away.
 *
 * It is a memory of what was shown, never of what is true: whether an
 * organisation has people, a survey or a cycle is read from the organisation
 * itself each time, so it is right on any device. Kept in the browser's own
 * storage under one key, per person; a browser that keeps nothing simply
 * shows a thing again.
 */
export const ONBOARDING_KEY = 'orbit360.onboarding.v1';

/** The walkthroughs, by the page each belongs to. */
export const TOUR_NAMES = ['survey-editor', 'cycle', 'report-builder'] as const;
export type TourName = (typeof TOUR_NAMES)[number];

/** What is kept for one person. */
export interface PersonMemory {
  /** The one-screen welcome has been shown. */
  readonly welcomed: boolean;
  /** The walkthroughs that have been shown, finished or not. */
  readonly tours: readonly string[];
  /** The steps of the set-up passed over. */
  readonly skipped: readonly string[];
  /** The step the set-up was left at. */
  readonly at: string | null;
  /** The checklist on Home was put away. */
  readonly checklistGone: boolean;
  /** Every step of the set-up was found done: nothing leads back to it any more. */
  readonly setupDone: boolean;
}

export const NOTHING_KEPT: PersonMemory = {
  welcomed: false,
  tours: [],
  skipped: [],
  at: null,
  checklistGone: false,
  setupDone: false,
};

interface Kept {
  /** Guides are switched off on this device: nothing is shown unasked. Set by the journeys. */
  readonly off?: boolean;
  readonly people?: Readonly<Record<string, Partial<PersonMemory>>>;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function store(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function read(storage: Store | null): Kept {
  try {
    const text = storage?.getItem(ONBOARDING_KEY);
    const kept: unknown = text ? JSON.parse(text) : null;
    return kept && typeof kept === 'object' ? (kept as Kept) : {};
  } catch {
    return {};
  }
}

const words = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((each) => typeof each === 'string') : [];

/** The key of one person in one organisation. */
export function personKey(slug: string | null, personId: string): string {
  return `${slug ?? ''}/${personId}`;
}

/** True where nothing is to be shown unasked on this device. */
export function guidesOff(storage: Store | null = store()): boolean {
  return read(storage).off === true;
}

/** What is kept for a person; nothing where nothing was kept or it cannot be read. */
export function remembered(
  key: string,
  storage: Store | null = store(),
): PersonMemory {
  const kept = read(storage).people?.[key];
  if (!kept || typeof kept !== 'object') {
    return NOTHING_KEPT;
  }
  return {
    welcomed: kept.welcomed === true,
    tours: words(kept.tours),
    skipped: words(kept.skipped),
    at: typeof kept.at === 'string' ? kept.at : null,
    checklistGone: kept.checklistGone === true,
    setupDone: kept.setupDone === true,
  };
}

/** Keeps a change for a person and answers what is now kept. A browser that refuses keeps nothing. */
export function remember(
  key: string,
  change: Partial<PersonMemory>,
  storage: Store | null = store(),
): PersonMemory {
  const next = { ...remembered(key, storage), ...change };
  try {
    const kept = read(storage);
    storage?.setItem(
      ONBOARDING_KEY,
      JSON.stringify({ ...kept, people: { ...kept.people, [key]: next } }),
    );
  } catch {
    // Nothing is kept: the thing is shown again next time.
  }
  return next;
}
