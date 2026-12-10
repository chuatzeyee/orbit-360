import type { AdminHome, CycleId, HomeCycleChoice } from '@orbit360/contract';
import {
  MID_YEAR,
  NEXT_YEAR,
  YEAR_END,
  aClosedView,
  aHome,
  anActiveView,
} from './home.testing';
import { allSaid, render, said } from './render.testing';
import { SwitchCycleComponent } from './switch-cycle.component';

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

function draw(home: AdminHome = SEVERAL) {
  const fixture = render(SwitchCycleComponent, { home });
  const root = fixture.nativeElement as HTMLElement;
  const control = () => root.querySelector<HTMLButtonElement>('button');
  return {
    root,
    control,
    open() {
      control()?.click();
      fixture.detectChanges();
    },
  };
}

describe('SwitchCycleComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('names the cycle in view and where it stands: "Active, day 18 of 26"', () => {
    const { root } = draw();

    expect(said(root.querySelector('.side'))).toBe('Year-end 360 review 2026');
    expect(said(root.querySelector('app-status'))).toBe('Active, day 18 of 26');
  });

  it('a closed cycle in view is named with its state in words', () => {
    const { root } = draw(aHome(aClosedView()));

    expect(said(root.querySelector('app-status'))).toBe('Closed');
  });

  it('"Switch cycle" opens the list of cycles that are not archived, each with its state in words', () => {
    const { root, control, open } = draw();
    const list = () => root.querySelector<HTMLElement>('ul');

    expect(said(control())).toBe('Switch cycle');
    expect(control()?.getAttribute('aria-expanded')).toBe('false');
    expect(list()?.hidden).toBe(true);

    open();

    expect(control()?.getAttribute('aria-expanded')).toBe('true');
    expect(control()?.getAttribute('aria-controls')).toBe(list()?.id);
    expect(list()?.hidden).toBe(false);
    expect(allSaid(root, 'ul li > :first-child')).toEqual([
      'Year-end 360 review 2026 (shown now)',
      'Team 360, 2027',
      'Mid-year 360 review 2026',
    ]);
    expect(allSaid(root, 'ul app-status')).toEqual([
      'Active',
      'Draft',
      'Closed',
    ]);
  });

  it('choosing a cycle is a link whose address names it, so a reload or a bookmark shows the same cycle', () => {
    const { root } = draw();
    const links = Array.from(root.querySelectorAll('ul a'), (a) =>
      a.getAttribute('href'),
    );

    expect(links).toEqual([
      `/admin?cycle=${NEXT_YEAR}`,
      `/admin?cycle=${MID_YEAR}`,
    ]);
  });

  it('marks the cycle in view as the current one, and does not make it a link', () => {
    const current = draw().root.querySelector('[aria-current="true"]');

    expect(said(current)).toBe('Year-end 360 review 2026 (shown now)');
    expect(current?.tagName).toBe('SPAN');
  });

  it('offers no control where there is no other cycle to switch to', () => {
    expect(draw(aHome()).control()).toBeNull();
    expect(draw(aHome(null)).control()).toBeNull();
  });

  it('with more cycles than the 20 it lists, the last entry is the way to the cycles list, which is built', () => {
    const twenty = Array.from({ length: 20 }, (_, i) => ({
      id: `0c000000-0000-4000-8000-${String(i).padStart(12, '0')}` as CycleId,
      name: `Cycle ${i + 1}`,
      status: 'CLOSED' as const,
    }));
    const home = aHome(anActiveView(), {
      cycleChoices: [CHOICES[0], ...twenty.slice(1)],
      cycleCounts: {
        draftCount: 0,
        activeCount: 1,
        closedCount: 22,
        archivedCount: 0,
      },
    });
    const { root } = draw(home);

    const entries = Array.from(root.querySelectorAll('ul li'));
    expect(entries).toHaveLength(21);
    const way = entries[20].querySelector('a');
    expect(said(way)).toBe('All cycles');
    expect(way?.getAttribute('href')).toBe('/admin/cycles');
  });
});
