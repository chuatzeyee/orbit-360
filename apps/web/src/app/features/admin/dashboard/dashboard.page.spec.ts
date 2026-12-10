import { signal } from '@angular/core';
import type { AdminHome, SignedInPerson } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { SessionService } from '../../../core/auth/session.service';
import { LOOK_KEY } from '../../../core/theme/look.service';
import { aPerson } from '../../../core/auth/session.testing';
import { AdminHomeApi } from './admin-home.api';
import { DashboardPage } from './dashboard.page';
import {
  NEXT_YEAR,
  YEAR_END,
  aClosedView,
  aDraftView,
  aHome,
  anActiveView,
  everythingIn,
} from './home.testing';
import { allSaid, render, said } from './render.testing';

function open(
  cycle?: string,
  person: SignedInPerson | null = aPerson({
    displayName: 'Barnaby Quillfeather',
    role: 'HR_ADMIN',
  }),
) {
  const reads: { cycleId?: string; answer: Subject<AdminHome> }[] = [];
  const api = {
    home: (cycleId?: string) => {
      const answer = new Subject<AdminHome>();
      reads.push({ cycleId, answer });
      return answer;
    },
  };
  const fixture = render(DashboardPage, cycle === undefined ? {} : { cycle }, [
    { provide: AdminHomeApi, useValue: api },
    { provide: SessionService, useValue: { person: signal(person) } },
  ]);
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    reads,
    heading: () => said(root.querySelector('h1')),
    /** The headline of the rule, which follows the greeting in the hero. */
    headline: () => said(root.querySelector('.statement')),
    answer(home: AdminHome) {
      reads.at(-1)?.answer.next(home);
      fixture.detectChanges();
    },
    fail(error: unknown) {
      reads.at(-1)?.answer.error(error);
      fixture.detectChanges();
    },
  };
}

const broken = new ApiFailure(
  500,
  'INTERNAL_ERROR',
  'Broken.',
  undefined,
  'req-42',
);

