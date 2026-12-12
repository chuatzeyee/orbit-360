import { NO_STRUCTURE } from '@orbit360/contract';
import { STATE_VERSION, type DemoState, type UserRow } from './state';
import {
  memoryStorage,
  snapshotKey,
  browserStorage,
  STORAGE_PREFIX,
} from './storage';
import { DemoStore, rowOf, withRow, withoutRow } from './store';

const NOW = new Date('2026-12-10T02:00:00.000Z');

const user = (n: number, displayName = `Person ${n}`): UserRow =>
  ({ id: `user-${n}`, displayName }) as unknown as UserRow;

const emptyState = (): DemoState => ({
  session: null,
  settings: { supportContact: null },
  users: [user(1)],
  structure: NO_STRUCTURE,
  orgUnits: [],
  surveys: [],
  surveyVersions: [],
  surveyImages: [],
  reportTemplates: [],
  reportTemplateVersions: [],
  cycles: [],
  cycleRatees: [],
  assignments: [],
  reviewSessions: [],
  responses: [],
  resultGroups: [],
  resultCells: [],
  exportJobs: [],
  auditEntries: [],
});

const storeOn = (storage = memoryStorage()) =>
  new DemoStore(storage, emptyState, () => NOW);

describe('DemoStore', () => {
  it('begins from the seed and writes a snapshot of this version', () => {
    const storage = memoryStorage();
    const store = storeOn(storage);
    expect(store.read().users).toEqual([user(1)]);
    expect(JSON.parse(storage.text() ?? '').version).toBe(STATE_VERSION);
    expect(store.persisted).toBe(true);
  });

  it('puts a change in place and keeps it across a reload of the page', () => {
    const storage = memoryStorage();
    storeOn(storage).apply((draft) => {
      draft.users = [...draft.users, user(2)];
    });
    expect(storeOn(storage).read().users).toHaveLength(2);
  });

  it('hands back what the change returns', () => {
    expect(storeOn().apply(() => 'done')).toBe('done');
  });

  it('changes nothing when the change throws part of the way through', () => {
    const storage = memoryStorage();
    const store = storeOn(storage);
    const before = storage.text();
    expect(() =>
      store.apply((draft) => {
        draft.users = [];
        draft.cycles = [{ id: 'c' } as never];
        throw new Error('refused');
      }),
    ).toThrow('refused');
    expect(store.read().users).toHaveLength(1);
    expect(store.read().cycles).toHaveLength(0);
    expect(storage.text()).toBe(before);
  });

  it('freezes what it holds, so a row cannot be changed in place', () => {
    const store = storeOn();
    expect(() => {
      (store.read().users[0] as { displayName: string }).displayName = 'x';
    }).toThrow(TypeError);
    expect(() => {
      (store.read() as DemoState).users = [];
    }).toThrow(TypeError);
  });

  it('starts again from the seed when the snapshot is of another version', () => {
    const storage = memoryStorage(
      JSON.stringify({ version: STATE_VERSION + 1, state: { users: [] } }),
    );
    expect(storeOn(storage).read().users).toHaveLength(1);
  });

  it('starts again from the seed when the snapshot cannot be read', () => {
    expect(storeOn(memoryStorage('{not json')).read().users).toHaveLength(1);
    expect(storeOn(memoryStorage('null')).read().users).toHaveLength(1);
  });

  it('carries on in memory when storage refuses the snapshot', () => {
    const full = {
      load: () => null,
      save: () => false,
      clear: () => undefined,
    };
    const store = new DemoStore(full, emptyState, () => NOW);
    store.apply((draft) => {
      draft.users = [...draft.users, user(2)];
    });
    expect(store.read().users).toHaveLength(2);
    expect(store.persisted).toBe(false);
  });

  it('puts everything back on reset, and empties its memory', () => {
    const store = storeOn();
    store.memory.set('picture', 'bytes');
    store.apply((draft) => {
      draft.users = [];
      draft.session = { userId: 'user-1', signedInAt: 'x' } as never;
    });
    store.reset();
    expect(store.read().users).toHaveLength(1);
    expect(store.read().session).toBeNull();
    expect(store.memory.size).toBe(0);
  });

  it('reads the snapshot again when another tab has changed it', () => {
    const storage = memoryStorage();
    const first = storeOn(storage);
    storeOn(storage).apply((draft) => {
      draft.users = [];
    });
    first.reload();
    expect(first.read().users).toHaveLength(0);
  });
});

describe('browserStorage', () => {
  const fake = (): Storage => {
    const held = new Map<string, string>();
    return {
      get length() {
        return held.size;
      },
      key: (at: number) => [...held.keys()][at] ?? null,
      getItem: (name: string) => held.get(name) ?? null,
      setItem: (name: string, text: string) => void held.set(name, text),
      removeItem: (name: string) => void held.delete(name),
      clear: () => held.clear(),
    };
  };

  it('keeps the snapshot under a key that begins with the demonstration’s prefix and names the version', () => {
    expect(snapshotKey(3)).toBe(`${STORAGE_PREFIX}v3.state`);
    expect(STORAGE_PREFIX).toBe('orbit360.demo.');
  });

  it('removes a snapshot of another version, and nothing that is not the demonstration’s', () => {
    const storage = fake();
    storage.setItem(snapshotKey(0), 'old');
    storage.setItem('orbit360.theme', 'dark');
    const kept = browserStorage(storage, snapshotKey(1));
    expect(kept.load()).toBeNull();
    expect(storage.getItem(snapshotKey(0))).toBeNull();
    expect(storage.getItem('orbit360.theme')).toBe('dark');
  });

  it('reports a write that the browser refuses, without throwing', () => {
    const storage = fake();
    storage.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    expect(browserStorage(storage, 'k').save('text')).toBe(false);
  });

  it('works with no storage at all', () => {
    const none = browserStorage(undefined, 'k');
    expect(none.load()).toBeNull();
    expect(none.save('text')).toBe(false);
    expect(() => none.clear()).not.toThrow();
  });
});

describe('rows', () => {
  const rows = [user(1), user(2)];

  it('replaces a row by its identifier, or adds it', () => {
    expect(withRow(rows, user(2, 'Renamed'))[1].displayName).toBe('Renamed');
    expect(withRow(rows, user(3))).toHaveLength(3);
    expect(rows).toHaveLength(2);
  });

  it('removes and finds a row by its identifier', () => {
    expect(withoutRow(rows, 'user-1')).toEqual([user(2)]);
    expect(rowOf(rows, 'user-2')).toEqual(user(2));
    expect(rowOf(rows, 'nobody')).toBeUndefined();
  });
});
