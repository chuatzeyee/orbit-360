import type {
  DateOnly,
  ReviewSessionDetail,
  ReviewSessionSummary,
} from '@orbit360/contract';
import { StoredValueFault } from '../../../common/contract/enum-guard';
import { expectShape } from '../../../test/expect-shape';
import { toAssignmentSummary } from '../assignment/assignment.mapper';
import {
  OPTIONS,
  QUESTIONS,
  VERSION_FIXTURE,
} from '../survey-version/version.fixture';
import {
  toReviewSessionDetail,
  toReviewSessionSummary,
  type MemberRecord,
  type SavedAnswerRow,
} from './review-session.mapper';
import {
  KOLBY,
  MEMBERS,
  SESSION_ID,
  fourMembers,
  memberRecord,
  savedRow,
  sessionRecord,
} from './testing/review-session-records';
import { DETAIL, SUMMARY } from './testing/review-session-shapes';

const TODAY = '2026-11-26' as DateOnly;

/** Both required questions of the fixture version, answered. */
const COMPLETE = [
  savedRow(QUESTIONS.stars, { numericValue: 4 }),
  savedRow(QUESTIONS.comment, { textValue: 'Listens first.' }),
];

const detailOf = (
  members: readonly MemberRecord[] = fourMembers(),
  answers: Readonly<Record<string, readonly SavedAnswerRow[]>> = {},
  today = TODAY,
) =>
  toReviewSessionDetail(sessionRecord(members), {
    survey: VERSION_FIXTURE,
    answers: new Map(Object.entries(answers)),
    today,
    images: [],
  });

