import type { AssignmentSummary, DateOnly } from '@orbit360/contract';
import { toAssignmentSummary } from '../assignment/assignment.mapper';
import { assignmentRecord } from '../testing/records';
import { groupIntoEntries, type LandedAssignment } from './landing-entries';

const SESSION = 'ab000000-0000-4000-8000-000000000001';

const landed = (
  id: string,
  reviewSessionId: string | null = null,
  sessionPosition: number | null = null,
): LandedAssignment => ({
  summary: { id } as AssignmentSummary,
  reviewSessionId,
  sessionPosition,
  lastSavedAt: null,
});

/** A member as the landing service hands it over, with a whole summary for the mapper. */
const member = (number: number, position: number): LandedAssignment => ({
  summary: toAssignmentSummary(
    assignmentRecord({ id: `f0000000-0000-4000-8000-00000000000${number}` }),
    {
      surveyTitle: 'Team 360',
      progress: {
        answered: 0,
        required: 2,
        answeredCount: 0,
        questionCount: 3,
        sections: [],
      },
      today: '2026-11-26' as DateOnly,
    },
  ),
  reviewSessionId: SESSION,
  sessionPosition: position,
  lastSavedAt: null,
});

describe('the entries of the landing page', () => {
  it('one entry of its own for each assignment, in the order given', () => {
    const entries = groupIntoEntries([landed('one'), landed('two')]);

    expect(entries).toEqual([
      { kind: 'ASSIGNMENT', assignment: { id: 'one' } },
      { kind: 'ASSIGNMENT', assignment: { id: 'two' } },
    ]);
  });

  it('every assignment is listed exactly once: a member of a review session inside its entry and never as an entry of its own', () => {
    const [first, second] = [member(1, 1), member(2, 2)];

    const entries = groupIntoEntries([second, landed('self'), first]);

    expect(
      entries.map((entry) =>
        entry.kind === 'ASSIGNMENT'
          ? entry.assignment.id
          : entry.reviewSession.members.map((one) => one.assignmentId),
      ),
    ).toEqual(['self', [first.summary.id, second.summary.id]]);
  });

  it('nothing assigned gives no entry', () => {
    expect(groupIntoEntries([])).toEqual([]);
  });
});
