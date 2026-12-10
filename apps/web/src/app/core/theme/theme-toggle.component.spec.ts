import { TestBed } from '@angular/core/testing';
import { DEVICE_IS_DARK, standInForMatchMedia } from './match-media.stand-in';
import { ThemeToggleComponent } from './theme-toggle.component';

function render(deviceIsDark: boolean) {
  standInForMatchMedia({ [DEVICE_IS_DARK]: deviceIsDark });
  const fixture = TestBed.createComponent(ThemeToggleComponent);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const button = host.querySelector('button') as HTMLButtonElement;
  return { fixture, host, button };
}

const iconOf = (button: HTMLElement) =>
  button.querySelector('svg use')?.getAttribute('href');

describe('ThemeToggleComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });
  afterEach(() => localStorage.clear());

  it('is one button named for the theme it would switch to: dark, from a light page', () => {
    const { host, button } = render(false);

    expect(host.querySelectorAll('button')).toHaveLength(1);
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('Switch to dark theme');
    expect(iconOf(button)).toBe('#i-theme-dark');
  });

  it('is light, and offers dark, on a device set to dark with nothing stored', () => {
    const { button } = render(true);

    expect(button.getAttribute('aria-label')).toBe('Switch to dark theme');
  });

  it('is named for the light theme, with a sun, on a dark page', () => {
    localStorage.setItem('orbit360.theme', 'dark');
    const { button } = render(false);

    expect(button.getAttribute('aria-label')).toBe('Switch to light theme');
    expect(iconOf(button)).toBe('#i-theme-light');
  });

  it('switches the theme at once when activated, and is renamed', () => {
    const { fixture, button } = render(false);

    button.click();
    fixture.detectChanges();

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(button.getAttribute('aria-label')).toBe('Switch to light theme');
    expect(iconOf(button)).toBe('#i-theme-light');
  });

  it('shows its name in a tooltip as soon as it has focus', () => {
    const { button } = render(false);

    button.dispatchEvent(new FocusEvent('focus'));

    expect(button.querySelector('[role="tooltip"]')?.textContent).toBe(
      'Switch to dark theme',
    );
  });

  it('its tooltip, if showing when it is activated, names the theme it would now switch to', () => {
    const { fixture, button } = render(false);

    button.dispatchEvent(new FocusEvent('focus'));
    button.click();
    fixture.detectChanges();

    expect(button.querySelector('[role="tooltip"]')?.textContent).toBe(
      'Switch to light theme',
    );
    expect(button.getAttribute('aria-label')).toBe('Switch to light theme');
  });

  it('hides its icon from assistive technology, so that the name is read once', () => {
    const { button } = render(false);

    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });
});
