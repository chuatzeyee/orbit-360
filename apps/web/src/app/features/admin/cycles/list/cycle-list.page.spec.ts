import type { IsoDateTime } from '@orbit360/contract';
import { type Observable, Subject, of, throwError } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import {
  OTHER_CYCLE,
  aPage,
  aSummary,
  allSaid,
  control,
  said,
  visit,
} from '../cycle.testing';
import { AdminHomeApi } from '../../dashboard/admin-home.api';
import { CyclesApi } from '../cycles.api';
import { CYCLE_ROUTES } from '../cycles.routes';

const ROUTES = [{ path: 'admin/cycles', children: CYCLE_ROUTES }];

async function open(
  answer: Observable<unknown>,
  url = '/admin/cycles',
  surveyVersionOnOffer = false,
) {
  const api = { list: vi.fn(() => answer) };
  const home = { home: vi.fn(() => of({ surveyVersionOnOffer })) };
  const view = await visit(url, ROUTES, [
    { provide: CyclesApi, useValue: api },
    { provide: AdminHomeApi, useValue: home },
  ]);
  return { ...view, api, home };
}

const ACTIVE = aSummary({
  id: OTHER_CYCLE,
  name: 'Year-end 360 review 2026',
  status: 'ACTIVE',
  assignmentCount: 956,
  submittedAssignmentCount: 604,
});
const CLOSED = aSummary({
  name: 'Mid-year 360 review 2026',
  status: 'CLOSED',
  assignmentCount: 40,
  submittedAssignmentCount: 23,
  resultsStatus: 'COMPUTED',
  resultsComputedAt: '2026-06-26T06:07:00.000Z' as IsoDateTime,
  resultsReleased: true,
});

