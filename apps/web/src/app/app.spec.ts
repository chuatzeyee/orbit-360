import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { SignedInPerson } from '@orbit360/contract';
import { App } from './app';
import { SessionService, type SessionState } from './core/auth';
import { aPerson } from './core/auth/session.testing';
import { standInForMatchMedia } from './core/theme/match-media.stand-in';

@Component({ template: '<h1>A page of the product</h1>' })
class APage {}

async function render(first: SessionState) {
  standInForMatchMedia();
  const state = signal(first);
  const person = signal<SignedInPerson | null>(
    first.kind === 'SIGNED_IN' ? first.person : null,
  );
  const session = {
    state,
    person,
    establish: vi.fn(() => Promise.resolve()),
    tryAgain: vi.fn(),
    refresh: vi.fn(() => Promise.resolve()),
    ended: signal(false),
    replacingPassword: signal(false),
    lastSavedAt: signal(null),
    provider: signal(null),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', component: APage }]),
      { provide: SessionService, useValue: session },
    ],
  });
  const fixture = TestBed.createComponent(App);
  fixture.detectChanges();
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    session,
    async become(next: SessionState) {
      state.set(next);
      person.set(next.kind === 'SIGNED_IN' ? next.person : null);
      fixture.detectChanges();
      await fixture.whenStable();
    },
  };
}

describe('App', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('asks who is signed in as it starts', async () => {
    const { session } = await render({ kind: 'UNKNOWN' });

    expect(session.establish).toHaveBeenCalledTimes(1);
  });

  describe('while who is signed in is not yet known', () => {
    it('shows the bar with nobody in it and a placeholder that is reported as busy', async () => {
      const { root } = await render({ kind: 'UNKNOWN' });

      expect(root.querySelectorAll('header.bar')).toHaveLength(1);
      expect(root.querySelector('a.brand b')?.textContent?.trim()).toBe(
        '360',
      );
      expect(root.querySelectorAll('main [aria-busy="true"]')).toHaveLength(1);
    });

    it('shows no navigation, no person, no sign-in form and nothing to press but the theme control', async () => {
      const { root } = await render({ kind: 'UNKNOWN' });

      expect(root.querySelectorAll('nav, .me, .avatar, form, input')).toHaveLength(
        0,
      );
      // The signed-out dialog is mounted, closed; its button is out of reach until it opens.
      const inReach = Array.from(root.querySelectorAll('button')).filter(
        (button) => !button.closest('dialog'),
      );
      expect(inReach).toEqual(
        Array.from(root.querySelectorAll('app-theme-choice button')),
      );
      expect(inReach).toHaveLength(3);
      expect(root.textContent).not.toContain('Could not check');
    });
  });

  describe('when it cannot be established', () => {
    it('says that the sign-in could not be checked, in words that are announced', async () => {
      const { root } = await render({ kind: 'UNAVAILABLE' });

      const said = root.querySelector('main [role="alert"]');
      expect(said?.querySelector('h1')?.textContent).toBe(
        'Could not check your sign-in.',
      );
      expect(said?.textContent).toContain('Orbit 360 could not be reached. Try again.');
    });

    it('shows no person, no navigation and no page, and treats nobody as signed in', async () => {
      const { root } = await render({ kind: 'UNAVAILABLE' });

      expect(root.querySelectorAll('nav, .me, .avatar, form, input')).toHaveLength(
        0,
      );
      expect(root.querySelectorAll('[aria-busy="true"]')).toHaveLength(0);
    });

    it('offers one action, Try again, which asks again', async () => {
      const { root, session } = await render({ kind: 'UNAVAILABLE' });

      const actions = root.querySelectorAll<HTMLButtonElement>('main button');
      expect(
        Array.from(actions, (button) => button.textContent?.trim()),
      ).toEqual(['Try again']);

      actions[0].click();

      expect(session.tryAgain).toHaveBeenCalledTimes(1);
    });

    it('goes back to the placeholder while it asks again, then leaves the page to the router', async () => {
      const { root, become } = await render({ kind: 'UNAVAILABLE' });

      await become({ kind: 'UNKNOWN' });
      expect(root.querySelectorAll('main [aria-busy="true"]')).toHaveLength(1);
      expect(root.textContent).not.toContain('Could not check');

      await become({ kind: 'SIGNED_OUT' });
      expect(
        root.querySelectorAll('[aria-busy="true"], header.bar'),
      ).toHaveLength(0);
    });
  });

  describe('once it is known', () => {
    it('draws nothing of its own round the page the router shows', async () => {
      const { root } = await render({ kind: 'SIGNED_IN', person: aPerson() });
      await TestBed.inject(Router).navigateByUrl('/survey');

      expect(
        root.querySelectorAll('header.bar, [aria-busy="true"], [role="alert"]'),
      ).toHaveLength(0);
      expect(root.querySelector('h1')?.textContent).toBe(
        'A page of the product',
      );
    });

    it('mounts the signed-out dialog once, over every page', async () => {
      const { root } = await render({ kind: 'SIGNED_IN', person: aPerson() });

      expect(root.querySelectorAll('app-session-ended-dialog')).toHaveLength(1);
      expect(root.querySelector('dialog')?.hasAttribute('open')).toBe(false);
    });
  });

  describe('a page the browser shows again without loading it', () => {
    it('reads the identity again when the page comes back from the back-forward cache', async () => {
      const { session } = await render({
        kind: 'SIGNED_IN',
        person: aPerson(),
      });

      window.dispatchEvent(
        Object.assign(new Event('pageshow'), { persisted: true }),
      );

      expect(session.refresh).toHaveBeenCalledTimes(1);
    });

    it('does not ask again for a page that was loaded in the ordinary way', async () => {
      const { session } = await render({
        kind: 'SIGNED_IN',
        person: aPerson(),
      });

      window.dispatchEvent(
        Object.assign(new Event('pageshow'), { persisted: false }),
      );

      expect(session.refresh).not.toHaveBeenCalled();
    });
  });
});
