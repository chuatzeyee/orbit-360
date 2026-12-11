import { signal } from '@angular/core';
import type { AdminHome, SignedInPerson } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { SessionService } from '../../../core/auth/session.service';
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

    it('says that Orbit could not be reached when no answer arrived', () => {
      const { root, fail } = open();

      fail(new NoAnswer());

      expect(allSaid(root, '[role="alert"] p')[1]).toBe(
        'Orbit could not be reached. Check your connection and try again.',
      );
    });

  });

  describe('the composition', () => {
    it('draws the one composition from the answer, under the cycle’s name as the page’s heading', () => {
      const { root, answer } = open();

      answer(aHome());

      expect(root.querySelectorAll('app-instrument-dashboard')).toHaveLength(1);
      expect(said(root.querySelector('h1'))).toBe('Year-end 360 review 2026');
    });

    it('draws none of it while loading, or where the cycle is not found', () => {
      const { root, fail } = open(YEAR_END);

      expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(root.querySelector('app-instrument-dashboard')).toBeNull();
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
