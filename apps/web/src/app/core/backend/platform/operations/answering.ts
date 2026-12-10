import type {
  AnswerChange,
  AssignmentDetail,
  IsoDateTime,
  LandingPage,
  SaveAnswersResult,
  SubmitAssignmentResult,
  SurveyDefinition,
} from '@orbit360/contract';
import {
  cycleDates,
  responseLandingEntries,
  responseLandingOrder,
  responseSortedChanges,
  responseVersionIndex,
} from '@orbit360/engine';
import { Refusal } from '../../demo/answers';
import {
  listedSummaryOf,
  openedDetailOf,
  summaryOfDetail,
  type WireMine,
  type WireOpened,
} from '../adapters/answering';
import { definitionOfText } from '../adapters/surveys';
import { fieldsOf, type Asked, type Built } from '../context';

const assignmentId = (asked: Asked) => ({
  assignment_id: asked.params['assignmentId'],
});

/** What is remembered of a review once it was opened: its questionnaire, which never changes. */
interface Known {
  readonly surveyTitle: string;
  readonly survey: SurveyDefinition;
}

const knownKey = (id: string): string => `assignment:${id}`;
const versionKey = (id: string): string => `survey-version:${id}`;

/** A frozen version's questionnaire. Read once: a version never changes. */
async function versionOf(
  asked: Asked,
  versionId: string,
): Promise<SurveyDefinition> {
  const held = asked.memory.get(versionKey(versionId));
  if (held) {
    return held as SurveyDefinition;
  }
  const read = await asked.call<{ readonly canonicalText: string }>(
    'survey_version',
    { version_id: versionId },
  );
  const definition = definitionOfText(read.canonicalText);
  asked.memory.set(versionKey(versionId), definition);
  return definition;
}

/**
 * The reviews asked of the caller. No review is opened to list it: opening
 * binds a review to the account, and looking at a list must not.
 */
export const myAssignments: Built = async (asked): Promise<LandingPage> => {
  const today = cycleDates.todayInProductTime(asked.now);
  const listed = await asked.call<{ readonly items: readonly WireMine[] }>(
    'my_assignments',
  );
  return {
    items: responseLandingOrder.inLandingOrder(
      responseLandingEntries.groupIntoEntries(
        listed.items.map((wire) => ({
          summary: listedSummaryOf(
            wire,
            today,
            asked.memory.get(knownKey(wire.id)) as Known | undefined,
          ),
          reviewSessionId: null,
          sessionPosition: null,
          lastSavedAt: null,
        })),
      ),
    ),
    today,
  };
};

async function opened(asked: Asked): Promise<AssignmentDetail> {
  const wire = await asked.call<WireOpened>(
    'my_assignment',
    assignmentId(asked),
  );
  // What was saved and never submitted is not shown again once the run has closed.
  if (wire.status !== 'SUBMITTED' && wire.cycle.status !== 'ACTIVE') {
    throw new Refusal(
      'ASSIGNMENT_CYCLE_CLOSED',
      'This cycle is closed. Feedback can no longer be given.',
    );
  }
  const survey = await versionOf(asked, wire.surveyVersion.id);
  asked.memory.set(knownKey(wire.id), {
    surveyTitle: survey.title,
    survey,
  } satisfies Known);
  return openedDetailOf(
    wire,
    survey,
    cycleDates.todayInProductTime(asked.now),
  );
}

export const myAssignment: Built = opened;

/**
 * A save of the answers that changed. The engine sorts them first against
 * the questionnaire: those that fit are sent and stored together, and each
 * that does not comes back by its question with its reason, never its
 * content. The database judges what is sent once more.
 */
export const saveAnswers: Built = async (asked): Promise<SaveAnswersResult> => {
  const body = fieldsOf(asked.body);
  const changes = (
    Array.isArray(body['answers']) ? body['answers'] : []
  ) as AnswerChange[];
  const id = asked.params['assignmentId'];
  if (!asked.memory.has(knownKey(id))) {
    // The questionnaire is needed to sort the changes: the review is read once.
    await opened(asked);
  }
  const known = asked.memory.get(knownKey(id)) as Known;
  const { refused } = responseSortedChanges.sortChanges(
    responseVersionIndex.indexOf(known.survey),
    changes,
  );
  const turnedAway = new Set<string>(refused.map(({ questionId }) => questionId));
  const accepted = changes.filter(
    ({ questionId }) => !turnedAway.has(questionId),
  );
  if (accepted.length === 0 && refused.length > 0) {
    // Nothing was accepted, so nothing is stored and no time is given.
    const now = await opened(asked);
    return {
      savedAt: null,
      status: now.status,
      saveCounter: now.saveCounter,
      refused,
    };
  }
  const saved = await asked.call<{
    readonly saveCounter: number;
    readonly status: SaveAnswersResult['status'];
  }>('save_answers', {
    ...assignmentId(asked),
    answers: JSON.stringify(accepted),
    save_counter: body['saveCounter'],
  });
  return {
    savedAt: asked.now.toISOString() as IsoDateTime,
    status: saved.status,
    saveCounter: saved.saveCounter,
    refused,
  };
};

/**
 * The one final submission. What is submitted is what is stored. A second
 * submission is a success that changes nothing, so that a repeat after a
 * lost answer is never an error.
 */
export const submitAssignment: Built = async (
  asked,
): Promise<SubmitAssignmentResult> => {
  let wasAlreadySubmitted = false;
  try {
    await asked.call('submit_assignment', assignmentId(asked));
  } catch (thrown) {
    if (
      !(thrown instanceof Refusal) ||
      thrown.code !== 'ASSIGNMENT_ALREADY_SUBMITTED'
    ) {
      throw thrown;
    }
    wasAlreadySubmitted = true;
  }
  return {
    assignment: summaryOfDetail(await opened(asked)),
    wasAlreadySubmitted,
  };
};
