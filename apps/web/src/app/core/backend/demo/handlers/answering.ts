import type {
  AssignmentDetail,
  LandingPage,
  SaveAnswersRequest,
  SaveAnswersResult,
  SubmitAssignmentRequest,
  SubmitAssignmentResult,
} from '@orbit360/contract';
import {
  cycleDates,
  responseAssignmentMapper,
  responseLandingEntries,
  responseLandingOrder,
  responseProgress,
  responseSortedChanges,
  responseStoredAnswer,
  responseVersionIndex,
} from '@orbit360/engine';
import { read, write } from '../context';
import {
  A_SAVE_COUNTER,
  THE_ANSWERS,
  alreadySubmitted,
  answersOf,
  outOfDate,
  ownedAssignment,
  picturesForRater,
  requireActiveCycle,
  requireSubmittable,
  submittableOf,
  summaryFactsOf,
  versionOfCycle,
  writeSave,
  writeSubmission,
} from '../logic/answering';
import { userOf } from '../logic/people';
import { readBody } from '../logic/request-body';
import type { ModuleRoutes } from '../registry';
import type { AssignmentRow, ReadState } from '../state';

/**
 * Answering, one assignment at a time: the landing page, opening a form,
 * saving the answers that changed and the one final submission. The rater is
 * the signed-in person and nobody a request could name. A save and a
 * submission write no audit entry: the lasting record is the time of
 * submission.
 */

/** An assignment as the engine's mappers read it, with its cycle, its ratee's name and its group's settings. */
export function assignmentRecordOf(
  state: ReadState,
  assignment: AssignmentRow,
): responseAssignmentMapper.AssignmentRecord {
  const cycle = state.cycles.find(({ id }) => id === assignment.cycleId);
  const ratee = userOf(state, assignment.rateeId);
  const group = cycle?.raterGroups.find(
    ({ groupType }) => groupType === assignment.raterGroupType,
  );
  if (!cycle || !ratee || !group) {
    throw new Error(
      'An assignment names a cycle, a person or a group not kept.',
    );
  }
  return {
    id: assignment.id,
    raterGroupType: assignment.raterGroupType,
    status: assignment.status,
    submittedAt:
      assignment.submittedAt === null ? null : new Date(assignment.submittedAt),
    saveCounter: assignment.saveCounter,
    cycle: {
      id: cycle.id,
      name: cycle.name,
      endDate: cycleDates.fromDateOnly(cycle.endDate),
      status: cycle.status,
      surveyVersionId: cycle.surveyVersionId,
    },
    ratee: { displayName: ratee.displayName },
    raterGroup: {
      isAnonymous: group.isAnonymous,
      minResponses: group.minResponses,
    },
  };
}

