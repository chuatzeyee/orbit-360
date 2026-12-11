import {
  REVIEW_SESSION_MAX_MEMBERS,
  type AssignmentId,
  type IsoDateTime,
  type MemberAnswerChanges,
  type MemberRefusalReason,
  type MemberSaveCounter,
  type RefusedMemberAnswer,
  type ReviewSessionDetail,
  type SaveReviewSessionAnswersRequest,
  type SaveReviewSessionAnswersResult,
  type SubmitReviewSessionMemberRequest,
  type SubmitReviewSessionRequest,
  type SubmitReviewSessionResult,
} from '@orbit360/contract';
import {
  cycleDates,
  responseReviewSessionMapper,
  responseReviewSessionState,
  responseSortedChanges,
  responseVersionIndex,
} from '@orbit360/engine';
import { invalid, notFound, refuse } from '../../answers';
import { read, write, type WriteContext } from '../context';
import {
  A_SAVE_COUNTER,
  THE_ANSWERS,
  cycleClosed,
  outOfDate,
  picturesForRater,
  requireSubmittable,
  savedAnswersOf,
  submittableOf,
  versionOfCycle,
  writeSave,
  writeSubmission,
} from '../logic/answering';
import {
  aListOf,
  anId,
  anObjectOf,
  readBody,
  type ListLimits,
} from '../logic/request-body';
import type { ModuleRoutes } from '../registry';
import type {
  AssignmentRow,
  CycleRow,
  ReadState,
  ReviewSessionRow,
  UserRow,
} from '../state';
import { assignmentRecordOf } from './answering';

/**
 * Answering for several people in one form. A review session adds no rule to
 * feedback: every answer is judged, every member saved and every member
 * submitted exactly as on the form for one person. The rater is the signed-in
 * person and nobody a request could name. Nothing here writes an audit entry.
 */

/** A review session with its cycle and its members in the order of their positions. */
interface Opened {
  readonly session: ReviewSessionRow;
  readonly cycle: CycleRow;
  readonly members: readonly AssignmentRow[];
}

/**
 * A review session, found as its rater. One that does not exist, is somebody
 * else's or belongs to a draft cycle is the same `NOT_FOUND`.
 */
function ownedSession(state: ReadState, me: UserRow, id: string): Opened {
  const session = state.reviewSessions.find(
    (each) => each.id === id && each.raterId === me.id,
  );
  const cycle = state.cycles.find((each) => each.id === session?.cycleId);
  if (!session || !cycle || cycle.status === 'DRAFT') {
    throw notFound();
  }
  return {
    session,
    cycle,
    members: state.assignments
      .filter((each) => each.reviewSessionId === session.id)
      .sort((a, b) => (a.sessionPosition ?? 0) - (b.sessionPosition ?? 0)),
  };
}

function requireActive({ cycle }: Opened): void {
  if (cycle.status !== 'ACTIVE') {
    throw cycleClosed();
  }
}

/** The members a request names, looked for among those of the review session and nowhere else. */
function membersNamed(
  { members }: Opened,
  assignmentIds: readonly string[],
): AssignmentRow[] {
  return assignmentIds.map((assignmentId) => {
    const member = members.find(({ id }) => id === assignmentId);
    if (!member) {
      throw refuse(
        'ASSIGNMENT_NOT_IN_REVIEW_SESSION',
        'This request names feedback that is not part of this review session.',
      );
    }
    return member;
  });
}

const EACH_MEMBER_ONCE: ListLimits = {
  min: 1,
  max: REVIEW_SESSION_MAX_MEMBERS,
  distinctBy: (member) =>
    (member as { assignmentId?: unknown } | null)?.assignmentId,
};

const refuseAll = (
  changes: MemberAnswerChanges,
  reason: MemberRefusalReason,
): RefusedMemberAnswer[] =>
  changes.answers.map(({ questionId }) => ({
    assignmentId: changes.assignmentId,
    questionId,
    reason,
  }));

/**
 * The submission of every member not yet submitted, or of the one named in
 * the address: together or not at all. A member already submitted is set
 * aside before its counter or its answers are looked at.
 */
function submit(
  context: WriteContext,
  named: readonly MemberSaveCounter[],
  scope: 'ALL' | 'ONE',
): SubmitReviewSessionResult {
  const { state, params, me, now } = context;
  const opened = ownedSession(state, me, params['reviewSessionId']);
  requireActive(opened);
  const stated = new Map<string, number>(
    named.map(({ assignmentId, saveCounter }) => [assignmentId, saveCounter]),
  );
  membersNamed(opened, [...stated.keys()]);

  const toSubmit = opened.members.filter(
    (member) =>
      member.status !== 'SUBMITTED' &&
      (scope === 'ALL' || stated.has(member.id)),
  );
  // Where every member is submitted together, one that is not named has no stated counter, and so is behind.
  const behind = toSubmit.filter(
    (member) => stated.get(member.id) !== member.saveCounter,
  );
  if (behind.length > 0) {
    throw outOfDate(behind.map(({ id }) => id));
  }
  requireSubmittable(
    scope,
    toSubmit.map((member) => ({
      assignmentId: member.id,
      check: submittableOf(state, member),
    })),
  );
  const submitted = new Map(
    toSubmit.map((member) => [member.id, writeSubmission(state, member, now)]),
  );
  const after = opened.members.map(
    (member) => submitted.get(member.id) ?? member,
  );
  return {
    state: responseReviewSessionState.stateOf(
      after.map(({ status }) => status),
    ),
    submissions: after
      .filter((member) => stated.has(member.id))
      .map((member) => ({
        assignmentId: member.id,
        submittedAt: member.submittedAt as IsoDateTime,
        wasAlreadySubmitted: !submitted.has(member.id),
      })),
  };
}

