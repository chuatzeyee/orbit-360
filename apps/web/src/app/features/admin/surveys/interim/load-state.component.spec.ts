import { allSaid, control, render, said } from '../testing/render.testing';
import { LoadStateComponent } from './load-state.component';

const draw = (state: unknown) => {
  const fixture = render(LoadStateComponent, { state, loading: 'Loading survey' });
  return { fixture, root: fixture.nativeElement as HTMLElement };
};

describe('LoadStateComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('while loading: a placeholder in a region reported as busy, and nothing else', () => {
    const { root } = draw({ kind: 'LOADING' });

    expect(root.querySelector('app-skeleton[aria-busy="true"]')).not.toBeNull();
    expect(root.querySelector('button, a, [role="alert"]')).toBeNull();
  });

  it('not found: says that the survey no longer exists and leads back to the list', () => {
    const { root } = draw({ kind: 'NOT_FOUND' });

    expect(said(root)).toContain('This survey no longer exists');
    expect(control(root, 'Back to surveys').getAttribute('href')).toBe('/admin/surveys');
    expect(root.querySelector('button')).toBeNull();
  });

  it('failed: says what happened and what to do, as an alert, and offers to try again', () => {
    const { fixture, root } = draw({
      kind: 'FAILED',
      message: { title: 'This survey could not be loaded.', next: 'Try again. If it keeps happening, quote this reference: req-42.' },
    });
    const asked = vi.fn();
    fixture.componentInstance.tryAgain.subscribe(asked);

    expect(allSaid(root, '[role="alert"] p')).toEqual([
      'This survey could not be loaded.',
      'Try again. If it keeps happening, quote this reference: req-42.',
    ]);
    control(root, 'Try again').click();
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('draws nothing once the survey is ready', () => {
    expect(said(draw({ kind: 'READY' }).root)).toBe('');
  });
});