describe('a review session opened by its rater, built field by field', () => {
  it('gives the survey version once and untouched, the cycle with its due date, and the members in the order of their positions', () => {
    const [lise, nurul, rajesh, tan] = fourMembers();

    const detail = detailOf([tan, lise, rajesh, nurul]);

    expect(detail.id).toBe(SESSION_ID);
    expect(detail.survey).toBe(VERSION_FIXTURE);
    expect(detail.surveyTitle).toBe('Team 360');
    expect(detail.cycle).toEqual({
      id: lise.cycle.id,
      name: 'Year-end 360 review 2026',
      dueDate: '2026-12-04',
      status: 'ACTIVE',
    });
    expect(
      detail.members.map(({ assignmentId, position, ratee }) => ({
        assignmentId,
        position,
        name: ratee.displayName,
      })),
    ).toEqual([
      { assignmentId: MEMBERS.lise, position: 1, name: 'Lise Jo Hurst' },
      { assignmentId: MEMBERS.nurul, position: 2, name: 'Nurul Hartley' },
      { assignmentId: MEMBERS.rajesh, position: 3, name: 'Rajesh Keswick' },
      { assignmentId: MEMBERS.tan, position: 4, name: 'Tansy Wynn Lowe' },
    ]);
  });

  it('holds exactly the keys of ReviewSessionDetail, and no identifier of a person', () => {
    const detail = detailOf(fourMembers(), { [MEMBERS.tan]: COMPLETE });

    expectShape<ReviewSessionDetail>(detail, DETAIL);
    expect(JSON.stringify(detail)).not.toMatch(
      new RegExp(`${KOLBY}|raterId|rateeId|username|email|savedAt|adjusted`),
    );
    for (const { ratee } of detail.members) {
      expect(ratee).toMatchObject({ jobTitle: null, division: null });
    }
  });

  it('says how each ratee’s feedback is shown from the group’s own row: the minimum of 3 or of 5 for an anonymous group, none for the ratee the rater manages', () => {
    const detail = detailOf(
      fourMembers({
        rajesh: {
          raterGroupType: 'PEER',
          raterGroup: { isAnonymous: true, minResponses: 5 },
        },
        tan: {
          raterGroupType: 'DIRECT_REPORT',
          raterGroup: { isAnonymous: true, minResponses: 3 },
        },
      }),
    );

    expect(
      detail.members.map(({ raterGroupType, anonymity }) => ({
        raterGroupType,
        anonymity,
      })),
    ).toEqual([
      {
        raterGroupType: 'MANAGER',
        anonymity: { isAnonymous: false, minimum: null },
      },
      { raterGroupType: 'PEER', anonymity: { isAnonymous: true, minimum: 3 } },
      { raterGroupType: 'PEER', anonymity: { isAnonymous: true, minimum: 5 } },
      {
        raterGroupType: 'DIRECT_REPORT',
        anonymity: { isAnonymous: true, minimum: 3 },
      },
    ]);
  });

  it('gives each member its own stored answers and its own save counter', () => {
    const detail = detailOf(
      fourMembers({ nurul: { status: 'IN_PROGRESS', saveCounter: 3 } }),
      {
        [MEMBERS.nurul]: [
          savedRow(QUESTIONS.stars, { numericValue: 5 }),
          savedRow(QUESTIONS.several, {
            selectedOptionIds: JSON.stringify([OPTIONS.d, OPTIONS.f]),
          }),
        ],
        [MEMBERS.tan]: [savedRow(QUESTIONS.closing, { textValue: 'Thanks.' })],
      },
    );

    const [lise, nurul, , tan] = detail.members;
    expect(lise).toMatchObject({ saveCounter: 0, answers: [] });
    expect(nurul.saveCounter).toBe(3);
    expect(nurul.answers).toEqual([
      {
        questionId: QUESTIONS.stars,
        numericValue: 5,
        textValue: null,
        selectedOptionIds: null,
      },
      {
        questionId: QUESTIONS.several,
        numericValue: null,
        textValue: null,
        selectedOptionIds: [OPTIONS.d, OPTIONS.f],
      },
    ]);
    expect(tan.answers).toEqual([
      {
        questionId: QUESTIONS.closing,
        numericValue: null,
        textValue: 'Thanks.',
        selectedOptionIds: null,
      },
    ]);
  });

  it('counts each member by answering’s rule and adds the counts up for the review session', () => {
    const detail = detailOf(fourMembers(), {
      [MEMBERS.lise]: COMPLETE,
      [MEMBERS.tan]: [
        savedRow(QUESTIONS.stars, { numericValue: 2 }),
        // An optional answer counts in progress, never as a required one.
        savedRow(QUESTIONS.slider, { numericValue: 7 }),
      ],
    });

    expect(
      detail.members.map(({ progress }) => [
        progress.answered,
        progress.required,
      ]),
    ).toEqual([
      [2, 2],
      [0, 2],
      [0, 2],
      [1, 2],
    ]);
    expect(detail.progress).toEqual({
      answered: 3,
      required: 8,
      answeredCount: 4,
      questionCount: 28,
    });
    expect(detail.members[3].progress.sections).toHaveLength(2);
  });

  it('a required comment that was removed is not counted, and its member is not complete', () => {
    const detail = detailOf(fourMembers(), {
      [MEMBERS.nurul]: [savedRow(QUESTIONS.stars, { numericValue: 4 })],
    });

    expect(detail.members[1].progress).toMatchObject({
      answered: 1,
      required: 2,
    });
  });

  it('a stored comment of white space only is not an answer, whatever the form counted', () => {
    const detail = detailOf(fourMembers(), {
      [MEMBERS.rajesh]: [
        savedRow(QUESTIONS.stars, { numericValue: 4 }),
        savedRow(QUESTIONS.comment, { textValue: '  \n ' }),
      ],
    });

    expect(detail.members[2].progress).toMatchObject({
      answered: 1,
      required: 2,
    });
  });

  it('a member already submitted has its time; the review session is partly submitted and gives the latest of the times', () => {
    const detail = detailOf(
      fourMembers({
        lise: {
          status: 'SUBMITTED',
          submittedAt: new Date('2026-11-25T08:00:00.000Z'),
        },
        tan: {
          status: 'SUBMITTED',
          submittedAt: new Date('2026-11-26T01:30:00.000Z'),
        },
        nurul: { status: 'IN_PROGRESS' },
      }),
      { [MEMBERS.lise]: COMPLETE, [MEMBERS.tan]: COMPLETE },
    );

    expect(detail.state).toBe('PARTLY_SUBMITTED');
    expect(detail.lastSubmittedAt).toBe('2026-11-26T01:30:00.000Z');
    expect(
      detail.members.map(({ status, submittedAt }) => [status, submittedAt]),
    ).toEqual([
      ['SUBMITTED', '2026-11-25T08:00:00.000Z'],
      ['IN_PROGRESS', null],
      ['PENDING', null],
      ['SUBMITTED', '2026-11-26T01:30:00.000Z'],
    ]);
    expect(detail.members[0].answers).toHaveLength(2);
  });

  it('nothing saved is not started with no time of submission; every member submitted is submitted', () => {
    const submitted = {
      status: 'SUBMITTED',
      submittedAt: new Date('2026-11-25T08:00:00.000Z'),
    };

    expect(detailOf()).toMatchObject({
      state: 'NOT_STARTED',
      lastSubmittedAt: null,
    });
    expect(
      detailOf(
        fourMembers({
          lise: submitted,
          nurul: submitted,
          rajesh: submitted,
          tan: submitted,
        }),
      ).state,
    ).toBe('SUBMITTED');
  });

  it('says when the latest of the members’ stored answers was saved, and nothing where none is stored', () => {
    const detail = detailOf(fourMembers(), {
      [MEMBERS.lise]: [
        savedRow(
          QUESTIONS.stars,
          { numericValue: 4 },
          '2026-11-24T10:00:00.000Z',
        ),
      ],
      [MEMBERS.tan]: [
        savedRow(
          QUESTIONS.stars,
          { numericValue: 3 },
          '2026-11-25T16:20:00.000Z',
        ),
        savedRow(
          QUESTIONS.comment,
          { textValue: 'Clear.' },
          '2026-11-25T09:00:00.000Z',
        ),
      ],
    });

    expect(detail.lastSavedAt).toBe('2026-11-25T16:20:00.000Z');
    expect(detailOf().lastSavedAt).toBeNull();
  });

  it('is overdue from the day after the due date in an active cycle while a member is not submitted; never on the due date, and never once every member is submitted', () => {
    const submitted = {
      status: 'SUBMITTED',
      submittedAt: new Date('2026-12-01T08:00:00.000Z'),
    };
    const allSubmitted = fourMembers({
      lise: submitted,
      nurul: submitted,
      rajesh: submitted,
      tan: submitted,
    });
    const oneLeft = fourMembers({
      lise: submitted,
      nurul: submitted,
      rajesh: submitted,
    });

    expect(detailOf(oneLeft, {}, '2026-12-05' as DateOnly).isOverdue).toBe(
      true,
    );
    expect(detailOf(oneLeft, {}, '2026-12-04' as DateOnly).isOverdue).toBe(
      false,
    );
    expect(detailOf(allSubmitted, {}, '2026-12-05' as DateOnly).isOverdue).toBe(
      false,
    );
    expect(
      detailOf(
        fourMembers({}, { status: 'CLOSED' }),
        {},
        '2026-12-05' as DateOnly,
      ).isOverdue,
    ).toBe(false);
  });

  it.each(['CLOSED', 'ARCHIVED'])(
    'in a cycle that is %s, a submitted member has its answers and one that was not submitted has none, with its count all the same',
    (status) => {
      const detail = detailOf(
        fourMembers(
          {
            lise: {
              status: 'SUBMITTED',
              submittedAt: new Date('2026-11-25T08:00:00.000Z'),
            },
            nurul: { status: 'IN_PROGRESS', saveCounter: 2 },
          },
          { status },
        ),
        { [MEMBERS.lise]: COMPLETE, [MEMBERS.nurul]: COMPLETE },
      );

      const [lise, nurul, rajesh] = detail.members;
      expect(detail.cycle.status).toBe(status);
      expect(lise.answers).toHaveLength(2);
      expect(nurul.answers).toEqual([]);
      expect(nurul.progress).toMatchObject({ answered: 2, required: 2 });
      expect(nurul).toMatchObject({ status: 'IN_PROGRESS', saveCounter: 2 });
      expect(rajesh.answers).toEqual([]);
      expect(JSON.stringify(nurul)).not.toContain('Listens first.');
    },
  );

  it('a member without a stored position is a fault that names the column and never the assignment', () => {
    const broken = { ...memberRecord(2), sessionPosition: null };

    expect(() => detailOf([memberRecord(1), broken])).toThrow(
      new StoredValueFault('assignments.session_position'),
    );
  });
});

