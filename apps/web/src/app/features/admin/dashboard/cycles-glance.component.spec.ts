import type {
  AdminHome,
  CycleSummary,
  DateOnly,
  HomeCycleChoice,
} from '@orbit360/contract';
import { type Observable, of, throwError } from 'rxjs';
import { aPage, aSummary } from '../cycles/cycle.fixtures';
import { CyclesApi } from '../cycles/cycles.api';
import { CyclesGlanceComponent } from './cycles-glance.component';
import {
  MID_YEAR,
  NEXT_YEAR,
  YEAR_END,
  aHome,
  anActiveView,
} from './home.testing';
import { allSaid, render, said } from './render.testing';

const CHOICES: readonly HomeCycleChoice[] = [
  { id: YEAR_END, name: 'Year-end 360 review 2026', status: 'ACTIVE' },
  { id: NEXT_YEAR, name: 'Team 360, 2027', status: 'DRAFT' },
  { id: MID_YEAR, name: 'Mid-year 360 review 2026', status: 'CLOSED' },
];

const SEVERAL: AdminHome = aHome(anActiveView(), {
  cycleChoices: CHOICES,
  cycleCounts: {
    draftCount: 1,
    activeCount: 1,
    closedCount: 1,
    archivedCount: 2,
  },
});

const SUMMARIES: readonly CycleSummary[] = [
  aSummary({
    id: YEAR_END,
    name: 'Year-end 360 review 2026',
    status: 'ACTIVE',
    startDate: '2026-11-02' as DateOnly,
    endDate: '2026-11-27' as DateOnly,
    assignmentCount: 956,
    submittedAssignmentCount: 604,
  }),
  aSummary({
    id: MID_YEAR,
    name: 'Mid-year 360 review 2026',
    status: 'CLOSED',
    startDate: '2026-06-01' as DateOnly,
    endDate: '2026-06-26' as DateOnly,
    assignmentCount: 40,
    submittedAssignmentCount: 23,
  }),
];

function draw(
  home: AdminHome = SEVERAL,
  list: Observable<unknown> = of(aPage(SUMMARIES)),
) {
  return render(CyclesGlanceComponent, { home }, [
    { provide: CyclesApi, useValue: { list: () => list } },
  ]).nativeElement as HTMLElement;
}

describe('CyclesGlanceComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('states how many cycles are in each state, as a chip for each state that has any', () => {
    expect(allSaid(draw(), '.counts li')).toEqual([
      '1 active',
      '1 draft',
      '1 closed',
      '2 archived',
    ]);
  });

  it('says nothing of a state with no cycle: no line of noughts', () => {
    const root = draw(
      aHome(anActiveView(), {
        cycleChoices: CHOICES.slice(0, 1),
        cycleCounts: {
          draftCount: 0,
          activeCount: 1,
          closedCount: 0,
          archivedCount: 0,
        },
      }),
    );

    expect(allSaid(root, '.counts li')).toEqual(['1 active']);
    expect(said(root)).not.toMatch(/\b0\b/);
  });

  it('gives each cycle its dates and its responses in, where the list holds it', () => {
    const rows = Array.from(draw().querySelectorAll('.cy'));

    expect(said(rows[0]?.querySelector('.when'))).toContain(
      '2 Nov to 27 Nov 2026',
    );
    expect(said(rows[0]?.querySelector('.fig'))).toBe('604 of 956 in');
    // The draft is not in the list read: its state and name alone.
    expect(rows[1]?.querySelector('.when, .prog')).toBeNull();
    expect(said(rows[2]?.querySelector('.fig'))).toBe('23 of 40 in');
  });

  it('shows the state and the name alone where the list cannot be read', () => {
    const root = draw(
      SEVERAL,
      throwError(() => new Error('down')),
    );

    expect(allSaid(root, '.cy .name')).toEqual(CHOICES.map((c) => c.name));
    expect(root.querySelector('.when, .prog')).toBeNull();
  });

  it('has a row for each cycle in the server’s order, with its state in words, leading to the cycle’s page', () => {
    const root = draw();

    expect(allSaid(root, '.cy app-status')).toEqual([
      'Active',
      'Draft',
      'Closed',
    ]);
    expect(
      Array.from(root.querySelectorAll('.cy'), (a) => a.getAttribute('href')),
    ).toEqual([
      `/admin/cycles/${YEAR_END}`,
      `/admin/cycles/${NEXT_YEAR}`,
      `/admin/cycles/${MID_YEAR}`,
    ]);
  });

  it('marks the cycle shown above', () => {
    const current = draw().querySelector('.cy.current');

    expect(said(current?.querySelector('.line'))).toBe('Active Shown above');
    expect(said(current?.querySelector('.name'))).toBe(
      'Year-end 360 review 2026',
    );
  });

  it('leads to creating a cycle and to the cycles list', () => {
    const links = Array.from(draw().querySelectorAll('a:not(.cy)'), (a) => [
      said(a),
      a.getAttribute('href'),
    ]);

    expect(links).toEqual([
      ['All cycles', '/admin/cycles'],
      ['Create cycle', '/admin/cycles/new'],
    ]);
  });
});
