import type { SmallGroupFinding } from '@orbit360/contract';
import { NoAnswer } from '../../../../core/api/api-failure';
import {
  AISHA,
  BEN,
  CHET,
  CYCLE,
  KUMAR,
  aCycle,
  aPerson,
  aReadiness,
  allSaid,
  anAssignment,
  control,
  render,
  said,
} from '../cycle.testing';
import {
  ReadinessPanelComponent,
  type ReadinessState,
  confirmedGroups,
  groupKey,
} from './readiness-panel.component';

const BENS_REPORTS: SmallGroupFinding = {
  ratee: BEN,
  raterGroupType: 'DIRECT_REPORT',
  assignedCount: 2,
  minimum: 3,
};
const AISHAS_PEERS: SmallGroupFinding = {
  ratee: AISHA,
  raterGroupType: 'PEER',
  assignedCount: 1,
  minimum: 3,
};

function draw(state: ReadinessState, inputs: Record<string, unknown> = {}) {
  const fixture = render(ReadinessPanelComponent, {
    state,
    cycle: aCycle(),
    ...inputs,
  });
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

const ready = (changes = {}): ReadinessState => ({
  kind: 'READY',
  readiness: aReadiness(changes),
});

describe('ReadinessPanelComponent', () => {
  it('says that the cycle is being checked, then that it is ready when nothing stands in the way', () => {
    expect(said(draw({ kind: 'CHECKING' }).root)).toBe('Checking the cycle.');
    expect(said(draw(ready()).root)).toBe('Ready to activate.');
  });

  it('says when the cycle could not be checked, with "Try again"', () => {
    const { fixture, root } = draw({ kind: 'FAILED', failure: new NoAnswer() });
    const asked = vi.fn();
    fixture.componentInstance.tryAgain.subscribe(asked);

    expect(said(root.querySelector('.alert-title'))).toBe(
      'The cycle could not be checked.',
    );
    control(root, 'Try again').click();
    expect(asked).toHaveBeenCalled();
  });

  it('lists what stops activation, with the way to put it right', () => {
    const { root } = draw(
      ready({
        canActivate: false,
        blockers: {
          hasNoAssignments: true,
          endDateHasPassed: true,
          invalidAssignments: [],
        },
      }),
    );

    expect(allSaid(root, '.blockers li')).toEqual([
      'No assignments yet. Go to assignments',
      'The end date, 18 Dec 2026, has passed. Change it to activate.',
    ]);
    expect(root.querySelector('.blockers a')?.getAttribute('href')).toBe(
      `/admin/cycles/${CYCLE}/assignments`,
    );
    expect(said(root)).not.toContain('Ready to activate');
  });

  it('names each assignment that no longer satisfies the rules, with the rule', () => {
    const { root } = draw(
      ready({
        canActivate: false,
        blockers: {
          hasNoAssignments: false,
          endDateHasPassed: false,
          invalidAssignments: [
            { assignment: anAssignment(KUMAR, AISHA, 'PEER'), reasons: ['RATER_DEACTIVATED'] },
            {
              assignment: anAssignment(CHET, AISHA, 'DIRECT_REPORT'),
              reasons: ['RELATIONSHIP_NOT_HELD'],
            },
          ],
        },
      }),
    );

    expect(allSaid(root, '.blockers li')).toEqual([
      "Kumar Penhale's feedback on Aisha Redfern, Peers: Kumar Penhale's account is deactivated. Remove it on the assignments page.",
      "Chet Wilder's feedback on Aisha Redfern, Direct reports: the reporting line no longer matches. Remove it on the assignments page.",
    ]);
  });

  it('gives each group that can never be shown a checkbox of its own, named by its whole sentence', () => {
    const { fixture, root } = draw(ready({ smallGroups: [BENS_REPORTS, AISHAS_PEERS] }));

    const labels = Array.from(root.querySelectorAll('label.check'));
    expect(labels.map(said)).toEqual([
      "Ben Thorne's direct reports: 2 assigned, 3 needed",
      "Aisha Redfern's peers: 1 assigned, 3 needed",
    ]);
    expect(said(root)).not.toContain('Ready to activate');

    labels[1].querySelector('input')?.click();
    expect(fixture.componentInstance.confirmed()).toEqual([groupKey(AISHAS_PEERS)]);
    labels[1].querySelector('input')?.click();
    expect(fixture.componentInstance.confirmed()).toEqual([]);
  });

  it('sends exactly the groups ticked that the check still lists', () => {
    const readiness = aReadiness({ smallGroups: [BENS_REPORTS, AISHAS_PEERS] });

    expect(
      confirmedGroups(readiness, [groupKey(BENS_REPORTS), 'someone-else:PEER']),
    ).toEqual([{ rateeId: BEN.id, raterGroupType: 'DIRECT_REPORT' }]);
    expect(confirmedGroups(readiness, [])).toEqual([]);
  });

  it('says when groups have appeared since the check', () => {
    const { root } = draw(ready({ smallGroups: [BENS_REPORTS] }), { appeared: true });

    expect(said(root.querySelector('.appeared'))).toBe(
      'New since you last checked.',
    );
  });

  it('above ten groups, lists every one and offers one control that ticks all that are listed', () => {
    const many = Array.from({ length: 11 }, (_, index) => ({
      ...BENS_REPORTS,
      ratee: aPerson(`Person ${index}`),
    }));
    const { fixture, root } = draw(ready({ smallGroups: many }));

    expect(root.querySelectorAll('label.check')).toHaveLength(11);
    control(root, 'Tick all 11 groups').click();
    fixture.detectChanges();

    expect(fixture.componentInstance.confirmed()).toEqual(many.map(groupKey));
    expect(root.querySelectorAll('input:checked')).toHaveLength(11);
    // Ten or fewer are ticked one by one.
    expect(draw(ready({ smallGroups: [BENS_REPORTS] })).root.querySelector('fieldset button')).toBeNull();
  });

  it('gives the warnings, which stop nothing', () => {
    const { root } = draw(
      ready({
        warnings: {
          rateesWithoutAssignments: [CHET],
          isBeforeStartDate: true,
          isSurveyArchived: true,
          isSurveyVersionWithdrawn: true,
        },
      }),
    );

    expect(said(root.querySelector('.ready'))).toBe('Ready to activate.');
    expect(allSaid(root, '.findings li')).toEqual([
      'No reviewers for Chet Wilder.',
      'The planned start date is 1 Dec 2026. Activating opens the cycle to reviewers today.',
      'The survey has since been archived. The cycle keeps its version.',
      'This survey version is no longer offered. The cycle keeps it.',
    ]);
  });
});
