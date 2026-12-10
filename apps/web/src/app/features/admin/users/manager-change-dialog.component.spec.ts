import {
  render,
  said,
  settle,
  standInForModalDialogs,
} from '../dashboard/render.testing';
import { ManagerChangeDialogComponent } from './manager-change-dialog.component';

function open(before: string | null, after: string | null) {
  const fixture = render(ManagerChangeDialogComponent, {
    open: true,
    person: 'Ben Tan',
    before,
    after,
  });
  let confirmed = 0;
  fixture.componentInstance.confirmed.subscribe(() => confirmed++);
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    confirmed: () => confirmed,
    body: () => said(root.querySelector('.modal-in > p')),
    buttons: () =>
      Array.from(
        root.querySelectorAll<HTMLButtonElement>('.modal-actions button'),
      ),
  };
}

describe('ManagerChangeDialogComponent', () => {
  beforeAll(standInForModalDialogs);
  afterEach(() => document.body.replaceChildren());

  it('names the person, the manager recorded and the manager chosen, and says who can and cannot read the released reports from now on', () => {
    const { root, body, buttons } = open('Aisha Rahman', 'Dr Farah Inglis');

    expect(said(root.querySelector('h2'))).toBe(
      'Change Ben Tan’s manager?',
    );
    expect(body()).toBe(
      'Dr Farah Inglis will be able to read Ben Tan’s released reports. Aisha Rahman can no longer read them.',
    );
    expect(buttons().map(said)).toEqual([
      'Change manager',
      'Keep Aisha Rahman',
    ]);
  });

  it('with no manager before, the sentence fits', () => {
    const { body, buttons } = open(null, 'Aisha Rahman');

    expect(body()).toBe(
      'Aisha Rahman will be able to read Ben Tan’s released reports.',
    );
    expect(said(buttons()[1])).toBe('Keep no manager');
  });

  it('with none after, the sentence fits', () => {
    const { body } = open('Aisha Rahman', null);

    expect(body()).toBe(
      'Ben Tan will have no manager. Aisha Rahman can no longer read Ben Tan’s released reports.',
    );
  });

  it('confirming says so to the form, which then saves; the dialog itself sends nothing', () => {
    const { buttons, confirmed } = open('Aisha Rahman', 'Dr Farah Inglis');

    buttons()[0].click();

    expect(confirmed()).toBe(1);
  });

  it('cancelling closes the dialog and confirms nothing', async () => {
    const { buttons, confirmed, fixture } = open(
      'Aisha Rahman',
      'Dr Farah Inglis',
    );

    buttons()[1].click();
    await settle(fixture);

    expect(confirmed()).toBe(0);
    expect(fixture.componentInstance.open()).toBe(false);
  });
});
