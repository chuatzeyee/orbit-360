import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { standInForResizeObserver } from '../../shared/components/toast-container/resize-observer.stand-in';
import type { SignedInPerson } from '@orbit360/contract';
import { SessionService } from '../auth';
import { aPerson } from '../auth/session.testing';
import { standInForMatchMedia } from '../theme/match-media.stand-in';
import { ShellComponent } from './shell.component';

@Component({
  template:
    '<h1>A page</h1><button type="button">First control of the page</button>',
})
class APage {}

const STAFF = aPerson();

async function render(user: SignedInPerson | null = STAFF, url = '/survey') {
  standInForMatchMedia();
  standInForResizeObserver(); // the toast outlet watches the height of its stack
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        {
          path: '',
          component: ShellComponent,
          children: [
            { path: 'survey/form', component: APage, data: { focus: true } },
            {
              path: 'whole',
              component: APage,
              data: { focus: true, wholeWindow: true },
            },
            { path: '**', component: APage },
          ],
        },
      ]),
      {
        provide: SessionService,
        useValue: { person: signal(user) },
      },
    ],
  });
  const harness = await RouterTestingHarness.create(url);
  const shell = harness.routeNativeElement as HTMLElement;
  const main = shell.querySelector('main') as HTMLElement;
  return { harness, shell, main };
}

describe('ShellComponent', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => localStorage.clear());

  it('has one bar, one main region and one footer, with the page inside the main region', async () => {
    const { shell, main } = await render();

    expect(shell.querySelectorAll('header')).toHaveLength(1);
    expect(shell.querySelectorAll('main')).toHaveLength(1);
    expect(shell.querySelectorAll('footer')).toHaveLength(1);
    expect(main.querySelector('h1')?.textContent).toBe('A page');
  });

  it('makes the main region the page container, so that a page is only its rows', async () => {
    const { main } = await render();

    expect(main.id).toBe('main');
    expect(main.classList.contains('wrap')).toBe(true);
    expect(main.classList.contains('page')).toBe(true);
    expect(main.getAttribute('tabindex')).toBe('-1');
  });

  it('puts the link Skip to main content first on the page', async () => {
    const { shell } = await render();

    const first = shell.querySelector(
      'a[href], button, input, select, textarea, [tabindex]',
    );
    expect(first?.textContent?.trim()).toBe('Skip to main content');
    expect(first?.classList.contains('skip')).toBe(true);
  });

  it('moves focus to the main content when the skip link is activated, without loading an address', async () => {
    const { shell, main } = await render();
    const skip = shell.querySelector('a.skip') as HTMLAnchorElement;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });

    skip.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(main);
  });

  it('leaves focus where it is when the first page is shown, so that Tab reaches the skip link', async () => {
    const { main } = await render();

    expect(document.activeElement).not.toBe(main);
  });

  it('puts focus at the start of the main content after a move to another page', async () => {
    const { harness, main } = await render();

    await harness.navigateByUrl('/admin/cycles');

    expect(document.activeElement).toBe(main);
  });

  it('leaves focus alone when only the query of the address changes', async () => {
    const { harness, main } = await render(STAFF, '/admin/users');
    const control = main.querySelector('button') as HTMLButtonElement;
    control.focus();

    await harness.navigateByUrl('/admin/users?page=2');

    expect(document.activeElement).toBe(main.querySelector('button'));
  });

  it('ends with the footer: the product’s mark and the demonstration notice, and no contact', async () => {
    const { shell } = await render();

    const footer = shell.querySelector('footer');
    expect(footer?.querySelector('img')?.getAttribute('alt')).toBe('Orbit');
    expect(footer?.querySelector('.copy')?.textContent?.trim()).toBe(
      'Orbit, an open source 360 peer review platform',
    );
    expect(footer?.querySelector('.copy.demo')?.textContent?.trim()).toBe(
      'Demonstration mode. Every person and every figure here is invented.',
    );
    expect(footer?.textContent).not.toMatch(/Help|@|mailto/);
  });

  it("frames a signed-in person's page with the rail, the phone top bar and the tab bar", async () => {
    const { shell } = await render();

    expect(shell.querySelectorAll('app-rail')).toHaveLength(1);
    expect(shell.querySelectorAll('app-top-bar')).toHaveLength(1);
    expect(shell.querySelectorAll('app-tab-bar')).toHaveLength(1);
    expect(shell.querySelector('.app')?.classList.contains('with-rail')).toBe(
      true,
    );
  });

  it('mounts the page backdrop once, behind everything and hidden from assistive technology', async () => {
    const { shell } = await render();

    const backdrops = shell.querySelectorAll('app-page-backdrop');
    expect(backdrops).toHaveLength(1);
    expect(backdrops[0].getAttribute('aria-hidden')).toBe('true');
    expect(backdrops[0].querySelectorAll('*').length).toBeLessThan(30);
  });

  it('shows a page in focus mode without the rail, the bars or the tab bar', async () => {
    const { shell } = await render(STAFF, '/survey/form');

    expect(
      shell.querySelector('app-rail, app-top-bar, app-tab-bar'),
    ).toBeNull();
    expect(
      shell.querySelectorAll('main, footer, app-page-backdrop'),
    ).toHaveLength(3);
  });

  it('takes the footer out of reach under a page that takes the whole window, and gives it back after', async () => {
    const { harness, shell } = await render(STAFF, '/whole');
    const band = shell.querySelector('.foot-band');
    expect(band?.hasAttribute('inert')).toBe(true);

    await harness.navigateByUrl('/survey/form');

    expect(band?.hasAttribute('inert')).toBe(false);
  });

  it('brings the rail back on leaving focus mode', async () => {
    const { harness, shell } = await render(STAFF, '/survey/form');

    await harness.navigateByUrl('/survey');

    expect(shell.querySelectorAll('app-rail')).toHaveLength(1);
  });

  it('holds the toast outlet, and none of the first build: no sidebar, bell or fixed breadcrumb', async () => {
    const { shell } = await render();

    expect(shell.querySelector('app-toast-container')).not.toBeNull();
    expect(
      shell.querySelector(
        'aside, .sidebar, .topbar, .topbar-breadcrumb, .brand-mark',
      ),
    ).toBeNull();
    expect(shell.textContent).not.toMatch(
      /notifications|Form Builder|Sign Out/,
    );
  });

  it('still frames the page when nobody is signed in, with no navigation, rail or tab bar', async () => {
    const { shell } = await render(null);

    expect(shell.querySelectorAll('header, main, footer')).toHaveLength(3);
    expect(
      shell.querySelector('nav[aria-label="Main"], app-rail, app-tab-bar'),
    ).toBeNull();
    // Signed out, the footer carries the policies, which anybody may read, and no other link.
    expect(
      Array.from(shell.querySelectorAll('footer a'), (link) =>
        link.getAttribute('href'),
      ),
    ).toEqual(['/privacy', '/terms', '/platform/privacy', '/platform/terms']);
  });
});
