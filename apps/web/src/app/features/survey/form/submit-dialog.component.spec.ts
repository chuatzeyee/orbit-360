import { allSaid, control, found, render, said } from '../testing/render';
import { SubmitDialogComponent } from './submit-dialog.component';

const HOW =
  'Your answers are combined with other peers’, and shown only when three or more of you respond.';

function draw(extra: Readonly<Record<string, unknown>> = {}) {
  // The unit runner's document has the dialog element without its modal behaviour.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  const fixture = render(SubmitDialogComponent, {
    open: true,
    heading: 'Submit feedback for Aisha Redfern?',
    how: HOW,
    ...extra,
  });
  let confirmed = 0;
  fixture.componentInstance.confirmed.subscribe(() => (confirmed += 1));
  const root = fixture.nativeElement as HTMLElement;
  return { fixture, root, confirmed: () => confirmed };
}

describe('SubmitDialogComponent: the dialog that confirms a submission', () => {
  it('says who the feedback is for, how it will be shown, and that it cannot be changed', () => {
    const { root } = draw();

    const dialog = found(root, 'dialog');
    expect(said(found(dialog, 'h2'))).toBe('Submit feedback for Aisha Redfern?');
    expect(dialog.getAttribute('aria-labelledby')).toBe(found(dialog, 'h2').id);
    expect(said(dialog)).toContain(HOW);
    expect(said(dialog)).toContain('Submitted feedback cannot be changed.');
  });

  it('the confirming button carries the name of the control that opened the dialog, and confirms', () => {
    const { root, confirmed } = draw();

    control(root, 'Submit feedback').click();

    expect(confirmed()).toBe(1);
  });

  it('the way back is named for what it does, closes the dialog and confirms nothing', () => {
    const { fixture, root, confirmed } = draw();

    control(root, 'Keep editing').click();
    fixture.detectChanges();

    expect(confirmed()).toBe(0);
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('while the submission is awaiting its answer the button shows busy, and a second press confirms nothing more', () => {
    const { root, confirmed } = draw({ busy: true });
    const button = control(root, 'Submit feedback');

    button.click();

    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(confirmed()).toBe(0);
  });

  it('says in the dialog when the submission could not be made, and that nothing was submitted', () => {
    const { root } = draw({ failed: true });

    expect(allSaid(found(root, 'dialog [role="alert"]'), 'p')).toEqual([
      'Your feedback could not be submitted.',
      'Try again.',
    ]);
  });
});
