import { TestBed } from '@angular/core/testing';
import type { SignedInPerson } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiClientService } from '../../api/api-client.service';
import { SessionService } from '../session.service';
import { NO_ANSWER, aPerson, found, refused } from '../session.testing';
import { LocalSignInFormComponent } from './local-sign-in-form.component';

const REFUSAL_WORDS =
  'Username or password is incorrect, or the account is temporarily locked. Try again in a few minutes or ask an administrator.';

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
      { provide: SessionService, useValue: { accept } },
    ],
  });
  const fixture = TestBed.createComponent(LocalSignInFormComponent);
  fixture.componentRef.setInput('inDialog', inDialog);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  // Attached, so that focus can be seen to move.
  document.body.appendChild(root);
  const username = found<HTMLInputElement>(root, 'input[name="username"]');
  const password = found<HTMLInputElement>(root, 'input[name="password"]');
  const form = found<HTMLFormElement>(root, 'form');
  return {
    fixture,
    root,
    form,
    username,
    password,
    calls,
    accept,
    button: () => found<HTMLButtonElement>(root, 'button[type="submit"]'),
    alert: () => root.querySelector<HTMLElement>('[role="alert"].alert'),
    /** What the alert says, as one line. */
    said: () =>
      Array.from(root.querySelectorAll('[role="alert"].alert p'), (p) =>
        p.textContent?.trim(),
      ).join(' '),
    fill(name: string, secret: string) {
      username.value = name;
      password.value = secret;
    },
    /** As Enter in a field or a press on the button does. */
    send() {
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
    },
  };
}