export const answeringRoutes: ModuleRoutes = {
  // Everything asked of the signed-in person in active cycles, whole and in
  // the one order. The person is the caller and nobody else.
  'GET /assignments/mine': read(
    'SIGNED_IN',
    ({ state, me, today }): LandingPage => {
      const mine = state.assignments.filter(
        (assignment) =>
          assignment.raterId === me.id &&
          state.cycles.find(({ id }) => id === assignment.cycleId)?.status ===
            'ACTIVE',
      );
      const landed = mine.map(
        (assignment): responseLandingEntries.LandedAssignment => {
          const record = assignmentRecordOf(state, assignment);
          const version = state.surveyVersions.find(
            ({ id }) => id === record.cycle.surveyVersionId,
          );
          if (!version) {
            throw new Error(
              'A cycle is bound to a questionnaire version not kept.',
            );
          }
          const stored = state.responses.filter(
            (response) => response.assignmentId === assignment.id,
          );
          return {
            summary: responseAssignmentMapper.toAssignmentSummary(record, {
              surveyTitle: version.definition.title,
              // Counted without reading any comment's text.
              progress: responseProgress.progressOf(
                responseVersionIndex.indexOf(version.definition),
                stored.map(responseStoredAnswer.countedAnswerOf),
              ),
              today,
            }),
            reviewSessionId: assignment.reviewSessionId,
            sessionPosition: assignment.sessionPosition,
            lastSavedAt: stored.reduce<Date | null>((latest, { savedAt }) => {
              const saved = new Date(savedAt);
              return latest === null || saved > latest ? saved : latest;
            }, null),
          };
        },
      );
      return {
        items: responseLandingOrder.inLandingOrder(
          responseLandingEntries.groupIntoEntries(landed),
        ),
        today,
      };
    },
  ),

  // One assignment opened by its rater, for filling in or, once submitted,
  // for reading. What was saved and never submitted is not sent again once
  // the cycle has closed.
  'GET /assignments/:assignmentId': read(
    'SIGNED_IN',
    ({ state, params, me, today }): AssignmentDetail => {
      const assignment = ownedAssignment(state, me, params['assignmentId']);
      if (assignment.status !== 'SUBMITTED') {
        requireActiveCycle(state, assignment);
      }
      const facts = summaryFactsOf(state, assignment, today);
      return responseAssignmentMapper.toAssignmentDetail(
        assignmentRecordOf(state, assignment),
        {
          survey: versionOfCycle(state, assignment.cycleId).definition,
          answers: answersOf(state, assignment.id),
          images: picturesForRater(),
          progress: facts.progress,
          today,
        },
      );
    },
  ),

  // A save of the answers that changed. Those that fit the questionnaire are
  // stored together; each refused one comes back by its question with its
  // reason, in the same success, and never its content.
  'PATCH /assignments/:assignmentId/answers': write(
    'SIGNED_IN',
    (context): SaveAnswersResult => {
      const { state, params, me, now } = context;
      const request = readBody<SaveAnswersRequest>(context.body, {
        saveCounter: A_SAVE_COUNTER,
        answers: THE_ANSWERS,
      });
      const assignment = ownedAssignment(state, me, params['assignmentId']);
      requireActiveCycle(state, assignment);
      if (assignment.status === 'SUBMITTED') {
        throw alreadySubmitted();
      }
      if (assignment.saveCounter !== request.saveCounter) {
        throw outOfDate([assignment.id]);
      }
      const { refused, toStore, toRemove } = responseSortedChanges.sortChanges(
        responseVersionIndex.indexOf(
          versionOfCycle(state, assignment.cycleId).definition,
        ),
        request.answers,
      );
      if (toStore.length + toRemove.length === 0) {
        // Nothing was accepted, so nothing is stored and no time is given.
        return {
          savedAt: null,
          status: assignment.status,
          saveCounter: assignment.saveCounter,
          refused,
        };
      }
      const saved = writeSave(state, assignment, { toStore, toRemove }, now);
      return {
        savedAt: now.toISOString() as SaveAnswersResult['savedAt'],
        status: saved.status,
        saveCounter: saved.saveCounter,
        refused,
      };
    },
  ),

  // The one final submission. It holds no answer: what is submitted is what
  // is stored. A second submission is a success that changes nothing.
  'POST /assignments/:assignmentId/submit': write(
    'SIGNED_IN',
    (context): SubmitAssignmentResult => {
      const { state, params, me, now, today } = context;
      const request = readBody<SubmitAssignmentRequest>(context.body, {
        saveCounter: A_SAVE_COUNTER,
      });
      const assignment = ownedAssignment(state, me, params['assignmentId']);
      requireActiveCycle(state, assignment);
      const summaryOf = (row: AssignmentRow) =>
        responseAssignmentMapper.toAssignmentSummary(
          assignmentRecordOf(state, row),
          summaryFactsOf(state, row, today),
        );
      // Before the counter and the answers are looked at, so that a repeat
      // after a lost answer is never an error.
      if (assignment.status === 'SUBMITTED') {
        return { assignment: summaryOf(assignment), wasAlreadySubmitted: true };
      }
      if (assignment.saveCounter !== request.saveCounter) {
        throw outOfDate([assignment.id]);
      }
      requireSubmittable('ONE', [
        {
          assignmentId: assignment.id,
          check: submittableOf(state, assignment),
        },
      ]);
      return {
        assignment: summaryOf(writeSubmission(state, assignment, now)),
        wasAlreadySubmitted: false,
      };
    },
  ),
};
