import type {
  AdminHome,
  CycleId,
  CycleSummary,
  DateOnly,
  HomeCycleChoice,
} from '@orbit360/contract';
import { type Observable, of, throwError } from 'rxjs';
import { aPage, aSummary } from '../cycles/cycle.fixtures';
import { CyclesApi } from '../cycles/cycles.api';
import {
  MID_YEAR,
  NEXT_YEAR,
  YEAR_END,
  aHome,
  anActiveView,
} from './home.testing';
import { InstrumentCyclesComponent } from './instrument-cycles.component';
import { allSaid, render, said } from './render.testing';

/** An element's accessible name, with plain spaces. */
const nameOf = (element: Element | null | undefined): string =>
  (element?.getAttribute('aria-label') ?? '').replace(/\u00a0/g, ' ');

const CHOICES: readonly HomeCycleChoice[] = [
  { id: YEAR_END, name: 'Year-end 360 review 2026', status: 'ACTIVE' },
  { id: NEXT_YEAR, name: 'Team 360, 2027', status: 'DRAFT' },
  { id: MID_YEAR, name: 'Mid-year 360 review 2026', status: 'CLOSED' },
];

/** Ten draft cycles, more than the panel shows. */
const MANY_CHOICES: readonly HomeCycleChoice[] = Array.from(
  { length: 10 },
  (_, i): HomeCycleChoice => ({
    id: `0a000000-0000-4000-8000-0000000000${String(i + 10)}` as CycleId,
    name: `Cycle ${i + 1}`,
    status: 'DRAFT',
  }),
);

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
    isPastEndDate: true,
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
  return render(InstrumentCyclesComponent, { home }, [
    { provide: CyclesApi, useValue: { list: () => list } },
  ]).nativeElement as HTMLElement;
}

describe('InstrumentCyclesComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('heads the panel "Cycles" with the counts by state on one line', () => {
    const root = draw();

    expect(said(root.querySelector('h2'))).toBe('Cycles');
    expect(said(root.querySelector('header p'))).toBe(
      '1 active, 1 draft, 1 closed, 2 archived',
    );
  });

  it('tables each cycle that is not archived with its state, its dates and its forms in', () => {
    const root = draw();

    expect(allSaid(root, 'thead th')).toEqual([
      'Cycle',
      'State',
      'Dates',
      'Forms',
      'Progress',
    ]);
    expect(allSaid(root, 'tbody td:first-child')).toEqual([
      'Year-end 360 review 2026 shown above',
      'Team 360, 2027',
      'Mid-year 360 review 2026',
    ]);
    expect(allSaid(root, 'tbody .cy-state')).toEqual([
      'Active',
      'Draft',
      'Closed',
    ]);
    expect(allSaid(root, 'tbody td:nth-child(3)')).toEqual([
      '2 Nov to 27 Nov 2026, past the end date',
      '',
      '1 Jun to 26 Jun 2026',
    ]);
    expect(allSaid(root, 'tbody td.num')).toEqual([
      '604 of 956',
      '',
      '23 of 40',
    ]);
    expect(
      Array.from(root.querySelectorAll('tbody app-tick-strip'), (strip) =>
        nameOf(strip),
      ),
    ).toEqual(['604 of 956 forms in', '23 of 40 forms in']);
  });

  it('leads from each name to the cycle’s page, and to the list and the form for a new cycle', () => {
    const root = draw();

    expect(
      Array.from(root.querySelectorAll<HTMLAnchorElement>('tbody a'), (a) =>
        a.getAttribute('href'),
      ),
    ).toEqual([
      `/admin/cycles/${YEAR_END}`,
      `/admin/cycles/${NEXT_YEAR}`,
      `/admin/cycles/${MID_YEAR}`,
    ]);
    expect(allSaid(root, 'header a')).toEqual(['All cycles', 'Create cycle']);
  });

  it('tables the first eight cycles alone, and leaves the rest to the cycles list', () => {
    const root = draw(
      aHome(anActiveView(), {
        cycleChoices: MANY_CHOICES,
        cycleCounts: {
          draftCount: 10,
          activeCount: 0,
          closedCount: 0,
          archivedCount: 0,
        },
      }),
    );

    expect(root.querySelectorAll('tbody tr')).toHaveLength(8);
    expect(allSaid(root, 'tbody td:first-child')).toEqual(
      MANY_CHOICES.slice(0, 8).map((choice) => choice.name),
    );
    expect(said(root.querySelector('header p'))).toBe('10 drafts');
    expect(root.querySelector('header a')?.getAttribute('href')).toBe(
      '/admin/cycles',
    );
  });

  it('shows the state and the name alone where the cycle list cannot be read', () => {
    const root = draw(
      SEVERAL,
      throwError(() => new Error('down')),
    );

    expect(allSaid(root, 'tbody .cy-state')).toEqual([
      'Active',
      'Draft',
      'Closed',
    ]);
    expect(allSaid(root, 'tbody td:nth-child(3)')).toEqual(['', '', '']);
    expect(root.querySelector('tbody app-tick-strip')).toBeNull();
  });
});