describe('LocalSignInFormComponent', () => {
  afterEach(() => document.body.replaceChildren());

  describe('what it offers', () => {
    it('holds a username field, a password field and one action, and nothing else to follow', () => {
      const { root, button } = render();

      expect(
        Array.from(
          root.querySelectorAll('label'),
          (label) => label.textContent,
        ),
      ).toEqual(['Username', 'Password']);
      expect(root.querySelectorAll('input')).toHaveLength(2);
      expect(button().textContent?.trim()).toBe('Sign in');
      expect(root.querySelectorAll('a')).toHaveLength(0);
      expect(root.textContent).not.toMatch(
        /register|forgot|single sign-on|SSO/i,
      );
    });

    it('lets a password manager recognise both fields', () => {
      const { username, password } = render();

      expect(username.autocomplete).toBe('username');
      expect(username.type).toBe('text');
      expect(password.autocomplete).toBe('current-password');
      expect(password.type).toBe('password');
    });

    it('lets text be pasted into both fields', () => {
      const { username, password } = render();

      for (const field of [username, password]) {
        const paste = new Event('paste', { bubbles: true, cancelable: true });
        field.dispatchEvent(paste);
        expect(paste.defaultPrevented).toBe(false);
        expect(field.readOnly).toBe(false);
      }
    });

    it('ties each label to its field', () => {
      const { root, username, password } = render();

      const [forUsername, forPassword] = Array.from(
        root.querySelectorAll('label'),
      );
      expect(forUsername.htmlFor).toBe(username.id);
      expect(forPassword.htmlFor).toBe(password.id);
    });

    it('shows the password on Show and hides it again, without sending the form', () => {
      const { root, password, fixture, calls } = render();
      const toggle = found<HTMLButtonElement>(root, 'button[type="button"]');
      expect(toggle.textContent).toContain('Show');
      expect(toggle.getAttribute('aria-pressed')).toBe('false');

      toggle.click();
      fixture.detectChanges();

      expect(password.type).toBe('text');
      expect(toggle.textContent).toContain('Hide');
      expect(toggle.getAttribute('aria-pressed')).toBe('true');
      expect(password.autocomplete).toBe('current-password');
      expect(calls).toHaveLength(0);
    });
  });

  describe('sending', () => {
    it('sends the username and the password as typed, and hands the person to the session', () => {
      const { fill, send, calls, accept, password } = render();
      fill(' KohJW ', '  spaces kept  ');

      send();

      expect(calls).toHaveLength(1);
      expect(calls[0].path).toBe('/auth/sign-in');
      expect(calls[0].body).toEqual({
        username: ' KohJW ',
        password: '  spaces kept  ',
      });

      calls[0].answer.next(aPerson());

      expect(accept).toHaveBeenCalledExactlyOnceWith(aPerson());
      expect(password.value).toBe('');
    });

    it('shows that it is busy and sends nothing a second time', () => {
      const { fill, send, calls, button, fixture } = render();
      fill('kohjw', 'correct horse battery');

      send();
      expect(button().getAttribute('aria-busy')).toBe('true');
      send();
      button().click();
      fixture.detectChanges();

      expect(calls).toHaveLength(1);

      calls[0].answer.error(refused('SIGN_IN_FAILED'));
      fixture.detectChanges();

      expect(button().getAttribute('aria-busy')).toBeNull();
    });

    it('asks for a missing field beside it, sends nothing, and puts focus on the first one missing', () => {
      const { fill, send, calls, root, username, password } = render();

      send();

      expect(calls).toHaveLength(0);
      const errors = Array.from(root.querySelectorAll('.field-error'), (p) =>
        p.textContent?.trim(),
      );
      expect(errors).toEqual(['Enter your username.', 'Enter your password.']);
      expect(username.getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(username);

      fill('kohjw', '');
      send();

      expect(root.querySelectorAll('.field-error')).toHaveLength(1);
      expect(document.activeElement).toBe(password);
    });

    it('does not take a password of spaces for a missing one', () => {
      const { fill, send, calls } = render();
      fill('kohjw', '   ');

      send();

      expect(calls).toHaveLength(1);
    });
  });

  describe('a refused sign-in', () => {
    function refusedOnce() {
      const context = render();
      context.fill('kohjw', 'not the password');
      context.send();
      context.calls[0].answer.error(refused('SIGN_IN_FAILED'));
      context.fixture.detectChanges();
      return context;
    }

    it('states the refusal words in an alert that is announced and tied to the form', () => {
      const { alert, said, form } = refusedOnce();

      expect(said()).toBe(REFUSAL_WORDS);
      expect(alert()?.getAttribute('role')).toBe('alert');
      expect(form.getAttribute('aria-describedby')).toBe(alert()?.id);
      expect(alert()?.id).toBeTruthy();
    });

    it('keeps the username, empties the password and puts focus on it', () => {
      const { username, password } = refusedOnce();

      expect(username.value).toBe('kohjw');
      expect(password.value).toBe('');
      expect(document.activeElement).toBe(password);
    });

    it('hands nobody to the session', () => {
      expect(refusedOnce().accept).not.toHaveBeenCalled();
    });

    it('takes the alert away when the person tries again', () => {
      const { fill, send, alert, calls, form } = refusedOnce();
      fill('kohjw', 'another try');

      send();

      expect(alert()).toBeNull();
      expect(form.getAttribute('aria-describedby')).toBeNull();
      expect(calls).toHaveLength(2);
    });
  });

  describe('other failures', () => {
    function failedWith(failure: unknown) {
      const context = render();
      context.fill('kohjw', 'correct horse battery');
      context.send();
      context.calls[0].answer.error(failure);
      context.fixture.detectChanges();
      return context;
    }

    it('says that there were too many attempts and how long to wait, in words of its own', () => {
      const { said, password } = failedWith(
        refused('RATE_LIMITED', { retryAfterSeconds: 42 }),
      );

      expect(said()).toBe(
        'Too many sign-in attempts. Wait 42 seconds, then try again.',
      );
      expect(said()).not.toContain('incorrect');
      expect(said()).not.toContain('locked');
      // Nothing was checked, so what was typed is still there to send again.
      expect(password.value).toBe('correct horse battery');
    });

    it('says one second in the singular', () => {
      const { said } = failedWith(
        refused('RATE_LIMITED', { retryAfterSeconds: 1 }),
      );

      expect(said()).toBe(
        'Too many sign-in attempts. Wait 1 second, then try again.',
      );
    });

    it('still says to wait when the answer gives no time', () => {
      const { said } = failedWith(refused('RATE_LIMITED'));

      expect(said()).toBe(
        'Too many sign-in attempts. Wait a minute, then try again.',
      );
    });

    it('shows what the server says is wrong with a field beside that field', () => {
      const { root, alert } = failedWith(
        refused('VALIDATION_FAILED', {
          fields: [{ path: 'password', message: 'Enter a password.' }],
        }),
      );

      expect(root.querySelector('.field-error')?.textContent?.trim()).toBe(
        'Enter a password.',
      );
      expect(alert()).toBeNull();
    });

    it('says what to quote when the failure was not foreseen', () => {
      const { said } = failedWith(refused('INTERNAL_ERROR'));

      expect(said()).toBe(
        'Sign-in could not be completed. Try again. If it keeps happening, quote this reference: req-1.',
      );
    });

    it('says so when the service could not be reached', () => {
      const { said, username, password } = failedWith(NO_ANSWER);

      expect(said()).toBe(
        'Sign-in could not be completed. Orbit 360 could not be reached. Check your connection and try again.',
      );
      expect(username.value).toBe('kohjw');
      expect(password.value).toBe('correct horse battery');
    });
  });

  describe('in the signed-out dialog', () => {
    it('draws no button of its own, and is still sent by Enter in a field', () => {
      const { root, button } = render({ inDialog: true });

      // The first submit button of a form is what Enter in a field presses, shown or not.
      expect(button().hidden).toBe(true);
      expect(root.querySelectorAll('button.btn')).toHaveLength(0);
    });

    it('is sent by the dialog, and reports that it is busy', () => {
      const { fixture, fill, calls } = render({ inDialog: true });
      const form = fixture.componentInstance;
      fill('kohjw', 'correct horse battery');
      expect(form.busy()).toBe(false);

      form.submit();
      form.submit();

      expect(calls).toHaveLength(1);
      expect(form.busy()).toBe(true);
    });

    it('shows the refusal words inside it', () => {
      const { fixture, fill, calls, said } = render({ inDialog: true });
      fill('kohjw', 'not the password');
      fixture.componentInstance.submit();

      calls[0].answer.error(refused('SIGN_IN_FAILED'));
      fixture.detectChanges();

      expect(said()).toBe(REFUSAL_WORDS);
      expect(fixture.componentInstance.busy()).toBe(false);
    });
  });
});