describe('DashboardPage', () => {
  afterEach(() => {
    document.body.replaceChildren();
    localStorage.removeItem(LOOK_KEY);
    document.documentElement.removeAttribute('data-look');
    vi.useRealTimers();
  });

  describe('while the figures are being read', () => {
    it('shows its loading state under its own heading, in a region reported as busy', () => {
      const { root, heading } = open();

      expect(heading()).toBe('Dashboard');
      expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    });

    it('shows no figure, and no nought in place of one', () => {
      const { root } = open();

      expect(said(root)).not.toMatch(/\d/);
      expect(root.querySelector('table, .meter, app-chase')).toBeNull();
    });
  });

  describe('an active cycle', () => {
    it('opens with the headline, the cycle’s name, its day, and the pace in both figures', () => {
      const { root, headline, answer } = open();

      answer(aHome());

      expect(headline()).toBe(
        'Eight days left, and 604 of 956 responses are in.',
      );
      expect(said(root.querySelector('app-switch-cycle .side'))).toBe(
        'Year-end 360 review 2026',
      );
      expect(said(root.querySelector('app-switch-cycle app-status'))).toBe(
        'Active, day 18 of 26',
      );
      // The pace is drawn, not said: a pill and two bars, with no counts of people.
      expect(root.querySelector('.lede')).toBeNull();
      expect(
        said(root.querySelector('app-home-hero app-pace-gauge .pill')),
      ).toBe('A little behind');
    });

    it('draws the pace in the hero as two bars, responses in and time gone, and says what they draw in words', () => {
      const { root, answer } = open();

      answer(aHome());

      const bars = root.querySelector<HTMLElement>(
        'app-home-hero app-pace-gauge .bars',
      );
      expect(bars?.getAttribute('role')).toBe('img');
      expect(bars?.getAttribute('aria-label')).toBe(
        '604 of 956 responses in, 63%. 69% of the time gone.',
      );
      expect(allSaid(bars as Element, 'b')).toEqual(['63%', '69%']);
    });

    it('shows the table by rater group, the anonymity check, the reviewer split and the people who have not started, each under its heading', () => {
      const { root, answer } = open();

      answer(aHome());

      expect(allSaid(root, 'h2')).toEqual([
        '154 people still owe feedback',
        'Outstanding by rater group',
        'Anonymity check',
        'Not started',
        '412 reviewers',
        'Cycles',
      ]);
      expect(root.querySelector('app-rater-group-table table')).not.toBeNull();
      expect(
        root.querySelectorAll('app-not-started-table tbody tr'),
      ).toHaveLength(6);
      expect(said(root)).toContain('58 of 412 reviewers have not started.');
    });

    it('greets the administrator by name, by the hour in product time when the figures were read', () => {
      const { heading, answer } = open();

      answer(aHome());

      expect(heading()).toBe('Good morning, Barnaby Quillfeather');
    });

    it('lays the page out as the hero, the key figures, then rows of cards of equal height', () => {
      const { root, answer } = open();

      answer(aHome());

      const hero = root.querySelector('app-home-hero');
      expect(hero?.querySelector('app-switch-cycle')).not.toBeNull();
      expect(hero?.querySelector('app-chase')).not.toBeNull();
      expect(hero?.querySelector('.btn.go')).not.toBeNull();
      expect(root.querySelectorAll('.btn.go')).toHaveLength(1);
      expect(
        root.querySelectorAll('app-key-figures app-stat-tile'),
      ).toHaveLength(3);
      expect(root.querySelectorAll('.split')).toHaveLength(2);
      expect(root.querySelector('app-situation')).toBeNull();
      expect(root.querySelector('app-cycles-glance')).not.toBeNull();
      expect(root.querySelector('app-quick-actions')).not.toBeNull();
    });

    it('once the end date has passed it says so, how many days ago, and still shows the cycle as active', () => {
      const { root, headline, answer } = open();

      answer(
        aHome(
          anActiveView({ daysLeft: -3, dayOfCycle: 29, timeGonePercent: 100 }),
        ),
      );

      expect(headline()).toBe(
        'The end date has passed, and 604 of 956 responses are in.',
      );
      expect(said(root.querySelector('app-switch-cycle app-status'))).toBe(
        'Active, ended 3 days ago',
      );
      expect(said(root.querySelector('app-key-figures'))).toContain(
        'Ended 4 Dec 2026',
      );
    });

    it('with every response in: "All 956 responses are in.", 100%, nobody owing and no control for copying', () => {
      const { root, headline, answer } = open();

      answer(aHome(everythingIn()));

      expect(headline()).toBe('All 956 responses are in.');
      expect(said(root.querySelector('app-pace-gauge'))).toContain('100%');
      expect(said(root.querySelector('app-chase h2'))).toBe(
        'Nobody owes feedback',
      );
      expect(root.querySelector('app-chase button')).toBeNull();
    });

    it('shows the same days and dates whatever the clock and the time zone of the device', () => {
      const baseline = open();
      baseline.answer(aHome());
      const before = said(baseline.root);
      document.body.replaceChildren();
      const zone = process.env['TZ'];

      try {
        // Sixteen hours behind product time, and years away from the day the figures were read.
        process.env['TZ'] = 'America/Los_Angeles';
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2031-03-04T05:06:07.000Z'));
        const elsewhere = open();
        elsewhere.answer(aHome());

        expect(said(elsewhere.root)).toBe(before);
      } finally {
        process.env['TZ'] = zone;
      }
    });
  });

  describe('the cycle in the address', () => {
    it('with no cycle named, asks the server to choose', () => {
      expect(open().reads.map(({ cycleId }) => cycleId)).toEqual([undefined]);
    });

    it('with a cycle named in the address, asks for that cycle, so a reload shows it again', () => {
      expect(open(YEAR_END).reads.map(({ cycleId }) => cycleId)).toEqual([
        YEAR_END,
      ]);
    });

    it('when the address names another cycle, reads again for it', () => {
      const { fixture, reads, heading, answer } = open(YEAR_END);
      answer(aHome());

      fixture.componentRef.setInput('cycle', NEXT_YEAR);
      fixture.detectChanges();

      expect(reads.map(({ cycleId }) => cycleId)).toEqual([
        YEAR_END,
        NEXT_YEAR,
      ]);
      expect(heading()).toBe('Dashboard');
    });

    it('says that the cycle named is archived, and shows the cycle chosen in its place', () => {
      const { root, headline, answer } = open(NEXT_YEAR);

      answer(aHome(anActiveView(), { archivedCycleNamed: 'Pilot 360, 2025' }));

      expect(headline()).toContain('604 of 956');
      expect(said(root.querySelector('.archived'))).toBe(
        'Pilot 360, 2025 is archived. Showing this cycle instead.',
      );
    });

    it('a cycle the product does not have is the not-found state, with the way back to the dashboard', () => {
      const { root, heading, fail } = open(YEAR_END);

      fail(
        new ApiFailure(404, 'NOT_FOUND', 'No such cycle.', undefined, 'req-1'),
      );

      expect(heading()).toBe('Dashboard');
      expect(said(root)).toContain('Cycle not found');
      expect(root.querySelector('a.btn')?.getAttribute('href')).toBe('/admin');
      expect(root.querySelector('[role="alert"]')).toBeNull();
    });
  });

  describe('no active cycle in view', () => {
    it('no cycle and no version on offer: the steps to a first cycle, the survey next, and no table, meter or figure of a cycle', () => {
      const { root, heading, answer } = open();

      answer(aHome(null));

      expect(heading()).toBe('Good morning, Barnaby Quillfeather');
      const guide = root.querySelector('app-get-started') as HTMLElement;
      expect(said(guide.querySelector('.note'))).toBe('No cycles yet.');
      expect(allSaid(guide, '.st')).toEqual(['Step 1', 'Step 2', 'Step 3']);
      // Only the next step leads anywhere.
      const ways = Array.from(guide.querySelectorAll('.btn'), (a) => [
        said(a),
        a.getAttribute('href'),
      ]);
      expect(ways).toEqual([['Go to surveys', '/admin/surveys']]);
      expect(
        root.querySelector('table, .meter, app-chase, app-situation'),
      ).toBeNull();
      expect(
        root.querySelector(
          'app-key-figures, .split, app-home-hero, app-cycles-glance, app-quick-actions',
        ),
      ).toBeNull();
    });

    it('no cycle, with a version on offer: the survey is done and creating a cycle is next', () => {
      const { root, answer } = open();

      answer(aHome(null, { surveyVersionOnOffer: true }));

      const guide = root.querySelector('app-get-started') as HTMLElement;
      expect(allSaid(guide, '.st')).toEqual(['Step 1', 'Step 2', 'Step 3']);
      const ways = Array.from(guide.querySelectorAll('.btn'), (a) => [
        said(a),
        a.getAttribute('href'),
      ]);
      expect(ways).toEqual([['Create cycle', '/admin/cycles/new']]);
    });

    it('a draft in view: its headline, its state in words, and no figures', () => {
      const { root, headline, answer } = open();

      answer(aHome(aDraftView()));

      expect(headline()).toBe(
        'No cycle is active. Year-end 360 review 2026 is a draft.',
      );
      expect(said(root.querySelector('app-switch-cycle app-status'))).toBe(
        'Draft',
      );
      expect(root.querySelector('table, .meter, app-chase')).toBeNull();
    });

    it('a closed cycle in view: the sentence with its two counts, and no result', () => {
      const { root, headline, answer } = open();

      answer(aHome(aClosedView()));

      expect(headline()).toBe(
        'Mid-year 360 review 2026 closed on 26 Jun 2026 with 801 of 956 responses.',
      );
      expect(root.querySelector('table, .meter, app-chase')).toBeNull();
    });

    it('the only cycles are archived: "No cycle is active."', () => {
      const { root, answer } = open();

      answer(
        aHome(null, {
          cycleCounts: {
            draftCount: 0,
            activeCount: 0,
            closedCount: 0,
            archivedCount: 3,
          },
        }),
      );

      expect(said(root.querySelector('app-get-started .note'))).toBe(
        'No cycle is active.',
      );
      expect(said(root.querySelector('app-get-started h2'))).toBe(
        'Start a new cycle',
      );
    });

    it('a draft leads on to the cycle’s own page, which is built', () => {
      const { root, answer } = open();
      const draft = aDraftView();

      answer(aHome(draft));

      const way = root.querySelector('app-other-states a');
      expect(way?.textContent?.trim()).toBe('Continue setting up');
      expect(way?.getAttribute('href')).toBe(`/admin/cycles/${draft.cycle.id}`);
    });

    it('draws no next action whose page is not built', () => {
      const { root, answer } = open();

      // An active cycle calls for three; only closing has its page in this build.
      answer(aHome());

      const drawn = Array.from(root.querySelectorAll('a'), (link) =>
        link.textContent?.trim(),
      );
      expect(drawn).toContain('Close cycle');
      expect(drawn).not.toContain('Change end date');
      expect(drawn.some((words) => words?.startsWith('See all'))).toBe(false);
      expect(root.querySelector('[aria-disabled]')).toBeNull();
    });
  });

  describe('when the figures cannot be read', () => {
    it('says what happened, shows the request identifier of an unexpected failure, and offers to try again', () => {
      const { root, heading, fail } = open();

      fail(broken);

      expect(heading()).toBe('Dashboard');
      expect(allSaid(root, '[role="alert"] p')).toEqual([
        'The dashboard could not be loaded.',
        'Try again. If it keeps happening, quote this reference: req-42.',
      ]);
      expect(said(root.querySelector('button'))).toBe('Try again');
    });

    it('shows no figure as nought in place of one that is unknown', () => {
      const { root, fail } = open();

      fail(broken);

      expect(said(root).replace('req-42', '')).not.toMatch(/\d/);
      expect(root.querySelector('table, .meter')).toBeNull();
    });

    it('says that Orbit 360 could not be reached when no answer arrived', () => {
      const { root, fail } = open();

      fail(new NoAnswer());

      expect(allSaid(root, '[role="alert"] p')[1]).toBe(
        'Orbit 360 could not be reached. Check your connection and try again.',
      );
    });

    it('"Try again" reads once more and shows what then arrives', () => {
      const { root, reads, headline, fail, answer, fixture } = open(YEAR_END);
      fail(broken);

      root.querySelector('button')?.click();
      fixture.detectChanges();

      expect(reads.map(({ cycleId }) => cycleId)).toEqual([YEAR_END, YEAR_END]);
      expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();

      answer(aHome());
      expect(headline()).toContain('604 of 956');
    });
  });

  describe('the looks', () => {
    it('draws the Instrument composition when that look is chosen, and none of the Luminous one', () => {
      localStorage.setItem(LOOK_KEY, 'instrument');
      const { root, answer } = open();

      answer(aHome());

      expect(root.querySelector('app-instrument-dashboard')).not.toBeNull();
      expect(said(root.querySelector('h1'))).toBe('Year-end 360 review 2026');
      expect(
        root.querySelector('app-home-hero, app-key-figures, app-cycles-glance'),
      ).toBeNull();
    });

    it('draws the Instrument composition for Instrument x Luminous too: the hybrid differs by tokens alone', () => {
      localStorage.setItem(LOOK_KEY, 'instrument-luminous');
      const { root, answer } = open();

      answer(aHome());

      expect(root.querySelector('app-instrument-dashboard')).not.toBeNull();
      expect(root.querySelector('app-home-hero')).toBeNull();
    });

    it('draws the Luminous composition otherwise, and none of the Instrument one', () => {
      const { root, answer } = open();

      answer(aHome());

      expect(root.querySelector('app-home-hero')).not.toBeNull();
      expect(root.querySelector('app-instrument-dashboard')).toBeNull();
    });

    it('shares the loading, not found and failed states between the looks', () => {
      localStorage.setItem(LOOK_KEY, 'instrument');
      const { root, fail } = open(YEAR_END);

      expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
      fail(
        new ApiFailure(404, 'NOT_FOUND', 'No such cycle.', undefined, 'req-1'),
      );

      expect(said(root.querySelector('app-empty-state'))).toContain(
        'Cycle not found',
      );
      expect(root.querySelector('app-instrument-dashboard')).toBeNull();
    });
  });
});