describe('a review session as the landing page shows it', () => {
  const memberOf = (record: MemberRecord, answered: number) => ({
    summary: toAssignmentSummary(record, {
      surveyTitle: 'Team 360',
      progress: {
        answered,
        required: 2,
        answeredCount: answered,
        questionCount: 3,
        sections: [],
      },
      today: TODAY,
    }),
    position: record.sessionPosition ?? 0,
    lastSavedAt: null,
  });

  it('holds exactly the keys of ReviewSessionSummary: no survey version, no answer and no save counter', () => {
    const [lise, nurul] = fourMembers();
    const members = [memberOf(nurul, 1), memberOf(lise, 2)];

    const summary = toReviewSessionSummary({
      id: SESSION_ID,
      cycle: members[0].summary.cycle,
      surveyTitle: 'Team 360',
      members,
    });

    expectShape<ReviewSessionSummary>(summary, SUMMARY);
    expect(summary.members.map((member) => member.position)).toEqual([1, 2]);
    expect(summary.progress).toEqual({
      answered: 3,
      required: 4,
      answeredCount: 3,
      questionCount: 6,
    });
    expect(summary).toMatchObject({
      state: 'NOT_STARTED',
      isOverdue: false,
      lastSubmittedAt: null,
      lastSavedAt: null,
    });
  });
});
