import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { SignedInPerson } from '@orbit360/contract';
import { SessionService } from '../auth';
import { aPerson } from '../auth/session.testing';
import { NotFoundPage } from './not-found.page';

function render(person: SignedInPerson | null): HTMLElement {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SessionService, useValue: { person: signal(person) } },
    ],
  });
  const fixture = TestBed.createComponent(NotFoundPage);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const go = (page: HTMLElement) => page.querySelector('a.btn.go');

describe('NotFoundPage', () => {
  it('says that the page does not exist, as the page’s one short heading', () => {
    const headings = render(aPerson()).querySelectorAll('h1');

    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toBe('Page not found');
  });

  it('shows the not-found graphic and says what to do next', () => {
    const page = render(aPerson());

    expect(page.querySelector('app-illustration')).not.toBeNull();
    expect(page.querySelector('.lede')?.textContent).toBe('Check the address and try again.');
  });

  it.each([
    ['STAFF', '/survey', 'Go to My feedback'],
    ['HR_ADMIN', '/admin', 'Go to dashboard'],
  ] as const)(
    'links a person with the role %s to their own first page',
    (role, href, label) => {
      const link = go(render(aPerson({ role })));

      expect(link?.getAttribute('href')).toBe(href);
      expect(link?.textContent?.trim()).toBe(label);
    },
  );

  it('offers a person who is not signed in the way to sign in', () => {
    const link = go(render(null));

    expect(link?.getAttribute('href')).toBe('/sign-in');
    expect(link?.textContent?.trim()).toBe('Sign in');
  });
});
