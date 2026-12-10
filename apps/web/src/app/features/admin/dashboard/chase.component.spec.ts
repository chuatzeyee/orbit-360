import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../../shared/services/toast.service';
import { ChaseComponent } from './chase.component';
import { addresses, anActiveView, everythingIn } from './home.testing';
import type { NextAction } from './next-actions';
import { allSaid, render, said, settle } from './render.testing';

const ACTIONS: readonly NextAction[] = [
  {
    page: 'CLOSE_CYCLE',
    label: 'Close cycle',
    link: ['/admin/cycles', 'c-1'],
    query: { action: 'close' },
  },
];

/** The browser's clipboard, as the test wants it: one that takes the text, refuses it, or is not there. */
function clipboard(writeText: ((text: string) => Promise<void>) | null) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: writeText ? { writeText } : undefined,
  });
}

function draw(view = anActiveView(), actions: readonly NextAction[] = []) {
  const fixture = render(ChaseComponent, { view, actions });
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    button: () => root.querySelector<HTMLButtonElement>('button.btn'),
    toasts: () => TestBed.inject(ToastService).toasts(),
    async press() {
      root.querySelector<HTMLButtonElement>('button.btn')?.click();
      await settle(fixture);
      await settle(fixture);
    },
  };
}

describe('ChaseComponent', () => {
  afterEach(() => {
    document.body.replaceChildren();
    clipboard(null);
  });

  it('says "154 people still owe feedback", and offers "Copy 154 e-mail addresses"', () => {
    const { root, button } = draw();

    expect(said(root.querySelector('h2'))).toBe(
      '154 people still owe feedback',
    );
    expect(said(root)).not.toContain('Orbit 360 sends no e-mail');
    expect(said(button())).toBe('Copy 154 e-mail addresses');
  });

  it('gives the clipboard exactly the addresses of the answer, each once, joined by a semicolon and a space', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    clipboard(writeText);
    const { press } = draw();

    await press();

    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      addresses(154).join('; '),
    );
  });

  it('confirms "154 e-mail addresses copied. Paste them into Bcc."', async () => {
    clipboard(() => Promise.resolve());
    const { press, toasts, root } = draw();

    await press();

    expect(toasts().map(({ kind, text }) => [kind, text])).toEqual([
      [
        'confirmation',
        '154 e-mail addresses copied. Paste them into Bcc.',
      ],
    ]);
    expect(root.querySelector('input')).toBeNull();
  });

  it('confirms one address in the singular', async () => {
    clipboard(() => Promise.resolve());
    const { press, toasts, button } = draw(
      anActiveView({ owingCount: 1, owingEmailAddresses: addresses(1) }),
    );

    expect(said(button())).toBe('Copy 1 e-mail address');
    await press();

    expect(toasts()[0].text).toBe(
      '1 e-mail address copied. Paste it into Bcc.',
    );
  });

  it.each([
    [
      'refuses the clipboard',
      () => Promise.reject(new Error('NotAllowedError')),
    ],
    ['has no clipboard to give', null],
  ])(
    'where the browser %s, it says that it could not copy, shows the same addresses selected in a field, and claims nothing',
    async (_what, writeText) => {
      clipboard(writeText);
      const { press, toasts, root } = draw();

      await press();

      const field = root.querySelector<HTMLInputElement>('input');
      expect(said(root.querySelector('[role="alert"]'))).toContain(
        'The addresses could not be copied.',
      );
      expect(field?.value).toBe(addresses(154).join('; '));
      expect(field?.readOnly).toBe(true);
      expect(document.activeElement).toBe(field);
      expect([field?.selectionStart, field?.selectionEnd]).toEqual([
        0,
        field?.value.length,
      ]);
      expect(root.querySelector(`label[for="${field?.id}"]`)?.textContent).toBe(
        'E-mail addresses',
      );
      expect(toasts()).toEqual([]);
      expect(said(root)).not.toMatch(/addresses copied/);
    },
  );

  it('a copy that works after one that was refused takes the field away again', async () => {
    clipboard(null);
    const { press, root } = draw();
    await press();
    expect(root.querySelector('input')).not.toBeNull();

    clipboard(() => Promise.resolve());
    await press();

    expect(root.querySelector('input')).toBeNull();
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });

  it('where nobody owes feedback it says so and offers no control for copying', () => {
    const { root, button } = draw(everythingIn());

    expect(said(root.querySelector('h2'))).toBe('Nobody owes feedback');
    expect(button()).toBeNull();
    expect(said(root)).not.toContain('e-mail');
  });

  it('states the outstanding responses that belong to people who have been deactivated', () => {
    const { root } = draw(anActiveView({ deactivatedOutstandingCount: 3 }));

    expect(said(root)).toContain(
      '3 outstanding responses cannot be submitted. Their reviewers are deactivated.',
    );
  });

  it('where everyone who owes feedback has been deactivated, it says that nobody who can sign in owes any', () => {
    const { root, button } = draw({
      ...everythingIn(),
      deactivatedOutstandingCount: 3,
    });

    expect(said(root.querySelector('h2'))).toBe(
      'Nobody who can sign in owes feedback',
    );
    expect(button()).toBeNull();
  });

  it('lists the next actions it is given, each a link to the page that performs it, and none of its own', () => {
    const { root } = draw(anActiveView(), ACTIONS);
    const links = Array.from(root.querySelectorAll('.next a'), (a) => [
      said(a),
      a.getAttribute('href'),
    ]);

    expect(links).toEqual([
      ['Close cycle', '/admin/cycles/c-1?action=close'],
    ]);
    expect(draw().root.querySelector('.next')).toBeNull();
  });

  it('has no control or wording that sends, or claims to send, anything', () => {
    const { root } = draw(anActiveView(), ACTIONS);

    expect(allSaid(root, 'button, a').join(' ')).not.toMatch(/send|remind/i);
    expect(said(root)).not.toMatch(/reminder|reminded|last sent/i);
  });

  it('is a region of the page named by its heading', () => {
    const { root } = draw();

    expect(root.getAttribute('role')).toBe('complementary');
    expect(root.getAttribute('aria-labelledby')).toBe(
      root.querySelector('h2')?.id,
    );
  });
});
