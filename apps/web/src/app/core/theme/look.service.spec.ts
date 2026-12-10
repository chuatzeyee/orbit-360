import { TestBed } from '@angular/core/testing';
import { LOOK_KEY, LookService } from './look.service';

const shownLook = () => document.documentElement.getAttribute('data-look');
const start = () => TestBed.inject(LookService);

function refuseStorage(): void {
  const refuse = () => {
    throw new Error('storage is refused');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
}

describe('LookService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-look');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts with Luminous when nothing is stored, and marks nothing on the page', () => {
    expect(start().look()).toBe('luminous');
    expect(shownLook()).toBeNull();
  });

  it('starts with Instrument when that is stored, and marks the page', () => {
    localStorage.setItem(LOOK_KEY, 'instrument');
    expect(start().look()).toBe('instrument');
    expect(shownLook()).toBe('instrument');
  });

  it('starts with Instrument x Luminous when that is stored, and marks the page with its name', () => {
    localStorage.setItem(LOOK_KEY, 'instrument-luminous');
    expect(start().look()).toBe('instrument-luminous');
    expect(shownLook()).toBe('instrument-luminous');
  });

  it('goes round the three looks, Luminous to Instrument to the hybrid and back', () => {
    const service = start();
    expect(service.next()).toBe('instrument');
    service.toggle();
    expect(service.look()).toBe('instrument');
    expect(service.next()).toBe('instrument-luminous');
    service.toggle();
    expect(service.look()).toBe('instrument-luminous');
    expect(shownLook()).toBe('instrument-luminous');
    service.toggle();
    expect(service.look()).toBe('luminous');
    expect(shownLook()).toBeNull();
  });

  it('ignores a stored value that is not a look', () => {
    localStorage.setItem(LOOK_KEY, 'sepia');
    expect(start().look()).toBe('luminous');
  });

  it('switches at once and remembers the choice', () => {
    const service = start();
    service.choose('instrument');
    expect(shownLook()).toBe('instrument');
    expect(localStorage.getItem(LOOK_KEY)).toBe('instrument');

    service.choose('luminous');
    expect(shownLook()).toBeNull();
    expect(localStorage.getItem(LOOK_KEY)).toBe('luminous');
  });

  it('holds the choice for the visit when storage is refused', () => {
    refuseStorage();
    const service = start();
    service.toggle();
    expect(service.look()).toBe('instrument');
    expect(shownLook()).toBe('instrument');
  });
});
