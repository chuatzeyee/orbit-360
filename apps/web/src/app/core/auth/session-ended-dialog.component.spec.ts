import { Component, computed, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AuthProvider } from './auth-provider';
import { SessionEndedDialogComponent } from './session-ended-dialog.component';
import { SessionService } from './session.service';
import { found } from './session.testing';

// The unit runner's document does not open a dialog. These stand-ins set and clear the
// open attribute as the platform does; that the browser really holds focus inside and
// keeps the page beneath out of reach is asserted by the browser check.
function standInForTheDialogElement(): void {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

const sent: string[] = [];
// The forms the dialog has drawn, the one now shown last: a provider's form is made by
// the dialog, not by the test.
const drawn: {
  readonly inDialog: () => boolean;
  readonly busy: { set(busy: boolean): void };
}[] = [];
const shown = () => drawn[drawn.length - 1];

// Whatever the provider draws: the dialog frames it without knowing what it holds.
@Component({
  selector: 'app-stand-in-sign-in',
  template:
    '<input name="username" /><input name="password" type="password" />',
})
class StandInSignIn {
  readonly inDialog = input(false);
  readonly busy = signal(false);
  constructor() {
    drawn.push(this);
  }
  submit(): void {
    sent.push('sign-in');
  }
}

@Component({
  selector: 'app-stand-in-change',
  template: '<input name="currentPassword" type="password" />',
})
class StandInChange {
  readonly inDialog = input(false);
  readonly busy = signal(false);
  constructor() {
    drawn.push(this);
  }
  submit(): void {
    sent.push('change-password');
  }
}

function setUp() {
  standInForTheDialogElement();
  sent.length = 0;
  drawn.length = 0;
  const ended = signal(false);
  const signedInAgainWithTemporary = signal(false);
  const session = {
    ended,
    replacingPassword: computed(() => ended() && signedInAgainWithTemporary()),
    lastSavedAt: signal<Date | null>(null),
    provider: signal<Partial<AuthProvider>>({
      signInForm: StandInSignIn,
      changePasswordForm: StandInChange,
    }),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: SessionService, useValue: session }],
  });
  const fixture = TestBed.createComponent(SessionEndedDialogComponent);
  document.body.appendChild(fixture.nativeElement);
  const root = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return {
    fixture,
    root,
    session,
    signedInAgainWithTemporary,
    settle,
    dialog: () => found<HTMLDialogElement>(root, 'dialog'),
    button: () => found<HTMLButtonElement>(root, '.modal-actions button'),
  };
}

describe('SessionEndedDialogComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('draws nothing of a sign-in while the session is alive', async () => {
    const { root, dialog, settle } = setUp();
    await settle();

    expect(dialog().hasAttribute('open')).toBe(false);
    expect(root.querySelectorAll('input')).toHaveLength(0);
  });

  describe('when the session has ended', () => {
    async function ended() {
      const context = setUp();
      await context.settle();
      context.session.ended.set(true);
      await context.settle();
      return context;
    }

    it('says that the person has been signed out and offers the sign-in itself, with Sign in again', async () => {
      const { root, dialog, button } = await ended();

      expect(dialog().hasAttribute('open')).toBe(true);
      const title = root.querySelector('h2');
      expect(title?.textContent).toBe('You have been signed out.');
      expect(dialog().getAttribute('aria-labelledby')).toBe(title?.id);
      expect(root.querySelectorAll('app-stand-in-sign-in')).toHaveLength(1);
      expect(button().textContent?.trim()).toBe('Sign in again');
    });

    it('tells the provider’s form that it is in the dialog, so that it draws no second button', async () => {
      const { root } = await ended();

      expect(shown().inDialog()).toBe(true);
      expect(root.querySelectorAll('.modal-actions button')).toHaveLength(1);
    });

    it('has no way back: no second button, and Escape and a press outside do not close it', async () => {
      const { dialog, root, settle } = await ended();

      const escape = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      dialog().dispatchEvent(escape);
      const cancel = new Event('cancel', { cancelable: true });
      dialog().dispatchEvent(cancel);
      dialog().click();
      await settle();

      expect(escape.defaultPrevented).toBe(true);
      expect(cancel.defaultPrevented).toBe(true);
      expect(dialog().hasAttribute('open')).toBe(true);
      expect(root.querySelectorAll('button')).toHaveLength(1);
    });

    it('puts focus on the first field of the sign-in', async () => {
      const { root } = await ended();

      expect(document.activeElement).toBe(
        root.querySelector('input[name="username"]'),
      );
    });

    it('sends the provider’s form from its one button, and nothing by itself', async () => {
      const { button, settle } = await ended();
      expect(sent).toEqual([]);

      button().click();
      await settle();

      expect(sent).toEqual(['sign-in']);
    });

    it('shows on its button that the form is busy', async () => {
      const { button, settle } = await ended();
      expect(button().getAttribute('aria-busy')).toBeNull();

      shown().busy.set(true);
      await settle();

      expect(button().getAttribute('aria-busy')).toBe('true');
    });

    it('says what is saved where the page has said when it last saved', async () => {
      const { root, session, settle } = await ended();
      expect(root.querySelector('.modal-in > p')?.textContent).toBe(
        'Sign in again to carry on where you were.',
      );

      session.lastSavedAt.set(new Date('2026-11-26T10:42:00+08:00'));
      await settle();

      expect(root.querySelector('.modal-in > p')?.textContent).toBe(
        'Everything up to 10:42 is saved. Sign in again to carry on where you were.',
      );
    });

    it('closes when the same person has signed in again, and takes the sign-in away', async () => {
      const { session, dialog, root, settle } = await ended();

      session.ended.set(false);
      await settle();

      expect(dialog().hasAttribute('open')).toBe(false);
      expect(root.querySelectorAll('input')).toHaveLength(0);
    });

    it('puts the change of a temporary password in place of the sign-in, and stays open', async () => {
      const { signedInAgainWithTemporary, root, dialog, button, settle } =
        await ended();

      signedInAgainWithTemporary.set(true);
      await settle();

      expect(dialog().hasAttribute('open')).toBe(true);
      expect(root.querySelectorAll('app-stand-in-sign-in')).toHaveLength(0);
      expect(root.querySelectorAll('app-stand-in-change')).toHaveLength(1);
      expect(root.querySelector('h2')?.textContent).toBe(
        'Choose a new password',
      );
      expect(root.querySelector('.modal-in > p')?.textContent).toBe(
        'Your password is temporary. Choose a new one to carry on.',
      );
      expect(button().textContent?.trim()).toBe('Change password');
      expect(document.activeElement).toBe(
        root.querySelector('input[name="currentPassword"]'),
      );
    });

    it('sends the change from the same button, and shows that it is busy', async () => {
      const { signedInAgainWithTemporary, button, settle } = await ended();
      signedInAgainWithTemporary.set(true);
      await settle();

      button().click();
      shown().busy.set(true);
      await settle();

      expect(sent).toEqual(['change-password']);
      expect(button().getAttribute('aria-busy')).toBe('true');
    });
  });
});
