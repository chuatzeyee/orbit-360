import type { SignedInPerson } from '@orbit360/contract';
import {
  HELD,
  HR,
  STAFF,
  entry,
  escape,
  found,
  press,
  renderPart,
  texts,
} from './shell.testing';
import { TabBarComponent } from './tab-bar.component';

const render = (user: SignedInPerson | null, url?: string) =>
  renderPart(TabBarComponent, user, url);

const sheet = (bar: HTMLElement) => found<HTMLElement>(bar, '#tab-sheet');
const opener = (bar: HTMLElement) =>
  found<HTMLButtonElement>(bar, 'button.sheet-btn');

describe('TabBarComponent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('gives an administrator Home, Cycles, Reports, My feedback and More, as a navigation region', async () => {
    const { root } = await render(HR, '/admin');

    expect(found(root, 'nav.tabs').getAttribute('aria-label')).toBe(
      'Main, phone',
    );
    expect(texts(root, 'nav.tabs .tab')).toEqual([
      'Home',
      'Cycles',
      'Reports',
      'Feedback',
      'More',
    ]);
    expect(texts(root, 'nav.tabs a[aria-current="page"]')).toEqual(['Home']);
  });

  it('gives a member of staff My feedback and Account', async () => {
    const { root } = await render(STAFF);

    expect(texts(root, 'nav.tabs .tab')).toEqual(['My feedback', 'Account']);
    expect(texts(root, 'nav.tabs a[aria-current="page"]')).toEqual([
      'My feedback',
    ]);
  });

  it('hides every icon from assistive technology: the words name each tab', async () => {
    const { root } = await render(HR, '/admin');

    for (const icon of Array.from(root.querySelectorAll('nav svg'))) {
      expect(icon.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('opens More as a sheet with Surveys, Report templates, People, Organisation and the account entries, and closes on Escape', async () => {
    const { root, settle } = await render(HR, '/admin');
    expect(sheet(root).hidden).toBe(true);
    expect(opener(root).getAttribute('aria-controls')).toBe(sheet(root).id);

    opener(root).click();
    settle();
    expect(sheet(root).hidden).toBe(false);
    expect(opener(root).getAttribute('aria-expanded')).toBe('true');
    expect(texts(sheet(root), 'nav a')).toEqual([
      'Surveys',
      'Report templates',
      'People',
      'Organisation',
    ]);
    // No credential in the demonstration, so no password to change.
    expect(entry(sheet(root), 'Change password')).toBeUndefined();
    expect(entry(sheet(root), 'Sign out')).toBeDefined();

    escape();
    settle();
    expect(sheet(root).hidden).toBe(true);
    expect(document.activeElement).toBe(opener(root));
  });

  it('marks More current on a page that lives under it', async () => {
    const { root } = await render(HR, '/admin/users/u-1');

    expect(opener(root).classList.contains('current')).toBe(true);
    expect(texts(root, 'nav.tabs a[aria-current="page"]')).toEqual([]);
  });

  it('closes when a destination is chosen, and on a press outside', async () => {
    const { root, settle } = await render(HR, '/admin');
    opener(root).click();
    settle();
    entry(sheet(root), 'Surveys')?.click();
    settle();
    expect(sheet(root).hidden).toBe(true);

    opener(root).click();
    settle();
    press(document.body);
    settle();
    expect(sheet(root).hidden).toBe(true);
  });

  it('signs out from the sheet', async () => {
    const { root, settle, signOut } = await render(STAFF);
    opener(root).click();
    settle();

    entry(sheet(root), 'Sign out')?.click();

    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('is not shown while the password is temporary', async () => {
    const { root } = await render(HELD, '/change-password');

    expect(root.hidden).toBe(true);
  });
});
