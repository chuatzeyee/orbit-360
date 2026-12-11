import { FIXTURE } from '../fixture/fixture-door';
import {
  MODE_KEY,
  backendMode,
  clearBackendMode,
  readBackendMode,
  setBackendMode,
  unchosenMode,
} from './backend-mode';

// The unit tests are built with the test-only backend behind the door.
const UNCHOSEN = unchosenMode(FIXTURE);

describe('the backend mode of a tab', () => {
  afterEach(() => clearBackendMode());

  it('in the build that ships, where the door is shut, a tab that never chose is answered by no backend', () => {
    expect(unchosenMode(null)).toBe('none');
    expect(unchosenMode({})).toBe('fixture');
    expect(UNCHOSEN).toBe('fixture');
  });

  it('is unchosen where nothing was chosen, or anything but the platform is stored', () => {
    sessionStorage.removeItem(MODE_KEY);
    expect(readBackendMode()).toBe(UNCHOSEN);
    sessionStorage.setItem(MODE_KEY, 'something else');
    expect(readBackendMode()).toBe(UNCHOSEN);
    sessionStorage.setItem(MODE_KEY, 'fixture');
    expect(readBackendMode()).toBe(UNCHOSEN);
    sessionStorage.setItem(MODE_KEY, 'none');
    expect(readBackendMode()).toBe(UNCHOSEN);
  });

  it('keeps the platform for the tab once chosen, and forgets it when cleared', () => {
    setBackendMode('platform');
    expect(sessionStorage.getItem(MODE_KEY)).toBe('platform');
    expect(readBackendMode()).toBe('platform');
    expect(backendMode()).toBe('platform');
    clearBackendMode();
    expect(sessionStorage.getItem(MODE_KEY)).toBeNull();
    expect(backendMode()).toBe(UNCHOSEN);
  });

  it('never keeps the choice beyond the tab', () => {
    setBackendMode('platform');
    expect(localStorage.getItem(MODE_KEY)).toBeNull();
  });
});
