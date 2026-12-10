import { KeyFiguresComponent } from './key-figures.component';
import { anActiveView } from './home.testing';
import { allSaid, render } from './render.testing';

function draw(view = anActiveView()) {
  return render(KeyFiguresComponent, { view }).nativeElement as HTMLElement;
}

describe('KeyFiguresComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('shows the responses submitted, the reviewees below the minimum and the days left, as the server sent them', () => {
    const root = draw(
      anActiveView({
        reportsAtRisk: { total: 11, minimum: 3, items: [] },
      }),
    );

    expect(allSaid(root, 'app-stat-tile .overline')).toEqual([
      'Submitted',
      'Below the minimum',
      'Time left',
    ]);
    expect(allSaid(root, 'app-stat-tile .fig')).toEqual([
      '604 of 956',
      '11 reviewees',
      '8 days',
    ]);
    expect(allSaid(root, 'app-stat-tile .st-foot')).toEqual([
      '125 in progress, 227 not started',
      'Peers or direct reports under 3',
      'Day 18 of 26, ends 4 Dec 2026',
    ]);
  });

  it('once the end date has passed, counts the days since and says the cycle is still active', () => {
    const root = draw(
      anActiveView({ daysLeft: -3, dayOfCycle: 29, timeGonePercent: 100 }),
    );

    expect(allSaid(root, 'app-stat-tile .fig')[2]).toBe('3 days past the end');
    expect(allSaid(root, 'app-stat-tile .st-foot')[2]).toBe(
      'Ended 4 Dec 2026, still active',
    );
  });

  it('says where no anonymous group is asked', () => {
    const root = draw(
      anActiveView({ reportsAtRisk: { total: 0, minimum: null, items: [] } }),
    );

    expect(allSaid(root, 'app-stat-tile .st-foot')[1]).toBe(
      'No anonymous groups',
    );
  });
});
