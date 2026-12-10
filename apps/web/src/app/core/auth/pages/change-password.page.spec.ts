import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { SignedInPerson } from '@orbit360/contract';
import type { AuthProvider } from '../auth-provider';
import { SessionService } from '../session.service';
import { aPerson } from '../session.testing';
import { ChangePasswordPage } from './change-password.page';

@Component({
  selector: 'app-stand-in-form',
  template:
    '<form><input name="first" /><button type="submit">Change password</button></form>',
})
class StandInForm {
  readonly busy = signal(false);
  submit(): void {
    return;
  }
}

async function render(who: SignedInPerson, returnTo?: string) {
  const person = signal<SignedInPerson | null>(who);
  const provider = { changePasswordForm: StandInForm } as Partial<AuthProvider>;
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', children: [] }]),
      {
        provide: SessionService,
        useValue: { person, provider: signal(provider) },
      },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
  const fixture = TestBed.createComponent(ChangePasswordPage);
  fixture.componentRef.setInput('returnTo', returnTo);
  fixture.detectChanges();
  await fixture.whenStable();
  return {
    page: fixture.nativeElement as HTMLElement,
    navigate,
    /** The provider's form has changed the password: the server's account of the person. */
    async changed(now: SignedInPerson) {
      person.set(now);
      fixture.detectChanges();
      await fixture.whenStable();
    },
  };
}

describe('ChangePasswordPage', () => {
  describe('forced, while the password is temporary', () => {
    const TEMPORARY = aPerson({ role: 'HR_ADMIN', passwordIsTemporary: true });

    it('says that the password is temporary and must be replaced, round the provider’s form', async () => {
      const { page } = await render(TEMPORARY);

      expect(page.querySelector('h1')?.textContent).toBe(
        'Choose a new password',
      );
      expect(page.querySelector('.lede')?.textContent).toBe(
        'Your password is temporary. Choose a new one to carry on.',
      );
      expect(page.querySelectorAll('app-stand-in-form')).toHaveLength(1);
    });

    it('holds no way on but the form', async () => {
      const { page } = await render(TEMPORARY);

      const outside = Array.from(
        page.querySelectorAll('a, button, input'),
      ).filter((control) => !control.closest('app-stand-in-form'));
      expect(outside).toEqual([]);
    });

    it('goes on to the page first asked for once the password is replaced, without signing in again', async () => {
      const { navigate, changed } = await render(
        TEMPORARY,
        '/admin/cycles?page=2',
      );
      expect(navigate).not.toHaveBeenCalled();

      await changed({ ...TEMPORARY, passwordIsTemporary: false });

      expect(navigate).toHaveBeenCalledExactlyOnceWith('/admin/cycles?page=2', {
        replaceUrl: true,
      });
    });

    it('goes on to the person’s own first page when no address was asked for', async () => {
      const { navigate, changed } = await render(TEMPORARY);

      await changed({ ...TEMPORARY, passwordIsTemporary: false });

      expect(navigate).toHaveBeenCalledExactlyOnceWith('/admin', {
        replaceUrl: true,
      });
    });

    it('ignores a return address that is not the product’s own', async () => {
      const { navigate, changed } = await render(
        TEMPORARY,
        '//elsewhere.example',
      );

      await changed({ ...TEMPORARY, passwordIsTemporary: false });

      expect(navigate).toHaveBeenCalledExactlyOnceWith('/admin', {
        replaceUrl: true,
      });
    });
  });

  describe('chosen, from the account menu', () => {
    it('is the same step under its plain title, and says what a change does elsewhere', async () => {
      const { page } = await render(aPerson());

      expect(page.querySelector('h1')?.textContent).toBe(
        'Change your password',
      );
      expect(page.querySelector('.lede')?.textContent).toBe(
        'You will be signed out everywhere else.',
      );
      expect(page.querySelectorAll('app-stand-in-form')).toHaveLength(1);
    });

    it('leaves the person where they are after the change', async () => {
      const { navigate, changed, page } = await render(aPerson());

      await changed(aPerson({ displayName: 'Koh Jun Wei' }));

      expect(navigate).not.toHaveBeenCalled();
      expect(page.querySelector('h1')?.textContent).toBe(
        'Change your password',
      );
    });
  });
});
