import { TestBed } from '@angular/core/testing';
import { DEVICE_IS_DARK, standInForMatchMedia } from './match-media.stand-in';
import { ThemeChoiceComponent } from './theme-choice.component';
import { THEME_KEY } from './theme.service';

function render() {
  standInForMatchMedia({ [DEVICE_IS_DARK]: true });
  const fixture = TestBed.createComponent(ThemeChoiceComponent);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const radios = () =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
  const checked = () =>
    radios()
      .filter((radio) => radio.getAttribute('aria-checked') === 'true')
      .map((radio) => radio.textContent?.trim());
  return { fixture, root, radios, checked };
}

const key = (target: HTMLElement, name: string) =>
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: name,
      bubbles: true,
      cancelable: true,
    }),
  );

describe('ThemeChoiceComponent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('is a radio group named Theme with Light, Dark and Device, Light chosen by default', () => {
    const { root, radios, checked } = render();

    expect(
      root.querySelector('[role="radiogroup"]')?.getAttribute('aria-label'),
    ).toBe('Theme');
    expect(radios().map((radio) => radio.textContent?.trim())).toEqual([
      'Light',
      'Dark',
      'Device',
    ]);
    expect(checked()).toEqual(['Light']);
  });

  it('puts only the chosen option in the tab order, and hides its icons', () => {
    const { radios, root } = render();

    expect(radios().map((radio) => radio.tabIndex)).toEqual([0, -1, -1]);
    for (const icon of Array.from(root.querySelectorAll('svg'))) {
      expect(icon.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('applies and remembers a choice when it is pressed', () => {
    const { fixture, radios, checked } = render();

    radios()[1].click();
    fixture.detectChanges();

    expect(checked()).toEqual(['Dark']);
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('follows the device on Device', () => {
    const { fixture, radios } = render();

    radios()[2].click();
    fixture.detectChanges();

    expect(localStorage.getItem(THEME_KEY)).toBe('device');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('moves and chooses with the arrow keys, wrapping round, and with Home and End', () => {
    const { fixture, radios, checked } = render();

    key(radios()[0], 'ArrowLeft');
    fixture.detectChanges();
    expect(checked()).toEqual(['Device']);
    expect(document.activeElement).toBe(radios()[2]);

    key(radios()[2], 'ArrowRight');
    fixture.detectChanges();
    expect(checked()).toEqual(['Light']);

    key(radios()[0], 'End');
    fixture.detectChanges();
    expect(checked()).toEqual(['Device']);

    key(radios()[2], 'Home');
    fixture.detectChanges();
    expect(checked()).toEqual(['Light']);
  });
});
