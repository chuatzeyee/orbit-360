import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { SignedInPerson } from '@orbit360/contract';
import { SUPPORT_CONTACT } from '../../layout/support-contact';
import { LOOK_KEY, type Look } from '../../theme/look.service';
import type { AuthProvider } from '../auth-provider';
import { SessionService } from '../session.service';
import { aPerson } from '../session.testing';
import { SignInPage } from './sign-in.page';

// Whatever the provider draws: the page frames it without knowing what it holds.
@Component({
  selector: 'app-stand-in-form',
  template:
    '<form><label>Name<input name="first" /></label><button type="submit">Sign in</button></form>',
})
class StandInForm {
  readonly busy = signal(false);
  submit(): void {
    return;
  }
}

async function render({
  provider = { signInForm: StandInForm } as Partial<AuthProvider> | null,
  contact = null as string | null,
  returnTo = undefined as string | undefined,
  look = 'luminous' as Look,
} = {}) {
  const person = signal<SignedInPerson | null>(null);
  // The look is read from the browser once, as the LookService is first made.
  localStorage.setItem(LOOK_KEY, look);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', children: [] }]),
      {
        provide: SessionService,
        useValue: { person, provider: signal(provider) },
      },
      { provide: SUPPORT_CONTACT, useValue: signal(contact) },
    ],
  });
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigateByUrl');
  const fixture = TestBed.createComponent(SignInPage);
  fixture.componentRef.setInput('returnTo', returnTo);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  return {
    fixture,
    page: fixture.nativeElement as HTMLElement,
    navigate,
    /** The provider's form has signed this person in. */
    async signIn(who: SignedInPerson) {
      person.set(who);
      fixture.detectChanges();
      await fixture.whenStable();
    },
  };
}

