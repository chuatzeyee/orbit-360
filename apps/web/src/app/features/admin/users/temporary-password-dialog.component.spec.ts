import {
  allSaid,
  render,
  said,
  settle,
  standInForModalDialogs,
} from '../dashboard/render.testing';
import {
  type IssuedPassword,
  TemporaryPasswordDialogComponent,
} from './temporary-password-dialog.component';

const MARKER = 'Marker-Temporary-Pass-0002';
const ISSUED: IssuedPassword = {
  displayName: 'Ben Thorne',
  username: 'ben.thorne',
  temporaryPassword: MARKER,
};

function clipboard(writeText: ((text: string) => Promise<void>) | null) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: writeText ? { writeText } : undefined,
  });
}

async function open(issued: IssuedPassword | null = ISSUED) {
  const fixture = render(TemporaryPasswordDialogComponent, { issued });
  let passedOn = 0;
  fixture.componentInstance.passedOn.subscribe(() => passedOn++);
  await settle(fixture);
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    dialog: () => root.querySelector('dialog') as HTMLDialogElement,
    passedOn: () => passedOn,
    copyButton: () =>
      root.querySelector<HTMLButtonElement>('app-temporary-password button'),
    async copy() {
      root
        .querySelector<HTMLButtonElement>('app-temporary-password button')
        ?.click();
      await settle(fixture);
      await settle(fixture);
    },
  };
}

describe('TemporaryPasswordDialogComponent', () => {
  beforeAll(standInForModalDialogs);
  afterEach(() => {
    document.body.replaceChildren();
    clipboard(null);
  });

  it('shows the username and the temporary password, with no notice beneath', async () => {
    const { root, dialog } = await open();

    expect(dialog().open).toBe(true);
    expect(said(root.querySelector('h2'))).toBe(
      'Temporary password for Ben Thorne',
    );
    expect(allSaid(root, 'dt')).toEqual(['Username', 'Temporary password']);
    expect(allSaid(root, 'dd')).toEqual(['ben.thorne', MARKER]);
    expect(said(root)).not.toContain('Shown once');
  });

  it('has a control that copies the password, exactly, and says that it did', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    clipboard(writeText);
    const { root, copy, copyButton } = await open();

    expect(said(copyButton())).toBe('Copy password');
    await copy();

    expect(writeText).toHaveBeenCalledExactlyOnceWith(MARKER);
    expect(said(root.querySelector('[role="status"]'))).toBe(
      'Password copied',
    );
  });

  it('says that nothing was copied where the browser refuses the clipboard, and leaves the password to be selected by hand', async () => {
    const { root, copy } = await open();

    await copy();

    expect(said(root.querySelector('[role="status"]'))).toBe(
      'The password could not be copied. Select it and copy it.',
    );
    expect(said(root.querySelector('code'))).toBe(MARKER);
  });

  it('stays until the administrator closes it: one button, no way back, and Escape does nothing', async () => {
    const { root, dialog, passedOn, fixture } = await open();
    const buttons = Array.from(root.querySelectorAll('.modal-actions button'));

    expect(buttons.map(said)).toEqual(['I have passed it on']);
    const escape = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(escape);
    dialog().click();
    await settle(fixture);

    expect(escape.defaultPrevented).toBe(true);
    expect(dialog().open).toBe(true);
    expect(passedOn()).toBe(0);
  });

  it('starts focus on the copy control, so that a second press of Enter cannot close the dialog unread', async () => {
    const { copyButton } = await open();

    expect(document.activeElement).toBe(copyButton());
  });

  it('tells its holder when the administrator has passed the password on', async () => {
    const { root, passedOn } = await open();

    root.querySelector<HTMLButtonElement>('.modal-actions button')?.click();

    expect(passedOn()).toBe(1);
  });

  it('once its holder has discarded the password it is closed and holds none', async () => {
    const { root, dialog, fixture } = await open();

    fixture.componentRef.setInput('issued', null);
    await settle(fixture);

    expect(dialog().open).toBe(false);
    expect(root.innerHTML).not.toContain(MARKER);
  });

  it('is closed while there is no password to show', async () => {
    const { dialog } = await open(null);

    expect(dialog().open).toBe(false);
  });
});
