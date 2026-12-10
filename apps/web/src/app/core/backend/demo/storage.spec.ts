import {
  memoryStorage,
  tieredStorage,
  windowNameStorage,
  type DemoStorage,
} from './storage';

const refusing = (held: string | null = null): DemoStorage => {
  let kept = held;
  return {
    load: () => kept,
    save: () => false,
    clear: () => {
      kept = null;
    },
  };
};

describe('windowNameStorage', () => {
  it('keeps the snapshot in the name of the window, under its key', () => {
    const holder = { name: '' };
    const storage = windowNameStorage(holder, 'k');
    expect(storage.load()).toBeNull();
    expect(storage.save('text')).toBe(true);
    expect(holder.name).toBe('k:text');
    expect(windowNameStorage(holder, 'k').load()).toBe('text');
  });

  it('reads nothing from, and never clears, a name that is not its own', () => {
    const holder = { name: 'someone-else' };
    const storage = windowNameStorage(holder, 'k');
    expect(storage.load()).toBeNull();
    storage.clear();
    expect(holder.name).toBe('someone-else');
    storage.save('text');
    storage.clear();
    expect(holder.name).toBe('');
  });

  it('works with no window, and with one that refuses', () => {
    const none = windowNameStorage(undefined, 'k');
    expect(none.load()).toBeNull();
    expect(none.save('text')).toBe(false);
    expect(() => none.clear()).not.toThrow();
    const refused = Object.defineProperty({}, 'name', {
      get: () => {
        throw new Error('refused');
      },
      set: () => {
        throw new Error('refused');
      },
    }) as { name: string };
    expect(windowNameStorage(refused, 'k').load()).toBeNull();
    expect(windowNameStorage(refused, 'k').save('text')).toBe(false);
  });
});

describe('tieredStorage', () => {
  it('keeps in the first place that accepts, and says how long that lasts', () => {
    const browser = memoryStorage();
    const tab = memoryStorage();
    const storage = tieredStorage([
      { storage: browser, lasting: 'BROWSER' },
      { storage: tab, lasting: 'TAB' },
    ]);
    expect(storage.save('one')).toBe(true);
    expect(storage.lasting()).toBe('BROWSER');
    expect(browser.text()).toBe('one');
    expect(tab.text()).toBeNull();
  });

  it('falls to the next place when the first refuses, and removes the older snapshot the first still held', () => {
    const browser = refusing('older');
    const tab = memoryStorage();
    const storage = tieredStorage([
      { storage: browser, lasting: 'BROWSER' },
      { storage: tab, lasting: 'TAB' },
    ]);
    expect(storage.save('newer')).toBe(true);
    expect(storage.lasting()).toBe('TAB');
    // A page loaded afresh reads what was last saved, never the older state.
    expect(browser.load()).toBeNull();
    expect(storage.load()).toBe('newer');
  });

  it('goes back to the first place once it accepts again, leaving no copy behind', () => {
    const tab = memoryStorage('from the tab');
    const browser = memoryStorage();
    const storage = tieredStorage([
      { storage: browser, lasting: 'BROWSER' },
      { storage: tab, lasting: 'TAB' },
    ]);
    expect(storage.load()).toBe('from the tab');
    expect(storage.lasting()).toBe('TAB');
    storage.save('next');
    expect(storage.lasting()).toBe('BROWSER');
    expect(tab.text()).toBeNull();
  });

  it('keeps nothing, and leaves nothing older to be read, when every place refuses', () => {
    const browser = refusing('older');
    const storage = tieredStorage([
      { storage: browser, lasting: 'BROWSER' },
      { storage: refusing(), lasting: 'TAB' },
    ]);
    expect(storage.save('newer')).toBe(false);
    expect(storage.lasting()).toBe('NONE');
    expect(storage.load()).toBeNull();
  });

  it('clears every place', () => {
    const browser = memoryStorage('a');
    const tab = memoryStorage('b');
    tieredStorage([
      { storage: browser, lasting: 'BROWSER' },
      { storage: tab, lasting: 'TAB' },
    ]).clear();
    expect([browser.text(), tab.text()]).toEqual([null, null]);
  });
});
