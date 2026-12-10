import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { SignedInPerson, UserRole } from '@orbit360/contract';
import { SessionService } from '../auth';
import { aPerson } from '../auth/session.testing';
import { NoAccessPage } from './no-access.page';

function render(person: SignedInPerson, minimumRole?: UserRole): HTMLElement {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SessionService, useValue: { person: signal(person) } },
    ],
  });
  const fixture = TestBed.createComponent(NoAccessPage);
  fixture.componentRef.setInput('minimumRole', minimumRole);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('NoAccessPage', () => {
  it('says that the person does not have access, as the page’s one heading', () => {
    const page = render(aPerson(), 'HR_ADMIN');

    const headings = page.querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toBe(
      'You do not have access to this page.',
    );
  });

  it.each([
    ['HR_ADMIN', 'Only HR administrators and super administrators can use it.'],
    ['SUPER_ADMIN', 'Only super administrators can use it.'],
    [
      'MANAGER',
      'Only managers, HR administrators and super administrators can use it.',
    ],
  ] as const)(
    'says in one sentence who may use a page that needs %s',
    (role, sentence) => {
      const page = render(aPerson(), role);

      expect(page.querySelector('.lede')?.textContent).toBe(sentence);
    },
  );

  it('says nothing it does not know when the route names no role', () => {
    const page = render(aPerson());

    expect(page.querySelector('.lede')).toBeNull();
  });

  it('links to the person’s own first page, by its name', () => {
    const link = render(aPerson({ role: 'STAFF' }), 'HR_ADMIN').querySelector(
      'a',
    );

    expect(link?.getAttribute('href')).toBe('/survey');
    expect(link?.textContent?.trim()).toBe('Go to My feedback');
  });

  it('holds no control but that link, and nothing of the page that was asked for', () => {
    const page = render(aPerson(), 'HR_ADMIN');

    expect(page.querySelectorAll('a, button, input')).toHaveLength(1);
  });
});
