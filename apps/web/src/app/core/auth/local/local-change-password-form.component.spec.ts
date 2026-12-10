import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SignedInPerson } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiClientService } from '../../api/api-client.service';
import { SessionService } from '../session.service';
import { NO_ANSWER, aPerson, found, refused } from '../session.testing';
import { LocalChangePasswordFormComponent } from './local-change-password-form.component';

const CURRENT = 'the temporary one';
const NEW = 'quiet river stones';

function render({ inDialog = false } = {}) {
  const calls: {
    path: string;
    body: unknown;
    answer: Subject<SignedInPerson>;
  }[] = [];
  const post = vi.fn((path: string, body: unknown) => {
    const answer = new Subject<SignedInPerson>();
    calls.push({ path, body, answer });
    return answer;
  });
  const accept = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      { provide: ApiClientService, useValue: { post } },
      {
        provide: SessionService,
        useValue: { accept, person: signal(aPerson()) },
      },
    ],
  });
  const fixture = TestBed.createComponent(LocalChangePasswordFormComponent);
  fixture.componentRef.setInput('inDialog', inDialog);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  document.body.appendChild(root);
  const current = found<HTMLInputElement>(
    root,
    'input[name="currentPassword"]',
  );
  const next = found<HTMLInputElement>(root, 'input[name="newPassword"]');
  const form = found<HTMLFormElement>(root, 'form');
  const errorOf = (field: HTMLInputElement) =>
    field
      .closest('app-field')
      ?.querySelector('.field-error')
      ?.textContent?.trim() ?? null;
  return {
    fixture,
    root,
    current,
    next,
    calls,
    accept,
    errorOf,
    button: () => found<HTMLButtonElement>(root, 'button[type="submit"]'),
    said: () =>
      Array.from(root.querySelectorAll('[role="alert"].alert p'), (p) =>
        p.textContent?.trim(),
      ).join(' '),
    /** Types into the field, as a person or a password manager does. */
    type(field: HTMLInputElement, text: string) {
      field.value = text;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    },
    fill(currentPassword: string, newPassword: string) {
      current.value = currentPassword;
      next.value = newPassword;
    },
    send() {
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
    },
  };
}

