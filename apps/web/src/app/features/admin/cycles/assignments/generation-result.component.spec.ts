import type { AssignmentGenerationResult } from '@orbit360/contract';
import { AISHA, IMRAN, KUMAR, allSaid, anAssignment, render, said } from '../cycle.testing';
import { GenerationResultComponent } from './generation-result.component';

const result = (
  counts: readonly (readonly [number, number])[],
  changes: Partial<AssignmentGenerationResult> = {},
): AssignmentGenerationResult => ({
  groups: (['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'] as const).map(
    (raterGroupType, index) => ({
      raterGroupType,
      addedCount: counts[index][0],
      removedCount: counts[index][1],
      unchangedCount: 0,
    }),
  ),
  rateesWithoutManagerCount: 0,
  invalidAssignments: [],
  ...changes,
});

const draw = (value: AssignmentGenerationResult) =>
  render(GenerationResultComponent, { result: value }).nativeElement as HTMLElement;

describe('GenerationResultComponent', () => {
  it('says how many assignments were added, by rater group, and is announced politely', () => {
    const root = draw(result([[1, 0], [1, 0], [0, 0], [4, 0]]));

    expect(allSaid(root, 'p')).toEqual([
      '6 assignments added: 1 self, 1 manager, 4 direct reports.',
    ]);
    expect(root.getAttribute('role')).toBe('status');
  });

  it('gives the numbers added and removed', () => {
    const root = draw(result([[0, 0], [1, 1], [0, 0], [0, 1]]));

    expect(allSaid(root, 'p')).toEqual([
      '1 assignment added: 1 manager.',
      '2 assignments removed: 1 manager, 1 direct report.',
    ]);
  });

  it('says so when nothing was added or removed', () => {
    const root = draw(result([[0, 0], [0, 0], [0, 0], [0, 0]]));

    expect(allSaid(root, 'p')).toEqual([
      'Nothing added or removed. The assignments already match the reviewees and the reporting line.',
    ]);
  });

  it('says how many reviewees have no recorded manager', () => {
    const root = draw(
      result([[1, 0], [0, 0], [0, 0], [0, 0]], { rateesWithoutManagerCount: 1 }),
    );

    expect(allSaid(root, 'p')[1]).toBe(
      '1 reviewee has no manager recorded, so no manager assignment was made.',
    );
  });

  it('names each assignment that no longer satisfies the rules, with every reason', () => {
    const root = draw(
      result([[0, 0], [0, 0], [0, 0], [0, 0]], {
        invalidAssignments: [
          {
            assignment: anAssignment(IMRAN, AISHA, 'PEER'),
            reasons: ['RELATIONSHIP_NOT_HELD'],
          },
          {
            assignment: anAssignment(KUMAR, AISHA, 'PEER'),
            reasons: ['RATER_DEACTIVATED', 'RELATIONSHIP_NOT_HELD'],
          },
        ],
      }),
    );

    expect(said(root.querySelector('.alert-title'))).toBe(
      '2 assignments no longer meet the rules. Remove them to activate.',
    );
    expect(allSaid(root, 'li')).toEqual([
      "Imran Hartwell's feedback on Aisha Redfern, Peers: the reporting line no longer matches.",
      "Kumar Penhale's feedback on Aisha Redfern, Peers: Kumar Penhale's account is deactivated, and the reporting line no longer matches.",
    ]);
  });
});
