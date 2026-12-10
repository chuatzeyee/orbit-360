import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import type { IsoDateTime } from '@orbit360/contract';
import { words, wordsOf } from '../../reports/report-view/testing/render';
import { CYCLE, answer, refuse, results } from './testing/reports-api.stand-in';
import {
  buttons,
  CYCLES,
  FAILED,
  listed,
  open,
  page,
  ROWS,
} from './reports.page.testing';

describe('ReportsPage', () => {
  describe('with no cycle chosen', () => {
    it('has the title "Reports", says to choose a cycle, and asks for nothing about any', async () => {
      const { api, page, settle } = await open();
      answer(api.calls.cycles, CYCLES);
      await settle();

      expect(wordsOf(page(), 'h1')).toEqual(['Reports']);
      expect(words(page().querySelector('.lede'))).toBe('Choose a cycle.');
      expect(api.calls.resultsState).toHaveLength(0);
      expect(page().querySelector('.ratees')).toBeNull();
    });

    it('Luminous 9.13 offers each closed and archived cycle as a card with its state and that of its results, in the order the server gives them', async () => {
      const { api, page, settle } = await open();
      answer(api.calls.cycles, CYCLES);
      await settle();

      const cards = Array.from(page().querySelectorAll('.cycles > li'));
      expect(cards.map((card) => words(card.querySelector('h2')))).toEqual([
        'Mid-year 360 review 2026',
        'Year-end 360 review 2025',
      ]);
      expect(cards.map((card) => wordsOf(card, 'app-status'))).toEqual([
        ['Closed', 'Not computed'],
        ['Archived', 'Not computed'],
      ]);
      expect(wordsOf(page(), '.running a')).toEqual([
        'Year-end 360 review 2026 Active',
      ]);
      expect(page().querySelector('select')).toBeNull();
    });

    it('Luminous 9.13 puts the latest cycle with results first and larger', async () => {
      const { api, page, settle } = await open();
      answer(api.calls.cycles, {
        ...CYCLES,
        items: [
          CYCLES.items[1],
          {
            ...CYCLES.items[2],
            resultsStatus: 'COMPUTED',
            resultsComputedAt: '2026-01-05T01:00:00.000Z' as IsoDateTime,
            resultsReleased: true,
            assignmentCount: 4,
            submittedAssignmentCount: 3,
          },
        ],
      });
      await settle();

      const first = page().querySelector('.cycles > li') as HTMLElement;
      expect(words(first.querySelector('h2'))).toBe('Year-end 360 review 2025');
      expect(first.classList).toContain('lead');
      expect(wordsOf(first, 'app-status')).toEqual(['Archived', 'Released']);
      expect(words(first.querySelector('.cyc-meta'))).toContain(
        '3 of 4 responses',
      );
    });

    it('Luminous 9.13 says so, with its graphic, when no cycle can have reports yet', async () => {
      const { api, page, settle } = await open();
      answer(api.calls.cycles, { ...CYCLES, items: [CYCLES.items[0]] });
      await settle();

      expect(words(page().querySelector('app-empty-state'))).toBe(
        'No reports yet Close a cycle and compute its results.',
      );
    });

    it('a cycle’s name is the link that shows its reports, by the address', async () => {
      const { api, page, settle, address } = await open();
      answer(api.calls.cycles, CYCLES);
      await settle();

      (page().querySelector('.cycles h2 a') as HTMLAnchorElement).click();
      await settle();

      expect(address()).toBe('/admin/reports/c-1');
      expect(api.calls.resultsState.at(-1)?.arguments).toEqual(['c-1']);
    });

    it('says so when the cycles could not be read, and offers to try again', async () => {
      const { api, page, settle } = await open();
      refuse(api.calls.cycles, 'INTERNAL_ERROR');
      await settle();

      expect(words(page().querySelector('.chooser'))).toContain(
        'Cycles could not be loaded',
      );
      page().querySelector<HTMLButtonElement>('.chooser button')?.click();
      expect(api.calls.cycles).toHaveLength(2);
    });
  });

  describe('a cycle whose reports cannot be listed', () => {
    it('while the state is read shows the loading form and nothing else', async () => {
      const { page } = await open(`/admin/reports/${CYCLE}`);

      expect(page().querySelector('.skeleton-headline')).not.toBeNull();
      expect(page().querySelector('h1, .ratees, app-empty-state')).toBeNull();
    });

    it('an active cycle: "Reports appear when the cycle is closed." and no list request', async () => {
      const { api, page, settle } = await open(`/admin/reports/${CYCLE}`);
      answer(
        api.calls.resultsState,
        results({
          cycleStatus: 'ACTIVE',
          resultsStatus: null,
          resultsComputedAt: null,
          canRecompute: false,
        }),
      );
      await settle();

      expect(wordsOf(page(), '.state-card h2')).toEqual([
        'Reports appear when the cycle is closed.',
      ]);
      expect(wordsOf(page(), 'h1')).toEqual(['Mid-year 360 review 2026']);
      expect(page().querySelector('.state-detail')).toBeNull();
      expect(api.calls.ratees).toHaveLength(0);
      expect(page().querySelector('.ratees, button, .export-place')).toBeNull();
    });

    it('failed: says so, gives the recorded reason exactly as written, and offers "Compute again"', async () => {
      const { api, page, settle } = await open(`/admin/reports/${CYCLE}`);
      answer(api.calls.resultsState, FAILED);
      await settle();

      expect(wordsOf(page(), '.state-card h2')).toEqual([
        'The results could not be computed.',
      ]);
      expect(words(page().querySelector('.state-detail'))).toBe(
        'The peer group records a minimum of 2.',
      );
      expect(buttons(page())).toEqual(['Compute again']);
      expect(api.calls.ratees).toHaveLength(0);
      expect(page().querySelector('.ratees, .export-place')).toBeNull();
    });

    it('not computed: says so and offers the same action', async () => {
      const { api, page, settle } = await open(`/admin/reports/${CYCLE}`);
      answer(
        api.calls.resultsState,
        results({ resultsStatus: 'NOT_COMPUTED', resultsComputedAt: null }),
      );
      await settle();

      expect(wordsOf(page(), '.state-card h2')).toEqual([
        'The results have not been computed yet.',
      ]);
      expect(buttons(page())).toEqual(['Compute again']);
    });

    it('offers "Compute again" only where the server says it can be used', async () => {
      const { api, page, settle } = await open(`/admin/reports/${CYCLE}`);
      answer(
        api.calls.resultsState,
        results({
          cycleStatus: 'ARCHIVED',
          resultsStatus: 'FAILED',
          resultsComputedAt: null,
          canRecompute: false,
        }),
      );
      await settle();

      expect(buttons(page())).toEqual([]);
    });

    it('being computed for the first time: says so, lists nothing, offers nothing', async () => {
      const { api, page, settle } = await open(`/admin/reports/${CYCLE}`);
      answer(
        api.calls.resultsState,
        results({
          resultsStatus: 'COMPUTING',
          resultsComputedAt: null,
          canRecompute: false,
        }),
      );
      await settle();

      expect(wordsOf(page(), '.state-card h2')).toEqual([
        'The results are being computed.',
      ]);
      expect(words(page().querySelector('.progress'))).toBe(
        'The reports appear here when they are ready.',
      );
      expect(page().querySelector('.ratees, button, .export-place')).toBeNull();
    });

    it('a failed load says that the reports could not be loaded, with "Try again" and the request identifier, and is not the empty state', async () => {
      const { api, page, settle } = await open(`/admin/reports/${CYCLE}`);
      refuse(api.calls.resultsState, 'INTERNAL_ERROR');
      await settle();

      expect(wordsOf(page(), 'h1')).toEqual([
        'The reports could not be loaded.',
      ]);
      expect(words(page().querySelector('.lede'))).toBe(
        'Try again. If it keeps happening, quote this reference: req-7.',
      );
      expect(buttons(page())).toEqual(['Try again']);
      expect(
        page().querySelector('app-empty-state, .skeleton-headline'),
      ).toBeNull();

      page().querySelector('button')?.click();
      expect(api.calls.resultsState).toHaveLength(2);
    });

    it('a cycle that does not exist: says so, and the breadcrumbs are the way on', async () => {
      const { api, page, settle } = await open(`/admin/reports/${CYCLE}`);
      refuse(api.calls.resultsState, 'REPORT_NOT_FOUND');
      await settle();

      expect(wordsOf(page(), 'h1')).toEqual(['This cycle could not be found.']);
      expect(buttons(page())).toEqual([]);
    });
  });

  describe('the list of a cycle’s reports', () => {
    it('opens with the cycle’s name, the number of reports, when the results were computed and whether they are released', async () => {
      const { page } = await listed();

      expect(wordsOf(page(), 'h1')).toEqual(['Mid-year 360 review 2026']);
      expect(wordsOf(page(), '.meta-row > span')).toEqual([
        '124 reports',
        'Computed 26 Jun 2026, 14:32',
        'Not released',
      ]);
      expect(TestBed.inject(Title).getTitle()).toBe(
        'Reports: Mid-year 360 review 2026 | Orbit 360',
      );
    });

    it('says so when the results are released', async () => {
      const view = await open(`/admin/reports/${CYCLE}`);
      answer(view.api.calls.resultsState, results({ resultsReleased: true }));
      answer(view.api.calls.ratees, page());
      await view.settle();

      expect(words(view.page().querySelector('.meta-row .release'))).toBe(
        'Released to reviewees and managers',
      );
      expect(wordsOf(view.page(), '.pills app-status')).toEqual([
        'Closed',
        'Released',
      ]);
    });

    it('says above the title which cycle the page belongs to, its state and that of its results as pills, and the way back to Reports', async () => {
      const { page } = await listed();

      expect(
        wordsOf(page(), 'nav[aria-label="Breadcrumb"] li:not(.sep)'),
      ).toEqual(['Reports', 'Mid-year 360 review 2026']);
      expect(wordsOf(page(), '.pills app-status')).toEqual(['Closed', 'Ready']);
      expect(
        page().querySelector('.pills app-status svg use')?.getAttribute('href'),
      ).toBe('#i-closed');
      expect(page().querySelector('select:not(.order select)')).toBeNull();
    });

    it('Luminous 9.14 sums the cycle up: reports, forms submitted where the list of cycles has them, and answers left out', async () => {
      const view = await open(`/admin/reports/${CYCLE}`);
      answer(view.api.calls.cycles, {
        ...CYCLES,
        items: [
          {
            ...CYCLES.items[1],
            assignmentCount: 40,
            submittedAssignmentCount: 30,
          },
        ],
      });
      answer(view.api.calls.resultsState, results());
      answer(view.api.calls.ratees, page());
      await view.settle();

      expect(
        Array.from(
          view.page().querySelectorAll('.kpis app-stat-tile'),
          (tile) => words(tile),
        ),
      ).toEqual([
        'Reports 124 1 per reviewee',
        'Responses 30 of 40 75% submitted',
        'Answers left out 0 Every answer valid',
      ]);
    });

    it('lists each reviewee with the Division, responses out of those assigned and the groups not shown, named without a number', async () => {
      const { page } = await listed();

      expect(
        Array.from(page().querySelectorAll('.ratees > li'), (line) => [
          words(line.querySelector('.name')),
          words(line.querySelector('.who-sub')),
          words(line.querySelector('.responses')),
          words(line.querySelector('.groups .vh')),
          words(line.querySelector('.groups .chips')),
        ]),
      ).toEqual([
        [
          'Aisha Rahman',
          'HRD',
          '8 of 9',
          'Peers not shown.',
          'Not shown Peers',
        ],
        [
          'Devi Nair',
          'HRD',
          '5 of 5',
          'Every group shown.',
          'Every group shown',
        ],
        [
          'Hao Zhang',
          'Deactivated',
          '0 of 4',
          'Peers and direct reports not shown.',
          'Not shown Peers Direct reports',
        ],
      ]);
    });

    it('makes the name the way to open the report, in words for assistive technology', async () => {
      const { page } = await listed();
      const link = page().querySelector('.ratees a') as HTMLAnchorElement;

      expect(link.getAttribute('href')).toBe('/admin/reports/c-1/u-aisha');
      expect(link.getAttribute('aria-label')).toBe(
        'Open report for Aisha Rahman',
      );
    });

    it('has no average column and offers no order by anything derived from an answer', async () => {
      const { page } = await listed();

      expect(words(page().querySelector('.ratees'))).not.toMatch(
        /average|rating|score|\d\.\d/i,
      );
      expect(wordsOf(page(), '.order option')).toEqual([
        'Name, A to Z',
        'Name, Z to A',
        'Most complete first',
        'Least complete first',
      ]);
    });

    it('says how many are shown of how many, and offers the next page', async () => {
      const { page, settle, address } = await listed();

      expect(words(page().querySelector('.tbl-count'))).toBe(
        'Showing 3 of 124, by name',
      );
      expect(words(page().querySelector('.tbl-page'))).toBe('Page 1 of 3');

      page().querySelector<HTMLButtonElement>('.tbl-pages button')?.click();
      await settle();

      expect(address()).toBe('/admin/reports/c-1?page=2');
    });

    it('section 8: says how many stored answers were left out, where any were', async () => {
      const view = await open(`/admin/reports/${CYCLE}`);
      answer(view.api.calls.resultsState, results({ excludedAnswerCount: 3 }));
      answer(view.api.calls.ratees, page());
      await view.settle();

      expect(words(view.page().querySelector('.left-out'))).toBe(
        'Invalid answers, not counted',
      );
    });

    it('section 8: says nothing of stored answers left out where none were', async () => {
      expect((await listed()).page().querySelector('.left-out')).toBeNull();
    });

    it('gives the cycle’s export its place while the results are computed', async () => {
      const { page, redraw } = await listed();

      expect(page().querySelectorAll('.export-place')).toHaveLength(1);
      // The control, for every reviewee of the cycle.
      expect(
        words(
          page().querySelector('app-export-control.export-place .split-main'),
        ),
      ).toBe('Export as CSV or XLSX');
      // the list keeps the two table formats, and offers no PDF.
      (
        page().querySelector(
          'app-export-control.export-place .split-more',
        ) as HTMLButtonElement
      ).click();
      redraw();
      expect(
        Array.from(
          page().querySelectorAll('app-export-control [role="menuitem"]'),
          (item) => words(item),
        ),
      ).toEqual(['CSV file', 'XLSX workbook']);
    });

    it('gives no export place to anyone who is not an administrator', async () => {
      const { page } = await listed(`/admin/reports/${CYCLE}`, 'MANAGER');

      expect(page().querySelector('.export-place')).toBeNull();
    });
  });

  describe('the address drives the page', () => {
    it('a pasted address shows the cycle, the page, the search and the order it names', async () => {
      const view = await open(
        `/admin/reports/${CYCLE}?page=2&search=tan&sort=completion&direction=desc`,
      );
      answer(view.api.calls.cycles, CYCLES);
      answer(view.api.calls.resultsState, results());
      await view.settle();

      expect(view.api.calls.ratees[0].arguments).toEqual([
        CYCLE,
        { page: 2, search: 'tan', sort: 'completion', direction: 'desc' },
      ]);
      answer(view.api.calls.ratees, page(ROWS, { page: 2 }));
      await view.settle();

      const page2 = view.page();
      expect(
        (page2.querySelector('input[type="search"]') as HTMLInputElement).value,
      ).toBe('tan');
      expect(
        (page2.querySelector('.order select') as HTMLSelectElement).value,
      ).toBe('completion:desc');
      expect(words(page2.querySelector('.tbl-count'))).toBe(
        'Showing 3 of 124, most complete first',
      );
      expect(words(page2.querySelector('.tbl-page'))).toBe('Page 2 of 3');
    });

    it('Back shows the cycle the address names again', async () => {
      const view = await listed();
      await view.harness.navigateByUrl('/admin/reports/c-0');
      answer(
        view.api.calls.resultsState,
        results({ cycleName: 'Year-end 360 review 2025' }),
      );
      answer(view.api.calls.ratees, page());
      await view.settle();
      expect(wordsOf(view.page(), 'h1')[0]).toContain(
        'Year-end 360 review 2025',
      );

      await view.harness.navigateByUrl(`/admin/reports/${CYCLE}`);
      answer(view.api.calls.resultsState, results());
      answer(view.api.calls.ratees, page());
      await view.settle();

      expect(wordsOf(view.page(), 'h1')[0]).toContain(
        'Mid-year 360 review 2026',
      );
      expect(view.api.calls.resultsState.at(-1)?.arguments).toEqual([CYCLE]);
    });

    it('a search goes into the address, from the first page', async () => {
      const view = await listed(`/admin/reports/${CYCLE}?page=2`);
      const field = view
        .page()
        .querySelector('input[type="search"]') as HTMLInputElement;

      field.value = '  tan ';
      (view.page().querySelector('form') as HTMLFormElement).dispatchEvent(
        new Event('submit', { cancelable: true }),
      );
      await view.settle();

      expect(view.address()).toBe('/admin/reports/c-1?search=tan');
    });

    it('a change of order goes into the address, from the first page', async () => {
      const view = await listed(`/admin/reports/${CYCLE}?page=2`);
      const order = view
        .page()
        .querySelector('.order select') as HTMLSelectElement;

      order.value = 'completion:asc';
      order.dispatchEvent(new Event('change'));
      await view.settle();

      expect(view.address()).toBe(
        '/admin/reports/c-1?sort=completion&direction=asc',
      );
    });

    it('an address the page cannot read is corrected to what it shows', async () => {
      const view = await open(`/admin/reports/${CYCLE}?page=zero&sort=average`);
      await view.settle();

      expect(view.address()).toBe('/admin/reports/c-1');
    });

    it('a search that matches nobody says so in the words of an empty search, not with an empty table', async () => {
      const view = await open(`/admin/reports/${CYCLE}?search=zz`);
      answer(view.api.calls.resultsState, results());
      answer(view.api.calls.ratees, page([], { total: 0 }));
      await view.settle();

      expect(words(view.page().querySelector('app-empty-state'))).toBe(
        'No reviewees match “zz” Check the spelling. Clear search',
      );
      expect(view.page().querySelector('.ratees')).toBeNull();

      view
        .page()
        .querySelector<HTMLButtonElement>('app-empty-state button')
        ?.click();
      await view.settle();
      expect(view.address()).toBe('/admin/reports/c-1');
    });

    it('a list that could not be loaded says so with "Try again" and the request identifier, never the words of an empty list', async () => {
      const view = await open(`/admin/reports/${CYCLE}`);
      answer(view.api.calls.resultsState, results());
      refuse(view.api.calls.ratees, 'INTERNAL_ERROR');
      await view.settle();

      const alert = view.page().querySelector('[role="alert"]');
      expect(words(alert)).toBe(
        'The reports could not be loaded. Try again. If it keeps happening, quote this reference: req-7. Try again',
      );
      expect(view.page().querySelector('app-empty-state, .ratees')).toBeNull();
    });
  });

  describe('compute again', () => {
    // The page is opened first, then the clock is held: the store's timers are the
    // spec's to move, and the router's own work is already done.
    const holdTheClock = () =>
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });

    afterEach(() => vi.useRealTimers());

    it('from failed: the page says that the results are being computed, then lists the reports when they are ready', async () => {
      const view = await open(`/admin/reports/${CYCLE}`);
      holdTheClock();
      answer(view.api.calls.resultsState, FAILED);
      view.redraw();

      view.page().querySelector('button')?.click();
      answer(
        view.api.calls.computeAgain,
        results({
          resultsStatus: 'COMPUTING',
          resultsComputedAt: null,
          canRecompute: false,
        }),
      );
      view.redraw();

      expect(wordsOf(view.page(), '.state-card h2')).toEqual([
        'The results are being computed.',
      ]);
      expect(words(view.page().querySelector('.vh[role="status"]'))).toBe(
        'The results are being computed.',
      );
      expect(document.activeElement).toBe(
        view.page().querySelector('.progress'),
      );

      vi.advanceTimersByTime(2_000);
      answer(view.api.calls.resultsState, results());
      answer(view.api.calls.ratees, page());
      view.redraw();

      expect(view.page().querySelectorAll('.ratees > li')).toHaveLength(3);
      expect(words(view.page().querySelector('.vh[role="status"]'))).toBe(
        'Results computed',
      );
    });

    it('while results are computed again: the earlier list under a notice, and no place for the export', async () => {
      const view = await listed();
      holdTheClock();

      const again = Array.from(view.page().querySelectorAll('button')).find(
        (button) => words(button) === 'Compute again',
      );
      again?.click();
      answer(
        view.api.calls.computeAgain,
        results({ resultsStatus: 'COMPUTING', canRecompute: false }),
      );
      view.redraw();

      expect(words(view.page().querySelector('.progress'))).toBe(
        'Computing the results again. These reports show the earlier results.',
      );
      expect(view.page().querySelectorAll('.ratees > li')).toHaveLength(3);
      expect(view.page().querySelector('.export-place')).toBeNull();
      expect(buttons(view.page())).not.toContain('Compute again');
    });

    it('after a recomputation failed: the earlier list under a caution with the reason, and "Compute again"', async () => {
      const view = await open(`/admin/reports/${CYCLE}`);
      holdTheClock();
      answer(
        view.api.calls.resultsState,
        results({ resultsFailureReason: 'interrupted by restart' }),
      );
      answer(view.api.calls.ratees, page());
      view.redraw();

      expect(words(view.page().querySelector('.alert.caution'))).toBe(
        'Computing again failed: interrupted by restart. The earlier results are shown.',
      );
      expect(view.page().querySelectorAll('.ratees > li')).toHaveLength(3);
      expect(buttons(view.page())).toContain('Compute again');
    });

    it('a refusal to compute again is worded by its code, beside the button', async () => {
      const view = await open(`/admin/reports/${CYCLE}`);
      holdTheClock();
      answer(view.api.calls.resultsState, FAILED);
      view.redraw();

      view.page().querySelector('button')?.click();
      refuse(view.api.calls.computeAgain, 'RATE_LIMITED', {
        retryAfterSeconds: 42,
      });
      view.redraw();

      expect(words(view.page().querySelector('[role="alert"]'))).toBe(
        'Too many requests. Try again in 42 seconds.',
      );
      expect(buttons(view.page())).toEqual(['Compute again']);
    });

    it('a check that fails keeps the page and says that it is checking again; after five it offers "Check again"', async () => {
      const view = await open(`/admin/reports/${CYCLE}`);
      holdTheClock();
      answer(
        view.api.calls.resultsState,
        results({
          resultsStatus: 'COMPUTING',
          resultsComputedAt: null,
          canRecompute: false,
        }),
      );
      view.redraw();

      vi.advanceTimersByTime(2_000);
      refuse(view.api.calls.resultsState, null);
      view.redraw();

      expect(wordsOf(view.page(), '.state-card h2')).toEqual([
        'The results are being computed.',
      ]);
      expect(words(view.page().querySelector('.progress'))).toContain(
        'The progress could not be checked. Checking again.',
      );

      for (let failure = 1; failure < 5; failure += 1) {
        vi.advanceTimersByTime(5_000);
        refuse(view.api.calls.resultsState, null);
      }
      view.redraw();

      expect(buttons(view.page())).toEqual(['Check again']);
    });
  });
});
