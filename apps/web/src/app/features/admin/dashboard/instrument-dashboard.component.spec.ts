import type { AdminHome } from '@orbit360/contract';
import { of } from 'rxjs';
import { aPage } from '../cycles/cycle.fixtures';
import { CyclesApi } from '../cycles/cycles.api';
import { aClosedView, aDraftView, aHome, anActiveView } from './home.testing';
import { InstrumentDashboardComponent } from './instrument-dashboard.component';
import { type NextAction, nextActions } from './next-actions';
import { allSaid, render, said } from './render.testing';

function draw(
  home: AdminHome = aHome(),
  actions: readonly NextAction[] = nextActions(home),
) {
  const root = render(
    InstrumentDashboardComponent,
    { home, actions, name: 'Barnaby Quillfeather' },
    [{ provide: CyclesApi, useValue: { list: () => of(aPage([])) } }],
  ).nativeElement as HTMLElement;
  return {
    root,
    title: () => said(root.querySelector('h1')),
    meta: () => allSaid(root, 'app-instrument-head .sub span'),
    actions: () => allSaid(root, 'app-instrument-head .actions .btn'),
    headings: () => allSaid(root, 'h2'),
  };
}

describe('InstrumentDashboardComponent', () => {
  afterEach(() => document.body.replaceChildren());

  describe('an active cycle', () => {
    it('titles the page with the cycle’s name as its one h1, with no greeting', () => {
      const { root, title } = draw();

      expect(title()).toBe('Year-end 360 review 2026');
      expect(root.querySelectorAll('h1')).toHaveLength(1);
      expect(said(root)).not.toContain('Good');
      expect(said(root)).not.toContain('Barnaby');
    });

    it('says where the cycle stands, when it closes, and today’s date, in the strip under the title', () => {
      expect(draw().meta()).toEqual([
        'Active, day 18 of 26',
        'Closes 4 Dec 2026, 8 days left',
        'Thursday 26 November 2026',
      ]);
    });

    it('says the cycle has ended once the end date has passed', () => {
      const home = aHome(anActiveView({ daysLeft: -2, dayOfCycle: 28 }));

      expect(draw(home).meta().slice(0, 2)).toEqual([
        'Active, ended 2 days ago',
        'Ended 4 Dec 2026',
      ]);
    });

    it('offers the way to the cycle and the chase as the primary action', () => {
      const { root, actions } = draw();

      expect(actions()).toEqual([
        'Open the cycle',
        'Copy 154 e-mail addresses',
      ]);
      expect(
        root
          .querySelector('app-instrument-head .actions a')
          ?.getAttribute('href'),
      ).toBe('/admin/cycles/0a000000-0000-4000-8000-000000000001');
      expect(
        root.querySelector('app-instrument-head .actions button.go'),
      ).not.toBeNull();
    });

    it('lays out the forms submitted, the dial by rater group, what needs you, the anonymity check, the cycles and the quick actions', () => {
      const { root, headings } = draw();

      expect(headings()).toEqual([
        'Forms submitted',
        'By rater group',
        'Needs you',
        'Anonymity check',
        'Cycles',
        'Quick actions',
      ]);
      expect(root.querySelector('app-tick-dial')).not.toBeNull();
      expect(allSaid(root, 'nav .qa .t')).toEqual([
        'New survey Sections, questions, scales',
        'Add person Account and reporting line',
      ]);
      // No icon tile, no ring, no greeting: the Luminous ornaments are left out.
      expect(
        root.querySelector('.tile, app-progress-ring, app-orbit'),
      ).toBeNull();
    });
  });

  describe('the other views', () => {
    it('names a draft with its planned dates, and offers its next action as the primary button', () => {
      const home = aHome(aDraftView());
      const { title, meta, actions, root, headings } = draw(home);

      expect(title()).toBe('Year-end 360 review 2026');
      expect(meta()).toEqual([
        'Draft',
        'Planned for 9 Nov 2026 to 4 Dec 2026',
        'Thursday 26 November 2026',
      ]);
      expect(actions()).toEqual(['Continue setting up']);
      expect(
        root.querySelector('app-instrument-head .actions .btn.go'),
      ).not.toBeNull();
      expect(said(root.querySelector('.standing'))).toBe(
        'No cycle is active. Year-end 360 review 2026 is a draft.',
      );
      expect(headings()).toEqual(['Cycles', 'Quick actions']);
    });

    it('names a closed cycle with when it closed, its responses and whether its results are released', () => {
      const { meta, actions } = draw(aHome(aClosedView()));

      expect(meta()).toEqual([
        'Closed on 26 Jun 2026',
        '801 of 956 responses',
        'Results not released',
        'Thursday 26 November 2026',
      ]);
      expect(actions()).toEqual(['Read reports', 'Export reports']);
    });

    it('titles the page "Dashboard" where there is no cycle, and says what to do first', () => {
      const home = aHome(null);
      const { title, meta, actions, root, headings } = draw(home);

      expect(title()).toBe('Dashboard');
      expect(meta()).toEqual(['Thursday 26 November 2026']);
      expect(actions()).toEqual(['Go to surveys']);
      expect(said(root.querySelector('.standing'))).toBe(
        'No cycles yet. Publish a survey before you create a cycle.',
      );
      expect(headings()).toEqual([]);
    });

    it('says that the cycle the address named is archived', () => {
      const home = aHome(anActiveView(), {
        archivedCycleNamed: 'Mid-year 360 review 2025',
      });

      expect(said(draw(home).root.querySelector('.archived'))).toBe(
        'Mid-year 360 review 2025 is archived. Showing this cycle instead.',
      );
    });
  });
});
