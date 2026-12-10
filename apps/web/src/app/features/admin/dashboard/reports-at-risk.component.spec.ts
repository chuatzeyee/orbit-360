import type {
  DirectoryPersonRef,
  ReportAtRiskSummary,
  ReportsAtRiskPreview,
  UserId,
} from '@orbit360/contract';
import { anActiveView } from './home.testing';
import { allSaid, render, said } from './render.testing';
import { ReportsAtRiskComponent } from './reports-at-risk.component';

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
  return render(ReportsAtRiskComponent, {
    view: anActiveView({ reportsAtRisk }),
  }).nativeElement as HTMLElement;
}

describe('ReportsAtRiskComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('lists each reviewee with every group at risk in words, under the count and the sentence of the rule', () => {
    const root = draw({ total: 1, minimum: 3, items: [SHARON] });

    expect(said(root.querySelector('h2'))).toBe('Anonymity check');
    expect(said(root.querySelector('.card-h .small'))).toBe(
      '1 reviewee at risk',
    );
    expect(said(root.querySelector('.lead'))).toBe(
      'If the cycle closed today, these people would see nothing from one group, because fewer than three people in it have submitted.',
    );
    expect(allSaid(root, '.risk li .who > *')).toEqual([
      'Sharon Teo Mei Ling',
      'Peers, 2 of 6 submitted',
      'Direct reports: only 2 were asked, so this group can never be shown.',
    ]);
  });

  it('states the cycle’s own minimum', () => {
    const root = draw({ total: 1, minimum: 5, items: [SHARON] });

    expect(said(root.querySelector('.lead'))).toContain('fewer than five people');
  });

  it('says how many can still respond where too few can', () => {
    const root = draw({
      total: 1,
      minimum: 3,
      items: [
        {
          ratee: sharon,
          groups: [
            {
              raterGroupType: 'DIRECT_REPORT',
              risk: 'TOO_FEW_ABLE',
              assignedCount: 4,
              submittedCount: 1,
              reachableCount: 2,
              minimum: 3,
            },
          ],
        },
      ],
    });

    expect(allSaid(root, '.risk li .who > .xs')).toEqual([
      'Direct reports: only 2 can still respond, so this group can never be shown.',
    ]);
  });

  it('shows the first four with "Showing 4 of 11"', () => {
    const root = draw({
      total: 11,
      minimum: 3,
      items: [SHARON, SHARON, SHARON, SHARON].map((item, i) => ({
        ...item,
        ratee: { ...item.ratee, id: `${item.ratee.id.slice(0, -1)}${i}` as UserId },
      })),
    });

    expect(root.querySelectorAll('.risk li')).toHaveLength(4);
    expect(said(root.querySelector('.foot-line .small'))).toBe(
      'Showing 4 of 11',
    );
  });

  it('names no rater, and its cells repeat the words for the eye alone', () => {
    const root = draw({ total: 1, minimum: 3, items: [SHARON] });

    expect(root.querySelector('.cells')?.getAttribute('aria-hidden')).toBe('true');
    expect(root.querySelectorAll('app-coverage-cell')).toHaveLength(2);
  });

  it('promises nothing where nobody is listed, and says so plainly where no anonymous group is asked', () => {
    expect(said(draw({ total: 0, minimum: 3, items: [] }))).toBe(
      'Anonymity check Every peer and direct-report group has enough responses.',
    );
    expect(said(draw({ total: 0, minimum: null, items: [] }))).toBe(
      'Anonymity check This cycle has no anonymous groups.',
    );
  });
});