describe('SignInPage', () => {
  afterEach(() => {
    document.body.replaceChildren();
    localStorage.removeItem(LOOK_KEY);
    document.documentElement.removeAttribute('data-look');
  });

  describe('the two looks', () => {
    it('draws the Luminous composition unless the Instrument look is chosen', async () => {
      const { page } = await render();

      expect(page.querySelector('.si')).not.toBeNull();
      expect(page.querySelector('app-instrument-sign-in')).toBeNull();
    });

    it('draws the Instrument composition round the same form under the Instrument look', async () => {
      const { page } = await render({
        look: 'instrument',
        contact: 'the HR service desk',
      });

      expect(page.querySelector('app-instrument-sign-in')).not.toBeNull();
      expect(page.querySelector('.si')).toBeNull();
      expect(page.querySelectorAll('app-stand-in-form')).toHaveLength(1);
      expect(page.querySelector('h1')?.textContent?.trim()).toBe(
        'Choose a person',
      );
      expect(page.textContent).toContain(
        'For help, contact the HR service desk.',
      );
      expect(page.textContent).toContain(
        'As a peer or a direct report, your answers are combined with the rest of that group, and shown only when three or more of you respond.',
      );
      expect(document.activeElement).toBe(page.querySelector('input'));
    });

    it('signs a person in the same way under the Instrument look', async () => {
      const { navigate, signIn } = await render({ look: 'instrument' });

      await signIn(aPerson({ role: 'HR_ADMIN' }));

      expect(navigate).toHaveBeenCalledExactlyOnceWith('/admin', {
        replaceUrl: true,
      });
    });
  });

  describe('what the page holds', () => {
    it('opens with its plain title, as the one heading of its level', async () => {
      const { page } = await render();

      const headings = page.querySelectorAll('h1');
      expect(headings).toHaveLength(1);
      expect(headings[0].textContent).toBe('Choose a person to sign in as');
      expect(page.querySelector('.si-lede')?.textContent).toContain(
        'This is a demonstration.',
      );
    });

    it('frames the form the provider supplies, and holds no other control or link', async () => {
      const { page } = await render();

      expect(page.querySelectorAll('app-stand-in-form')).toHaveLength(1);
      const outside = Array.from(
        page.querySelectorAll('a, button, input, select'),
      ).filter((control) => !control.closest('app-stand-in-form'));
      expect(outside).toEqual([]);
    });

    it('offers no way in but the provider’s, and nothing about single sign-on, registering or recovering a password', async () => {
      const { page } = await render();

      expect(page.querySelectorAll('form')).toHaveLength(1);
      expect(page.textContent).not.toMatch(
        /single sign-on|SSO|register|sign up|forgot|coming soon|not available/i,
      );
    });

    it('says what happens to what a reviewer writes, in the product’s fixed sentences, each under a short title', async () => {
      const { page } = await render();

      const aside = page.querySelector('aside');
      expect(aside?.querySelector('h2')?.textContent).toBe(
        'What happens to what you write',
      );
      expect(aside?.getAttribute('aria-labelledby')).toBe(
        aside?.querySelector('h2')?.id,
      );
      expect(
        Array.from(aside?.querySelectorAll('li .pt') ?? [], (title) =>
          title.textContent?.trim(),
        ),
      ).toEqual([
        'Combined in groups',
        'Managers are named',
        'Comments word for word',
      ]);
      expect(
        Array.from(aside?.querySelectorAll('li .pd') ?? [], (text) =>
          text.textContent?.trim(),
        ),
      ).toEqual([
        'As a peer or a direct report, your answers are combined with the rest of that group, and shown only when three or more of you respond.',
        'As someone’s manager, your answers are shown with your name.',
        'Comments are shown word for word, so leave out anything that would identify you.',
      ]);
    });

    it('shows no contact where none is configured, and invents none', async () => {
      const { page } = await render({ contact: null });

      expect(page.textContent).not.toMatch(/contact|@|mailto/i);
    });

    it('shows the configured contact, as text', async () => {
      const { page } = await render({
        contact: 'the HR service desk <b>on</b> 6123',
      });

      expect(page.textContent).toContain(
        'For help, contact the HR service desk <b>on</b> 6123.',
      );
      // The contact is text: nothing of it is drawn as markup in the help lines.
      expect(page.querySelector('.si-help b')).toBeNull();
    });

    it('draws no form while there is no provider to supply one', async () => {
      const { page } = await render({ provider: null });

      expect(page.querySelectorAll('form, input, button')).toHaveLength(0);
    });

    it('puts focus on the first field when the page opens', async () => {
      const { page } = await render();

      expect(document.activeElement).toBe(page.querySelector('input'));
    });
  });

  describe('after signing in', () => {
    it.each([
      ['STAFF', '/survey'],
      ['HR_ADMIN', '/admin'],
    ] as const)(
      'takes a person with the role %s to their own first page, without a reload',
      async (role, first) => {
        const { navigate, signIn } = await render();
        expect(navigate).not.toHaveBeenCalled();

        await signIn(aPerson({ role }));

        expect(navigate).toHaveBeenCalledExactlyOnceWith(first, {
          replaceUrl: true,
        });
      },
    );

    it('takes the person to the address they first opened, with its query', async () => {
      const { navigate, signIn } = await render({
        returnTo: '/admin/cycles?page=2',
      });

      await signIn(aPerson({ role: 'HR_ADMIN' }));

      expect(navigate).toHaveBeenCalledExactlyOnceWith('/admin/cycles?page=2', {
        replaceUrl: true,
      });
    });

    it.each([
      'https://elsewhere.example/',
      '//elsewhere.example',
      '/\\elsewhere.example',
      '/sign-in',
    ])(
      'ignores the return address %s in favour of the person’s own first page',
      async (returnTo) => {
        const { navigate, signIn } = await render({ returnTo });

        await signIn(aPerson());

        expect(navigate).toHaveBeenCalledExactlyOnceWith('/survey', {
          replaceUrl: true,
        });
      },
    );
  });
});
