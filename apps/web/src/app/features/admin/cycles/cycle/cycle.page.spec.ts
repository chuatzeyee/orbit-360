import { ChangeDetectionStrategy, Component } from '@angular/core';
import type { Routes } from '@angular/router';
import { type Observable, Subject, of, throwError } from 'rxjs';
import { NoAnswer } from '../../../../core/api/api-failure';
import { CycleStore } from '../cycle.store';
import {
  CYCLE,
  aCycle,
  aRefusal,
  allSaid,
  anActiveCycle,
  control,
  said,
  visit,
} from '../cycle.testing';
import { CyclesApi } from '../cycles.api';
import { CycleHeadComponent } from './cycle-head.component';
import { CyclePage } from './cycle.page';

/** A page of one cycle, as every such page opens with the cycle's header. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CycleHeadComponent],
  template: `<app-cycle-head heading="A page of the cycle" here="A page" />`,
})
class Probe {}

const ROUTES: Routes = [
  {
    path: 'admin/cycles/:cycleId',
    component: CyclePage,
    providers: [CycleStore],
    children: [
      { path: '', pathMatch: 'full', component: Probe },
      { path: 'reviewees', component: Probe },
      { path: 'assignments', component: Probe },
    ],
  },
];

async function open(answer: Observable<unknown>, url = `/admin/cycles/${CYCLE}`) {
  const api = { read: vi.fn(() => answer) };
  const view = await visit(url, ROUTES, [{ provide: CyclesApi, useValue: api }]);
  return { ...view, api };
}

describe('CyclePage', () => {
  it('shows the routed page only once the cycle is known, with its name in the breadcrumbs and its state', async () => {
    const { page } = await open(of(anActiveCycle()));

    expect(said(page.querySelector('h1'))).toBe('A page of the cycle');
    expect(
      allSaid(page.querySelector('nav[aria-label="Breadcrumb"]')!, 'li:not(.sep):not(.more)'),
    ).toEqual(['Cycles', '2026 year-end review', 'A page']);
    expect(said(page.querySelector('.badges app-status'))).toBe('Active');
    expect(
      page.querySelector('nav[aria-label="Breadcrumb"] a')?.getAttribute('href'),
    ).toBe('/admin/cycles');
  });

  it('lists the sections as a named navigation and marks the current one for assistive technology', async () => {
    const { page } = await open(
      of(aCycle()),
      `/admin/cycles/${CYCLE}/reviewees`,
    );

    const links = Array.from(
      page.querySelectorAll<HTMLAnchorElement>(
        'nav[aria-label="Cycle sections"] a',
      ),
    );
    // Each section after the overview carries its count in a badge.
    expect(links.map((link) => said(link).replace(/ \d+$/, ''))).toEqual([
      'Overview',
      'Reviewees',
      'Assignments',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `/admin/cycles/${CYCLE}`,
      `/admin/cycles/${CYCLE}/reviewees`,
      `/admin/cycles/${CYCLE}/assignments`,
    ]);
    expect(links.map((link) => link.getAttribute('aria-current'))).toEqual([
      null,
      'page',
      null,
    ]);
  });

  it('while the cycle loads shows a placeholder for the heading, the way back, and no page', async () => {
    const { page } = await open(new Subject());

    expect(page.querySelector('h1')).toBeNull();
    expect(page.querySelector('app-skeleton')).not.toBeNull();
    expect(control(page, 'Cycles').getAttribute('href')).toBe('/admin/cycles');
  });

  it('an unknown cycle says it could not be found and leads back to Cycles, never to a page of it', async () => {
    const { page } = await open(
      throwError(() => aRefusal('NOT_FOUND', undefined, 404)),
    );

    expect(allSaid(page, 'h1, .lede')).toEqual([
      'Cycle not found',
      'It may have been deleted.',
    ]);
    expect(control(page, 'Back to cycles').getAttribute('href')).toBe(
      '/admin/cycles',
    );
    expect(page.querySelector('form, input, app-cycle-locator')).toBeNull();
  });

  it('an address that is not an identifier in form is not found, and the server is not asked', async () => {
    const { page, api } = await open(of(aCycle()), '/admin/cycles/not-a-cycle');

    expect(said(page.querySelector('h1'))).toBe('Cycle not found');
    expect(api.read).not.toHaveBeenCalled();
  });

  it('a cycle that fails to load says so, and "Try again" loads it', async () => {
    const { page, api, settle } = await open(throwError(() => new NoAnswer()));

    expect(allSaid(page, 'h1, .lede')).toEqual([
      'The cycle could not be loaded.',
      'Orbit 360 could not be reached. Check your connection and try again.',
    ]);

    api.read.mockReturnValue(of(aCycle()));
    control(page, 'Try again').click();
    await settle();

    expect(said(page.querySelector('h1'))).toBe('A page of the cycle');
  });
});
