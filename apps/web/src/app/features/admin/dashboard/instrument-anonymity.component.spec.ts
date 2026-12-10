import type {
  DirectoryPersonRef,
  ReportAtRiskSummary,
  ReportsAtRiskPreview,
  UserId,
} from '@orbit360/contract';
import { anActiveView } from './home.testing';
import { InstrumentAnonymityComponent } from './instrument-anonymity.component';
import { allSaid, render, said } from './render.testing';

/** An element's accessible name, with plain spaces. */
const nameOf = (element: Element | null | undefined): string =>
  (element?.getAttribute('aria-label') ?? '').replace(/\u00a0/g, ' ');

const sharon: DirectoryPersonRef = {
  id: '0c000000-0000-4000-8000-000000000001' as UserId,
  displayName: 'Sharon Teo Mei Ling',
  username: 'sharon.teo',
  division: null,
  isActive: true,
};

const SHARON: ReportAtRiskSummary = {
  ratee: sharon,
  groups: [
    {
      raterGroupType: 'PEER',
      risk: 'AT_RISK',
      assignedCount: 6,
      submittedCount: 2,
      reachableCount: 6,
      minimum: 3,
    },
    {
      raterGroupType: 'DIRECT_REPORT',
      risk: 'TOO_FEW_ASKED',
      assignedCount: 2,
      submittedCount: 1,
      reachableCount: 2,
      minimum: 3,
    },
  ],
};

function draw(reportsAtRisk: ReportsAtRiskPreview) {
  return render(InstrumentAnonymityComponent, {
    view: anActiveView({ reportsAtRisk }),
  }).nativeElement as HTMLElement;
}

describe('InstrumentAnonymityComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('lists each reviewee with every group at risk in the words of the rule, under the minimum', () => {
    const root = draw({ total: 1, minimum: 3, items: [SHARON] });

    expect(said(root.querySelector('h2'))).toBe('Anonymity check');
    expect(said(root.querySelector('header p'))).toBe(
      'Reviewees with a group under the minimum of 3',
    );
    expect(said(root.querySelector('.list li .t'))).toBe(
      'Sharon Teo Mei Ling Peers, 2 of 6 submitted Direct reports: only 2 were asked, so this group can never be shown.',
    );
  });

  it('draws a tick for each of the minimum per group, filled when in, and names no reviewer', () => {
    const root = draw({ total: 1, minimum: 3, items: [SHARON] });

    expect(
      Array.from(root.querySelectorAll('app-tick-strip'), (strip) => [
        nameOf(strip),
        strip.querySelectorAll('i').length,
        strip.querySelectorAll('i.on').length,
      ]),
    ).toEqual([
      ['Peers, 2 of 3 needed', 3, 2],
      ['Direct reports, 1 of 3 needed', 3, 1],
    ]);
  });

  it('leads to the full list where there are more than the four shown, and to the reviewees of the cycle', () => {
    const root = draw({ total: 9, minimum: 3, items: [SHARON] });
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a'));

    expect(allSaid(root, 'a')).toEqual([
      'See all 9',
      'Review assignments for these 9',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/admin/cycles/0a000000-0000-4000-8000-000000000001/reviewees',
      '/admin/cycles/0a000000-0000-4000-8000-000000000001/reviewees',
    ]);
  });

  it('shows no way to a longer list where the four shown are all', () => {
    const root = draw({ total: 1, minimum: 3, items: [SHARON] });

    expect(allSaid(root, 'a')).toEqual([
      'Review assignments for this reviewee',
    ]);
  });

  it('says every group has enough where none is at risk, and lists nothing', () => {
    const root = draw({ total: 0, minimum: 3, items: [] });

    expect(said(root.querySelector('header p'))).toBe(
      'Every peer and direct-report group has enough responses.',
    );
    expect(root.querySelector('.list, a')).toBeNull();
  });

  it('says the cycle has no anonymous groups where it uses none', () => {
    const root = draw({ total: 0, minimum: null, items: [] });

    expect(said(root.querySelector('header p'))).toBe(
      'This cycle has no anonymous groups.',
    );
  });
});
