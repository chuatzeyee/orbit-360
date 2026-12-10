import type { ActiveCycleHome } from '@orbit360/contract';
import { anActiveView, everythingIn } from './home.testing';
import { InstrumentNeedsYouComponent } from './instrument-needs-you.component';
import type { NextAction } from './next-actions';
import { allSaid, render, said } from './render.testing';

const ACTIONS: readonly NextAction[] = [
  {
    page: 'CHANGE_END_DATE',
    label: 'Change end date',
    link: ['/admin/cycles', 'c-1'],
    query: { action: 'change-end-date' },
  },
  {
    page: 'CLOSE_CYCLE',
    label: 'Close cycle',
    link: ['/admin/cycles', 'c-1'],
    query: { action: 'close' },
  },
];

function draw(
  view: ActiveCycleHome = anActiveView(),
  actions: readonly NextAction[] = ACTIONS,
) {
  return render(InstrumentNeedsYouComponent, { view, actions })
    .nativeElement as HTMLElement;
}

describe('InstrumentNeedsYouComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('heads the panel "Needs you", most urgent first', () => {
    const root = draw();

    expect(said(root.querySelector('h2'))).toBe('Needs you');
    expect(said(root.querySelector('header p'))).toBe('Most urgent first');
  });

  it('opens with how many people still owe feedback and how many have not started', () => {
    const first = draw().querySelector('.list li');

    expect(said(first)).toBe(
      '154 people still owe feedback 58 of 412 reviewers have not started.',
    );
  });

  it('says nobody owes feedback where every response is in', () => {
    expect(said(draw(everythingIn(), []).querySelector('.list li'))).toBe(
      'Nobody owes feedback',
    );
  });

  it('adds the responses that cannot be submitted because their reviewers are deactivated', () => {
    const first = draw(
      anActiveView({ deactivatedOutstandingCount: 2 }),
    ).querySelector('.list li');

    expect(said(first)).toContain(
      '2 outstanding responses cannot be submitted. Their reviewers are deactivated.',
    );
  });

  it('lists each next action in its order as a quiet button that leads to its page', () => {
    const root = draw();
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a.btn'));

    expect(allSaid(root, 'a.btn')).toEqual(['Change end date', 'Close cycle']);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/admin/cycles/c-1?action=change-end-date',
      '/admin/cycles/c-1?action=close',
    ]);
    expect(links.every((link) => link.classList.contains('quiet'))).toBe(true);
  });
});