describe('CycleListPage', () => {
  it('opens with a plain title, counts the cycles and leads to the form', async () => {
    const { page } = await open(of(aPage([ACTIVE, CLOSED], 34)));

    expect(said(page.querySelector('h1'))).toBe('Cycles');
    expect(said(page.querySelector('.lede'))).toBe('34 cycles');
    expect(control(page, 'Create cycle').getAttribute('href')).toBe(
      '/admin/cycles/new',
    );
  });

  it('gives each cycle a card: its name, state in words, survey and version, dates and submitted of total', async () => {
    const { page } = await open(of(aPage([ACTIVE])));

    const card = page.querySelector('.cyc')!;
    expect(said(card.querySelector('h2'))).toBe('Year-end 360 review 2026');
    // The state is a pill from the one vocabulary, never a stored value.
    expect(said(card.querySelector('app-status'))).toBe('Active');
    expect(said(card)).not.toContain('ACTIVE');
    expect(said(card.querySelector('.facts .pill'))).toBe(
      'Team 360, version 2',
    );
    expect(said(card.querySelector('.when'))).toContain('1 Dec to 18 Dec 2026');
    expect(said(card.querySelector('.fig b'))).toBe('604 of 956');
    // The ring draws the share; the figure in words stands beside it.
    expect(
      card.querySelector('app-progress-ring')?.getAttribute('aria-hidden'),
    ).toBe('true');
    expect(card.querySelector('.mini')?.getAttribute('aria-label')).toBe(
      'Lifecycle: Active, stage 2 of 5',
    );
  });

  it("the card's one link is named by the cycle and leads to the cycle's own page", async () => {
    const { page } = await open(of(aPage([ACTIVE])));

    const links = page.querySelectorAll<HTMLAnchorElement>('.cyc a');
    expect(links).toHaveLength(1);
    expect(said(links[0])).toBe('Year-end 360 review 2026');
    expect(links[0].getAttribute('href')).toBe(`/admin/cycles/${OTHER_CYCLE}`);
  });

  it("a closed cycle's card says where its results stand and whether they are released", async () => {
    const { page } = await open(of(aPage([CLOSED])));

    expect(said(page.querySelector('.cyc .results'))).toBe(
      'Released. Reviewees can read their reports.',
    );
    expect(allSaid(page, '.cyc app-status')).toEqual([
      'Closed',
      'Released',
    ]);
  });

  it('shows no ring and no figure of nought for a cycle with no assignments', async () => {
    const { page } = await open(of(aPage([aSummary()])));

    expect(page.querySelector('.cyc app-progress-ring')).toBeNull();
    expect(said(page.querySelector('.cyc .none'))).toBe('No assignments yet');
  });

  it('the chips narrow the list to one state, with the count of each, and keep it in the address', async () => {
    const { page, api, settle } = await open(of(aPage([ACTIVE], 7)));

    expect(allSaid(page, '.filters .fchip')).toEqual([
      'All 7',
      'Draft 7',
      'Active 7',
      'Closed 7',
      'Archived 7',
    ]);
    expect(api.list).toHaveBeenCalledWith({
      page: 1,
      pageSize: 1,
      status: 'ACTIVE',
    });

    control(page, 'Closed 7').click();
    await settle();

    expect(api.list).toHaveBeenLastCalledWith({ page: 1, status: 'CLOSED' });
    expect(
      page.querySelector('.fchip[aria-pressed="true"]')?.textContent,
    ).toContain('Closed');
  });

  it('a state with no cycle says so, and offers every cycle again', async () => {
    const { page } = await open(of(aPage([])), '/admin/cycles?status=ARCHIVED');

    expect(said(page.querySelector('app-empty-state .item'))).toBe(
      'No archived cycles',
    );
    expect(control(page, 'Show all cycles')).not.toBeNull();
  });

  it('shows the total and a way to the rest, and keeps the page in the address', async () => {
    const { page, api, settle } = await open(
      of(aPage([ACTIVE, CLOSED], 34)),
      '/admin/cycles?page=2',
    );

    expect(api.list).toHaveBeenCalledWith({ page: 2 });
    expect(said(page.querySelector('.tbl-count'))).toBe('Showing 2 of 34');

    control(page, 'Previous page').click();
    await settle();

    expect(api.list).toHaveBeenLastCalledWith({ page: 1 });
  });

  it('while loading shows placeholder cards, and nothing else', async () => {
    const { page } = await open(new Subject());

    expect(page.querySelector('.grid')?.getAttribute('aria-busy')).toBe('true');
    expect(page.querySelectorAll('.grid .skel').length).toBeGreaterThan(0);
    expect(page.querySelector('app-empty-state, app-cycle-failed')).toBeNull();
    // The lede counts nothing it does not know yet.
    expect(page.querySelector('.lede')).toBeNull();
  });

  it('with no cycle says so and shows the steps to a first one, with no chips, no second "Create cycle" and no table', async () => {
    const { page } = await open(of(aPage([])));

    const guide = page.querySelector('app-get-started') as HTMLElement;
    expect(said(guide.querySelector('.note'))).toBe('No cycles yet');
    expect(allSaid(guide, '.st')).toEqual([
      'Step 1',
      'Step 2',
      'Step 3',
    ]);
    expect(
      Array.from(page.querySelectorAll('.btn'), (a) => a.getAttribute('href')),
    ).toEqual(['/admin/surveys']);
    expect(page.querySelector('.filters, .grid, app-cycle-failed')).toBeNull();
  });

  it('with no cycle and a survey version on offer, leads on to creating one', async () => {
    const { page } = await open(of(aPage([])), '/admin/cycles', true);

    const ways = Array.from(page.querySelectorAll('.btn'), (a) => [
      said(a),
      a.getAttribute('href'),
    ]);
    expect(ways).toEqual([['Create cycle', '/admin/cycles/new']]);
  });

  it('when the list fails says so with the request identifier, and "Try again" asks once more', async () => {
    const failure = new ApiFailure(
      500,
      'INTERNAL_ERROR',
      'x',
      undefined,
      'req-7',
    );
    const { page, api, settle } = await open(throwError(() => failure));

    expect(allSaid(page, '[role="alert"] p')).toEqual([
      'Cycles could not be loaded.',
      'Try again. If it keeps happening, quote this reference: req-7.',
    ]);
    expect(page.querySelector('.grid, app-empty-state')).toBeNull();

    api.list.mockReturnValue(of(aPage([ACTIVE])));
    control(page, 'Try again').click();
    await settle();

    expect(page.querySelector('[role="alert"]')).toBeNull();
    expect(page.querySelectorAll('.cyc')).toHaveLength(1);
  });
});
