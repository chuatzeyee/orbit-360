import { FOLLOWED_EVENT } from '../demo-events';
import { demoBackend, lasting } from './demo-backend';
import { STATE_VERSION } from './state';
import { snapshotKey } from './storage';

describe('the backend of the page', () => {
  afterAll(() => localStorage.clear());

  it('says how long what it keeps will last', () => {
    demoBackend().store.reset();
    expect(lasting()).toBe('BROWSER');
  });

  it('reads the snapshot again when another tab changes it, and says so to the page', () => {
    const backend = demoBackend();
    backend.store.reset();
    const said: Event[] = [];
    const listener = (event: Event) => said.push(event);
    document.addEventListener(FOLLOWED_EVENT, listener);
    const key = snapshotKey(STATE_VERSION);
    const other = JSON.parse(localStorage.getItem(key) ?? '') as {
      state: { session: unknown; users: { id: string }[] };
    };
    other.state.session = {
      userId: other.state.users[0].id,
      signedInAt: '2026-12-10T02:00:00.000Z',
    };
    localStorage.setItem(key, JSON.stringify(other));

    window.dispatchEvent(new StorageEvent('storage', { key }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated' }));
    document.removeEventListener(FOLLOWED_EVENT, listener);

    expect(backend.store.read().session?.userId).toBe(other.state.users[0].id);
    expect(said).toHaveLength(1);
  });
});
