import { MOST_DIAL_TICKS } from '../../../shared/ui';
import type { ActiveCycleHome } from '@orbit360/contract';
import { anActiveView } from './home.testing';
import { InstrumentGroupsComponent } from './instrument-groups.component';
import { allSaid, render, said } from './render.testing';

/** An element's accessible name, with plain spaces. */
const nameOf = (element: Element | null | undefined): string =>
  (element?.getAttribute('aria-label') ?? '').replace(/\u00a0/g, ' ');

function draw(view: ActiveCycleHome = anActiveView()) {
  return render(InstrumentGroupsComponent, { view })
    .nativeElement as HTMLElement;
}

describe('InstrumentGroupsComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('heads the panel "By rater group" and says what a tick is', () => {
    const root = draw();

    expect(said(root.querySelector('h2'))).toBe('By rater group');
    expect(said(root.querySelector('header p'))).toBe(
      'One tick per form, filled when in',
    );
  });

  it('draws the dial with one tick per form, the share in at its centre, and names it in words', () => {
    const dial = draw().querySelector('app-tick-dial');

    expect(dial?.getAttribute('role')).toBe('img');
    expect(nameOf(dial)).toBe('604 of 956 forms in, 63%, by rater group');
    // 956 forms are more ticks than a dial can draw apart: it scales them to about
    // its cap (each group rounds on its own, so a tick or two either way).
    const ticks = dial?.querySelectorAll('line.t').length ?? 0;
    expect(Math.abs(ticks - MOST_DIAL_TICKS)).toBeLessThanOrEqual(4);
    expect(said(dial?.querySelector('.big'))).toBe('63%');
    expect(said(dial?.querySelector('.small'))).toBe('forms in');
  });

  it('legends each rater group in the server’s order with its strip and its figures', () => {
    const root = draw();

    expect(allSaid(root, '.legend div > span:first-child')).toEqual([
      'Self',
      'Manager',
      'Peers',
      'Direct reports',
    ]);
    expect(allSaid(root, '.legend .num')).toEqual([
      '97 of 124',
      '88 of 124',
      '301 of 496',
      '118 of 212',
    ]);
    expect(
      Array.from(root.querySelectorAll('.legend app-tick-strip'), (strip) =>
        nameOf(strip),
      ),
    ).toEqual([
      'Self: 97 of 124 forms in',
      'Manager: 88 of 124 forms in',
      'Peers: 301 of 496 forms in',
      'Direct reports: 118 of 212 forms in',
    ]);
  });

  it('notes the cycle’s own minimum for peers and direct reports, and nothing where it has no anonymous group', () => {
    expect(said(draw().querySelector('.note'))).toBe(
      'Peers and direct reports are shown only as a group of 3 or more.',
    );
    expect(
      draw(
        anActiveView({ reportsAtRisk: { total: 0, minimum: null, items: [] } }),
      ).querySelector('.note'),
    ).toBeNull();
  });

  it('leaves the centre blank where the server gave no rate', () => {
    const dial = draw(
      anActiveView({
        completion: {
          totalCount: 0,
          submittedCount: 0,
          inProgressCount: 0,
          notStartedCount: 0,
          outstandingCount: 0,
          percentComplete: null,
        },
        byRaterGroup: [],
      }),
    ).querySelector('app-tick-dial');

    expect(dial?.querySelector('.big')).toBeNull();
    expect(nameOf(dial)).toBe('0 of 0 forms in, by rater group');
  });
});