export const reviewSessionsRoutes: ModuleRoutes = {
  // Never refused because the cycle is closed: it then opens for reading,
  // without what was saved and never submitted.
  'GET /review-sessions/:reviewSessionId': read(
    'SIGNED_IN',
    ({ state, params, me, today }): ReviewSessionDetail => {
      const opened = ownedSession(state, me, params['reviewSessionId']);
      const { cycle } = opened;
      return responseReviewSessionMapper.toReviewSessionDetail(
        {
          id: opened.session.id,
          cycle: {
            id: cycle.id,
            name: cycle.name,
            endDate: cycleDates.fromDateOnly(cycle.endDate),
            status: cycle.status,
            surveyVersionId: cycle.surveyVersionId,
          },
          assignments: opened.members.map((member) => ({
            ...assignmentRecordOf(state, member),
            sessionPosition: member.sessionPosition,
          })),
        },
        {
          survey: versionOfCycle(state, cycle.id).definition,
          answers: new Map(
            opened.members.map((member) => [
              member.id,
              savedAnswersOf(state, member.id),
            ]),
          ),
          today,
          images: picturesForRater(),
        },
      );
    },
  ),

  // One save for several people. What passes is stored in one step; what is
  // refused comes back by member and question with its reason and never its
  // content, and holds back nothing else. A member that is submitted, or
  // whose stated counter is behind, has every answer refused for that reason.
  'PATCH /review-sessions/:reviewSessionId/answers': write(
    'SIGNED_IN',
    (context): SaveReviewSessionAnswersResult => {
      const { state, params, me, now } = context;
      const request = readBody<SaveReviewSessionAnswersRequest>(context.body, {
        members: aListOf(
          anObjectOf({
            assignmentId: anId,
            saveCounter: A_SAVE_COUNTER,
            answers: THE_ANSWERS,
          }),
          EACH_MEMBER_ONCE,
        ),
      });
      const opened = ownedSession(state, me, params['reviewSessionId']);
      requireActive(opened);
      const members = membersNamed(
        opened,
        request.members.map(({ assignmentId }) => assignmentId),
      );
      const index = responseVersionIndex.indexOf(
        versionOfCycle(state, opened.cycle.id).definition,
      );
      const sent = request.members.reduce(
        (count, { answers }) => count + answers.length,
        0,
      );
      if (sent > opened.members.length * index.questions.size) {
        throw invalid(
          'members',
          'Must not hold more answers than the review session has reviewees multiplied by the survey’s questions.',
        );
      }

      let stored = false;
      const refused: RefusedMemberAnswer[] = [];
      const saved = request.members.map((changes, at) => {
        const member = members[at];
        const reason: MemberRefusalReason | null =
          member.status === 'SUBMITTED'
            ? 'ASSIGNMENT_ALREADY_SUBMITTED'
            : member.saveCounter !== changes.saveCounter
              ? 'ASSIGNMENT_OUT_OF_DATE'
              : null;
        if (reason !== null) {
          refused.push(...refuseAll(changes, reason));
          return member;
        }
        const sorted = responseSortedChanges.sortChanges(
          index,
          changes.answers,
        );
        refused.push(
          ...sorted.refused.map((each) => ({
            assignmentId: changes.assignmentId,
            ...each,
          })),
        );
        if (sorted.toStore.length + sorted.toRemove.length === 0) {
          return member;
        }
        stored = true;
        return writeSave(state, member, sorted, now);
      });
      return {
        savedAt: stored ? (now.toISOString() as IsoDateTime) : null,
        members: saved.map(({ id, status, saveCounter }) => ({
          assignmentId: id,
          status,
          saveCounter,
        })),
        refused,
      };
    },
  ),

  // "Submit feedback": every member not yet submitted, together or not at all.
  'POST /review-sessions/:reviewSessionId/submit': write(
    'SIGNED_IN',
    (context): SubmitReviewSessionResult => {
      const request = readBody<SubmitReviewSessionRequest>(context.body, {
        members: aListOf(
          anObjectOf({ assignmentId: anId, saveCounter: A_SAVE_COUNTER }),
          EACH_MEMBER_ONCE,
        ),
      });
      return submit(context, request.members, 'ALL');
    },
  ),

  // "Submit for one reviewee": the one member named in the address.
  'POST /review-sessions/:reviewSessionId/members/:assignmentId/submit': write(
    'SIGNED_IN',
    (context): SubmitReviewSessionResult => {
      const { saveCounter } = readBody<SubmitReviewSessionMemberRequest>(
        context.body,
        { saveCounter: A_SAVE_COUNTER },
      );
      const assignmentId = context.params['assignmentId'] as AssignmentId;
      return submit(context, [{ assignmentId, saveCounter }], 'ONE');
    },
  ),
};
