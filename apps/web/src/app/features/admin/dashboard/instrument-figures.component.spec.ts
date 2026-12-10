import type { ActiveCycleHome } from '@orbit360/contract';
import { anActiveView } from './home.testing';
import { InstrumentFiguresComponent } from './instrument-figures.component';
import { allSaid, render, said } from './render.testing';

/** An element's accessible name, with plain spaces. */
const nameOf = (element: Element | null | undefined): string =>
  (element?.getAttribute('aria-label') ?? '').replace(/\u00a0/g, ' ');

function draw(view: ActiveCycleHome = anActiveView()) {
  return render(InstrumentFiguresComponent, { view })
    .nativeElement as HTMLElement;
}

describe('InstrumentFiguresComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('heads the panel "Forms submitted" with the forms in and the rate, as the server sent them', () => {
    const root = draw();

    expect(said(root.querySelector('h2'))).toBe('Forms submitted');
    expect(said(root.querySelector('header p'))).toBe(
      '604 of 956 forms in, 63%',
    );
    expect(root.querySelector('section')?.getAttribute('aria-labelledby')).toBe(
      root.querySelector('h2')?.id,
    );
  });

  it('draws one tick per form in a strip, named with the forms in and the ones saved', () => {
    const strip = draw().querySelector('app-tick-strip');

    expect(strip?.getAttribute('role')).toBe('img');
    expect(nameOf(strip)).toBe('604 of 956 forms in, 125 saved and not yet in');
  });

  it('shows the four figures: forms in, the pace, below the minimum, and the time left', () => {
    const root = draw();

    expect(allSaid(root, '.figs dt')).toEqual([
      'Forms in',
      'Pace',
      'Below the minimum',
      'Time left',
    ]);
    expect(allSaid(root, '.figs dd')).toEqual([
      '604 of 956',
      '63% in',
      '0 reviewees',
      '8 days',
    ]);
    expect(allSaid(root, '.figs .fn')).toEqual([
      '125 in progress, 227 not started',
      '69% of the time gone, a little behind',
      'Peers or direct reports under 3',
      'Day 18 of 26, ends 4 Dec 2026',
    ]);
  });

  it('says the pace has no rate where the server gave none, never nought', () => {
    const root = draw(
      anActiveView({
        completion: {
          totalCount: 0,
          submittedCount: 0,
          inProgressCount: 0,
          notStartedCount: 0,
          outstandingCount: 0,
          percentComplete: null,
        },
        pace: null,
      }),
    );

    expect(allSaid(root, '.figs dd')[1]).toBe('No forms yet');
    expect(allSaid(root, '.figs .fn')[1]).toBe('69% of the time gone');
  });

  it('counts the days past the end once the end date has passed', () => {
    const root = draw(anActiveView({ daysLeft: -3, dayOfCycle: 29 }));

    expect(allSaid(root, '.figs dd')[3]).toBe('3 days past the end');
    expect(allSaid(root, '.figs .fn')[3]).toBe(
      'Ended 4 Dec 2026, still active',
    );
  });
});
