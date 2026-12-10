import { found, render, said } from '../testing/render';
import { SubmitBoxComponent } from './submit-box.component';

function draw(answered: number, required: number, problem = '') {
  const fixture = render(SubmitBoxComponent, {
    progress: { answered, required },
    problem,
  });
  let presses = 0;
  fixture.componentInstance.pressed.subscribe(() => (presses += 1));
  const root = fixture.nativeElement as HTMLElement;
  return {
    root,
    button: found<HTMLButtonElement>(root, 'button'),
    presses: () => presses,
  };
}

describe('SubmitBoxComponent: the submit control, always in its place', () => {
  it('with required answers missing the control is there, is reported as unavailable, and says what would open it', () => {
    const { root, button } = draw(1, 3);

    expect(said(button)).toBe('Submit feedback');
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(said(found(root, '.submit-left'))).toBe('2 required answers to go');
    expect(
      said(root.querySelector(`#${button.getAttribute('aria-describedby')}`)),
    ).toBe(
      'Opens when every required answer is in.',
    );
  });

  it('a press while answers are missing is still told to the form, which shows what is missing', () => {
    const { button, presses } = draw(2, 3);

    button.click();

    expect(presses()).toBe(1);
    expect(said(found(document.body, '.submit-left'))).toBe(
      '1 required answer to go',
    );
  });

  it('with every required answer in, the control is available and a press asks to submit', () => {
    const { root, button, presses } = draw(3, 3);

    expect(button.getAttribute('aria-disabled')).toBeNull();
    expect(said(found(root, '.submit-left'))).toBe(
      'All 3 required answers are in.',
    );
    button.click();

    expect(presses()).toBe(1);
  });

  it('a survey version with no required question says so, and can be submitted at once', () => {
    const { root, button } = draw(0, 0);

    expect(said(found(root, '.submit-left'))).toBe('No answer is required.');
    expect(button.getAttribute('aria-disabled')).toBeNull();
  });

  it('says beside the control why nothing was submitted', () => {
    const { root } = draw(3, 3, 'Your answers could not be saved, so nothing was submitted.');

    const problem = found(root, '.field-error');
    expect(said(problem)).toBe(
      'Your answers could not be saved, so nothing was submitted.',
    );
    expect(problem.getAttribute('role')).toBe('alert');
  });

  it('offers no control for saving a draft', () => {
    const { root } = draw(0, 3);

    expect(Array.from(root.querySelectorAll('button'), said)).toEqual([
      'Submit feedback',
    ]);
  });
});
