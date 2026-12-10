import {
  render,
  said,
  settle,
  standInForModalDialogs,
} from '../dashboard/render.testing';
import { ResetPasswordDialogComponent } from './reset-password-dialog.component';

function open() {
  const fixture = render(ResetPasswordDialogComponent, {
    open: true,
    person: 'Ben Thorne',
  });
  let confirmed = 0;
  fixture.componentInstance.confirmed.subscribe(() => confirmed++);
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    confirmed: () => confirmed,
    buttons: () =>
      Array.from(
        root.querySelectorAll<HTMLButtonElement>('.modal-actions button'),
      ),
  };
}

describe('ResetPasswordDialogComponent', () => {
  beforeAll(standInForModalDialogs);
  afterEach(() => document.body.replaceChildren());

  it('names the person and says that they will be signed out everywhere', () => {
    const { root, buttons } = open();

    expect(said(root.querySelector('h2'))).toBe(
      'Reset Ben Thorne’s password?',
    );
    expect(said(root.querySelector('.modal-in > p'))).toBe(
      'Ben Thorne is signed out everywhere and the current password stops working. You get a temporary password to pass on.',
    );
    expect(buttons().map(said)).toEqual([
      'Reset password',
      'Keep the current password',
    ]);
  });

  it('confirming says so to the page, which then resets; the dialog itself sends nothing', () => {
    const { buttons, confirmed } = open();

    buttons()[0].click();

    expect(confirmed()).toBe(1);
  });

  it('keeping the current password closes the dialog and confirms nothing', async () => {
    const { buttons, confirmed, fixture } = open();

    buttons()[1].click();
    await settle(fixture);

    expect(confirmed()).toBe(0);
    expect(fixture.componentInstance.open()).toBe(false);
  });
});
