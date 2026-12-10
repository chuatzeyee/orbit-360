/**
 * Where the snapshot is kept between visits. Reading and writing never throw:
 * a browser that refuses storage, or whose storage is full, leaves the
 * demonstration working in memory for as long as the page is open.
 */
export interface DemoStorage {
  /** The stored text, or `null` where there is none or it cannot be read. */
  load(): string | null;
  /** Keeps the text. `false` where it could not be kept; the caller carries on in memory. */
  save(text: string): boolean;
  /** Removes what is kept. */
  clear(): void;
}

import type { Lasting } from '../demo-events';

/** Every key the demonstration writes begins with this. */
export const STORAGE_PREFIX = 'orbit360.demo.';

/** The key of the snapshot for one version of its shape. */
export const snapshotKey = (version: number): string =>
  `${STORAGE_PREFIX}v${version}.state`;

/**
 * The browser's own storage under one key. A snapshot of another version is
 * removed when this one is first read, so an old shape never lingers.
 */
export function browserStorage(
  storage: Storage | undefined,
  key: string,
): DemoStorage {
  const attempt = <T>(action: (storage: Storage) => T, otherwise: T): T => {
    try {
      return storage ? action(storage) : otherwise;
    } catch {
      return otherwise;
    }
  };
  let swept = false;
  const sweep = (held: Storage): void => {
    if (swept) {
      return;
    }
    swept = true;
    const stale = Array.from({ length: held.length }, (_, at) => held.key(at))
      .filter((name): name is string => name !== null)
      .filter((name) => name.startsWith(STORAGE_PREFIX) && name !== key);
    stale.forEach((name) => held.removeItem(name));
  };
  return {
    load: () =>
      attempt((held) => {
        sweep(held);
        return held.getItem(key);
      }, null),
    save: (text) =>
      attempt((held) => {
        held.setItem(key, text);
        return true;
      }, false),
    clear: () => attempt((held) => held.removeItem(key), undefined),
  };
}

/** Storage that lasts as long as the object does: for tests, and for a browser with none. */
export function memoryStorage(initial: string | null = null): DemoStorage & {
  readonly text: () => string | null;
} {
  let kept = initial;
  return {
    load: () => kept,
    save: (text) => {
      kept = text;
      return true;
    },
    clear: () => {
      kept = null;
    },
    text: () => kept,
  };
}

/**
 * The name of the window as a place to keep the snapshot. It outlives a load
 * of the page in the same tab and needs no permission, so it serves where the
 * browser refuses its storage altogether. The text is marked with the key: a
 * name some other page gave the window is neither read nor removed.
 */
export function windowNameStorage(
  holder: { name: string } | undefined,
  key: string,
): DemoStorage {
  const mark = `${key}:`;
  const attempt = <T>(
    action: (holder: { name: string }) => T,
    otherwise: T,
  ): T => {
    try {
      return holder ? action(holder) : otherwise;
    } catch {
      return otherwise;
    }
  };
  const own = (held: { name: string }): boolean => held.name.startsWith(mark);
  return {
    load: () =>
      attempt(
        (held) => (own(held) ? held.name.slice(mark.length) : null),
        null,
      ),
    save: (text) =>
      attempt((held) => {
        held.name = mark + text;
        return held.name === mark + text;
      }, false),
    clear: () =>
      attempt((held) => {
        if (own(held)) {
          held.name = '';
        }
      }, undefined),
  };
}

/** One place the snapshot may be kept, and how long it lasts there. */
export interface StorageTier {
  readonly storage: DemoStorage;
  readonly lasting: Exclude<Lasting, 'NONE'>;
}

/**
 * Several places in order of preference. The snapshot is kept in the first
 * that accepts it and removed from every other, so there is one copy and a
 * page loaded afresh reads the state last saved: never an older one that a
 * place which has since filled up still held.
 */
export function tieredStorage(
  tiers: readonly StorageTier[],
): DemoStorage & { readonly lasting: () => Lasting } {
  let lasting: Lasting = 'NONE';
  return {
    load: () => {
      for (const tier of tiers) {
        const text = tier.storage.load();
        if (text !== null) {
          lasting = tier.lasting;
          return text;
        }
      }
      return null;
    },
    save: (text) => {
      const kept = tiers.find((tier) => tier.storage.save(text));
      tiers
        .filter((tier) => tier !== kept)
        .forEach((tier) => tier.storage.clear());
      lasting = kept?.lasting ?? 'NONE';
      return kept !== undefined;
    },
    clear: () => tiers.forEach((tier) => tier.storage.clear()),
    lasting: () => lasting,
  };
}
