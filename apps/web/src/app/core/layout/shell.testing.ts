import { vi } from 'vitest';
import { Component, Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { SignedInPerson, UserId } from '@orbit360/contract';
import { SessionService } from '../auth';
import { aPerson } from '../auth/session.testing';
import {
  DEVICE_IS_DARK,
  standInForMatchMedia,
} from '../theme/match-media.stand-in';
import { ShellNav } from './shell-nav';

@Component({ template: '' })
class BlankPage {}

export const STAFF = aPerson();
export const HR = aPerson({
  id: 'u-2' as UserId,
  displayName: 'Priya Norwood',
  jobTitle: null,
  role: 'HR_ADMIN',
});
export const HELD = aPerson({ role: 'HR_ADMIN', passwordIsTemporary: true });

export interface RenderedPart<T> {
  readonly fixture: ComponentFixture<T>;
  readonly root: HTMLElement;
  readonly router: Router;
  readonly signOut: ReturnType<typeof vi.fn>;
  /** Detects changes, as after any event. */
  readonly settle: () => void;
}

/** Renders one part of the shell with the shell's state, for a person at an address. */
export async function renderPart<T>(
  part: Type<T>,
  user: SignedInPerson | null,
  url = '/survey',
): Promise<RenderedPart<T>> {
  standInForMatchMedia({ [DEVICE_IS_DARK]: false });
  const signOut = vi.fn(() => Promise.resolve());
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', component: BlankPage }]),
      { provide: SessionService, useValue: { person: signal(user), signOut } },
      ShellNav,
    ],
  });
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  const fixture = TestBed.createComponent(part);
  fixture.detectChanges();
  return {
    fixture,
    root: fixture.nativeElement as HTMLElement,
    router,
    signOut,
    settle: () => fixture.detectChanges(),
  };
}

export function found<T extends Element>(
  root: ParentNode,
  selector: string,
): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`nothing matches ${selector}`);
  }
  return element;
}

export const texts = (
  root: ParentNode,
  selector: string,
): (string | undefined)[] =>
  Array.from(root.querySelectorAll(selector), (element) =>
    element.textContent?.trim().replace(/\s+/g, ' '),
  );

/** The entry of a panel with these words, if there is one. */
export const entry = (
  panel: ParentNode,
  words: string,
): HTMLElement | undefined =>
  Array.from(panel.querySelectorAll<HTMLElement>('a, button')).find(
    (element) => element.textContent?.trim() === words,
  );

export const escape = (): void => {
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  );
};

export const press = (target: EventTarget): Event => {
  const event = new Event('pointerdown', { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
};
