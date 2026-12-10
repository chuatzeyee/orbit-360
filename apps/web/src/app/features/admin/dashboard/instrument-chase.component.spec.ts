import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../../shared/services/toast.service';
import { addresses, anActiveView, everythingIn } from './home.testing';
import { InstrumentChaseComponent } from './instrument-chase.component';
import { render, said, settle } from './render.testing';

/** The browser's clipboard, as the test wants it: one that takes the text, refuses it, or is not there. */
function clipboard(writeText: ((text: string) => Promise<void>) | null) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: writeText ? { writeText } : undefined,
  });
}

function draw(view = anActiveView()) {
  const fixture = render(InstrumentChaseComponent, { view });
  const root = fixture.nativeElement as HTMLElement;
  return {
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

describe('InstrumentChaseComponent', () => {
  afterEach(() => {
    document.body.replaceChildren();
    clipboard(null);
  });

  it('offers "Copy 154 e-mail addresses" as the one primary button', () => {
    const { button } = draw();

    expect(said(button())).toBe('Copy 154 e-mail addresses');
    expect(button()?.classList.contains('go')).toBe(true);
  });

  it('gives the clipboard exactly the addresses of the answer and confirms the copy', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    clipboard(writeText);
    const { press, toasts } = draw();

    await press();

    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      addresses(154).join('; '),
    );
    expect(toasts().map(({ text }) => text)).toEqual([
      '154 e-mail addresses copied. Paste them into Bcc.',
    ]);
  });

  it('shows the addresses to be copied by hand where the clipboard is refused, and claims nothing', async () => {
    clipboard(() => Promise.reject(new Error('refused')));
    const { root, press, toasts } = draw();

    await press();

    expect(toasts()).toEqual([]);
    expect(said(root.querySelector('[role="alert"] p'))).toBe(
      'The addresses could not be copied. Copy them from the field below, then paste them into Bcc.',
    );
    expect(root.querySelector<HTMLInputElement>('input')?.value).toBe(
      addresses(154).join('; '),
    );
  });

  it('offers nothing where nobody owes feedback', () => {
    const { root, button } = draw(everythingIn());

    expect(button()).toBeNull();
    expect(said(root)).toBe('');
  });
});