describe('LocalChangePasswordFormComponent', () => {
  afterEach(() => document.body.replaceChildren());

  describe('what it offers', () => {
    it('lets a password manager recognise the current and the new password', () => {
      const { current, next, root } = render();

      expect(
        Array.from(
          root.querySelectorAll('label'),
          (label) => label.textContent,
        ),
      ).toEqual(['Current password', 'New password']);
      expect(current.autocomplete).toBe('current-password');
      expect(next.autocomplete).toBe('new-password');
      expect(current.type).toBe('password');
      expect(next.type).toBe('password');
    });

    it('lets text be pasted into both fields', () => {
      const { current, next } = render();

      for (const field of [current, next]) {
        const paste = new Event('paste', { bubbles: true, cancelable: true });
        field.dispatchEvent(paste);
        expect(paste.defaultPrevented).toBe(false);
        expect(field.readOnly).toBe(false);
      }
    });

    it('states the rules plainly under the new password, with the limits of the contract', () => {
      const { next, root } = render();

      const hint = root.querySelector(
        `#${next.getAttribute('aria-describedby')}`,
      )?.textContent;
      expect(hint).toContain('12 to 128 characters');
      expect(hint).toContain('cannot contain your username');
      expect(hint).toContain('match your current password');
    });

    it('asks for no digit, capital or symbol', () => {
      const { root } = render();

      expect(root.textContent).not.toMatch(
        /digit|number|capital|upper|symbol|special/i,
      );
    });

    it('names its action for what it does', () => {
      expect(render().button().textContent?.trim()).toBe('Change password');
    });
  });

  describe('before sending', () => {
    it.each([
      ['11 characters', 'a'.repeat(11), 'Use at least 12 characters.'],
      ['129 characters', 'a'.repeat(129), 'Use no more than 128 characters.'],
      [
        'the username in another letter case',
        'winter KOHJW walks',
        'Choose a password that does not contain your username.',
      ],
      [
        'the current password',
        CURRENT,
        'Choose a password different from your current one.',
      ],
    ])(
      'refuses %s beside the field, naming the rule, and sends nothing',
      (_what, password, rule) => {
        const { fill, send, calls, next, errorOf } = render();
        fill(CURRENT, password);

        send();

        expect(calls).toHaveLength(0);
        expect(errorOf(next)).toBe(rule);
        expect(next.getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(next);
      },
    );

    it('asks for the current password when it is missing', () => {
      const { fill, send, calls, current, errorOf } = render();
      fill('', NEW);

      send();

      expect(calls).toHaveLength(0);
      expect(errorOf(current)).toBe('Enter your current password.');
      expect(document.activeElement).toBe(current);
    });

    it('says nothing is wrong while the person first types, then follows what they type once a rule has been named', () => {
      const { type, fill, send, next, errorOf } = render();

      type(next, 'short');
      expect(errorOf(next)).toBeNull();

      fill(CURRENT, 'short');
      send();
      expect(errorOf(next)).toBe('Use at least 12 characters.');

      type(next, 'winter kohjw walks');
      expect(errorOf(next)).toBe(
        'Choose a password that does not contain your username.',
      );

      type(next, NEW);
      expect(errorOf(next)).toBeNull();
    });
  });

  describe('sending', () => {
    it('sends both passwords as typed and hands the person to the session', () => {
      const { fill, send, calls, accept, current, next } = render();
      fill(CURRENT, ` ${NEW} `);

      send();

      expect(calls).toHaveLength(1);
      expect(calls[0].path).toBe('/auth/change-password');
      expect(calls[0].body).toEqual({
        currentPassword: CURRENT,
        newPassword: ` ${NEW} `,
      });

      const changed = aPerson({ passwordIsTemporary: false });
      calls[0].answer.next(changed);

      expect(accept).toHaveBeenCalledExactlyOnceWith(changed);
      expect(current.value).toBe('');
      expect(next.value).toBe('');
    });

    it('tells the person that the password has been changed', () => {
      const { fill, send, calls, fixture, said, root } = render();
      fill(CURRENT, NEW);
      send();

      calls[0].answer.next(aPerson());
      fixture.detectChanges();

      expect(said()).toBe(
        'Password changed. You are signed out everywhere else.',
      );
      expect(root.querySelector('[role="alert"]')?.classList).toContain('good');
    });

    it('shows that it is busy and sends nothing a second time', () => {
      const { fill, send, calls, button } = render();
      fill(CURRENT, NEW);

      send();
      send();

      expect(calls).toHaveLength(1);
      expect(button().getAttribute('aria-busy')).toBe('true');
    });
  });

  describe('refusals, by their codes', () => {
    function refusedWith(failure: unknown) {
      const context = render();
      context.fill(CURRENT, NEW);
      context.send();
      context.calls[0].answer.error(failure);
      context.fixture.detectChanges();
      return context;
    }

    it('says beside the field that the current password is not right, and puts focus there', () => {
      const { errorOf, current, next, accept } = refusedWith(
        refused('CURRENT_PASSWORD_INCORRECT'),
      );

      expect(errorOf(current)).toBe('The current password is not right.');
      expect(current.value).toBe('');
      expect(next.value).toBe(NEW);
      expect(document.activeElement).toBe(current);
      expect(accept).not.toHaveBeenCalled();
    });

    it('says that too many attempts were made, and to try again within 15 minutes', () => {
      const { said } = refusedWith(refused('ACCOUNT_LOCKED'));

      expect(said()).toBe(
        'Too many wrong current passwords. You are still signed in. Try again within 15 minutes.',
      );
    });

    it('shows the rule the server names beside the new password', () => {
      const { errorOf, next } = refusedWith(
        refused('VALIDATION_FAILED', {
          fields: [
            {
              path: 'newPassword',
              message: 'The new password must not contain your username.',
            },
          ],
        }),
      );

      expect(errorOf(next)).toBe(
        'The new password must not contain your username.',
      );
      expect(document.activeElement).toBe(next);
    });

    it('says how long to wait when the platform’s limit is met', () => {
      const { said } = refusedWith(
        refused('RATE_LIMITED', { retryAfterSeconds: 30 }),
      );

      expect(said()).toBe(
        'Too many attempts. Wait 30 seconds, then try again.',
      );
    });

    it('says what to quote when the failure was not foreseen', () => {
      const { said, current, next } = refusedWith(refused('INTERNAL_ERROR'));

      expect(said()).toBe(
        'The password change could not be completed. Try again. If it keeps happening, quote this reference: req-1.',
      );
      expect(current.value).toBe(CURRENT);
      expect(next.value).toBe(NEW);
    });

    it('says so when the service could not be reached', () => {
      expect(refusedWith(NO_ANSWER).said()).toBe(
        'The password change could not be completed. Orbit 360 could not be reached. Check your connection and try again.',
      );
    });

    it('shows no error of its own when the session has ended: the dialog says so, and what was typed stays', () => {
      const { said, root, current, next, button } = refusedWith(
        refused('UNAUTHENTICATED'),
      );

      expect(said()).toBe('');
      expect(root.querySelectorAll('.field-error')).toHaveLength(0);
      expect(current.value).toBe(CURRENT);
      expect(next.value).toBe(NEW);
      expect(button().getAttribute('aria-busy')).toBeNull();
    });
  });

  describe('in the signed-out dialog', () => {
    it('draws no button of its own, and is sent by the dialog', () => {
      const { fixture, root, fill, calls, button } = render({ inDialog: true });
      fill(CURRENT, NEW);

      fixture.componentInstance.submit();

      expect(button().hidden).toBe(true);
      expect(root.querySelectorAll('button.btn')).toHaveLength(0);
      expect(calls).toHaveLength(1);
      expect(fixture.componentInstance.busy()).toBe(true);
    });
  });
});
