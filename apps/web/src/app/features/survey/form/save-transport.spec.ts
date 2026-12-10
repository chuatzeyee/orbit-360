import type {
  AssignmentId,
  IsoDateTime,
  SaveAnswersResult,
  SaveReviewSessionAnswersResult,
} from '@orbit360/contract';
import { of } from 'rxjs';
import type { AssignmentsApi } from '../data/assignments.api';
import { NUMERIC, STARS } from '../testing/version.fixture';
import { changeOf, rating } from './answers';
import { AssignmentSaveTransport } from './save-transport';

const ASSIGNMENT = 'd0000000-0000-4000-8000-000000000001' as AssignmentId;

describe('AssignmentSaveTransport: the save of one assignment, in the engine’s general form', () => {
  it('states the one member by the route and reads its answer back for that member', () => {
    const answer: SaveAnswersResult = {
      savedAt: '2026-11-26T02:42:00.000Z' as IsoDateTime,
      status: 'IN_PROGRESS',
      saveCounter: 5,
      refused: [{ questionId: NUMERIC.id, reason: 'RATING_NOT_ON_SCALE' }],
    };
    const save = vi.fn<AssignmentsApi['save']>(() => of(answer));
    const transport = new AssignmentSaveTransport({
      save,
    } as unknown as AssignmentsApi);
    const answers = [
      changeOf(STARS.id, rating(4)),
      changeOf(NUMERIC.id, rating(11)),
    ];
    let result: SaveReviewSessionAnswersResult | undefined;

    transport
      .save({
        members: [{ assignmentId: ASSIGNMENT, saveCounter: 4, answers }],
      })
      .subscribe((value) => (result = value));

    expect(save).toHaveBeenCalledWith(ASSIGNMENT, { saveCounter: 4, answers });
    expect(result).toEqual({
      savedAt: '2026-11-26T02:42:00.000Z',
      members: [
        { assignmentId: ASSIGNMENT, status: 'IN_PROGRESS', saveCounter: 5 },
      ],
      refused: [
        {
          assignmentId: ASSIGNMENT,
          questionId: NUMERIC.id,
          reason: 'RATING_NOT_ON_SCALE',
        },
      ],
    });
  });
});
