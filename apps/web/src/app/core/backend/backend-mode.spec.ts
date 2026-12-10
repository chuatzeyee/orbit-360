import {
  MODE_KEY,
  backendMode,
  clearBackendMode,
  readBackendMode,
  setBackendMode,
} from './backend-mode';

describe('the backend mode of a tab', () => {
  afterEach(() => clearBackendMode());

  it('is the demonstration where nothing was chosen, or anything but the platform is stored', () => {
    sessionStorage.removeItem(MODE_KEY);
    expect(readBackendMode()).toBe('demo');
    sessionStorage.setItem(MODE_KEY, 'something else');
    expect(readBackendMode()).toBe('demo');
  });

  it('keeps the platform for the tab once chosen, and forgets it when cleared', () => {
    setBackendMode('platform');
    expect(sessionStorage.getItem(MODE_KEY)).toBe('platform');
    expect(readBackendMode()).toBe('platform');
    expect(backendMode()).toBe('platform');
    clearBackendMode();
    expect(sessionStorage.getItem(MODE_KEY)).toBeNull();
    expect(backendMode()).toBe('demo');
  });

  it('never keeps the choice beyond the tab', () => {
    setBackendMode('platform');
    expect(localStorage.getItem(MODE_KEY)).toBeNull();
  });
});
