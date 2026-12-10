import { PaceGaugeComponent } from './pace-gauge.component';
import { anActiveView } from './home.testing';
import { allSaid, render, said } from './render.testing';

function draw(view = anActiveView()) {
  return render(PaceGaugeComponent, { view }).nativeElement as HTMLElement;
}

describe('PaceGaugeComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('draws the pace in the words the server sent, then responses in against time gone', () => {
    const root = draw();

    expect(said(root.querySelector('.pill'))).toBe('A little behind');
    expect(root.querySelector('.pill')?.classList).toContain('t-amber');
    expect(allSaid(root, '.bars .name')).toEqual(['Responses', 'Time']);
    expect(allSaid(root, '.bars b')).toEqual(['63%', '69%']);
    expect(root.querySelector('.bars')?.getAttribute('aria-label')).toBe(
      '604 of 956 responses in, 63%. 69% of the time gone.',
    );
  });

  it('well behind is rose, keeping pace emerald', () => {
    expect(draw(anActiveView({ pace: 'WELL_BEHIND' })).querySelector('.pill')?.classList).toContain('t-rose');
    document.body.replaceChildren();
    expect(draw(anActiveView({ pace: 'KEEPING_PACE' })).querySelector('.pill')?.classList).toContain('t-emerald');
  });

  it('states the percentage as sent, never one worked out here', () => {
    const view = anActiveView();
    const root = draw({ ...view, completion: { ...view.completion, submittedCount: 955, percentComplete: 99 } });
    expect(allSaid(root, '.bars b')[0]).toBe('99%');
  });

  it('makes no comparison where the server made none, and never draws a missing rate as nought', () => {
    const root = draw(
      anActiveView({
        pace: null,
        completion: {
          totalCount: 0,
          submittedCount: 0,
          inProgressCount: 0,
          notStartedCount: 0,
          outstandingCount: 0,
          percentComplete: null,
        },
      }),
    );
    expect(root.querySelector('.pill')).toBeNull();
    expect(root.querySelector('.bars')).toBeNull();
  });
});
