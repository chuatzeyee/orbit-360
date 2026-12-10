import {
  ANONYMOUS_GROUP_TYPES,
  CYCLE_MINIMUM_FLOOR,
  type Answer,
  type AssignmentDetail,
  type AssignmentProgress,
  type AssignmentStatus,
  type AssignmentSummary,
  type CycleStatus,
  type DateOnly,
  type FeedbackAnonymity,
  type IsoDateTime,
  type RaterGroupType,
  type SurveyDefinition,
} from '@orbit360/contract';
import {
  responseProductDate,
  responseProgress,
  responseStoredAnswer,
  responseVersionIndex,
} from '@orbit360/engine';

/** A reviewer's own review as the database lists it. */
export interface WireMine {
  readonly id: string;
  readonly cycle: {
    readonly id: string;
    readonly name: string;
    readonly status: CycleStatus;
    readonly endDate: DateOnly;
  };
  readonly ratee: { readonly displayName: string };
  readonly raterGroupType: RaterGroupType;
  readonly status: AssignmentStatus;
  readonly submittedAt: IsoDateTime | null;
  /** A review another Google account holds: its status is shown and nothing of its answers. */
  readonly heldByAnotherAccount?: boolean;
  readonly answeredCount?: number | null;
  readonly questionCount?: number;
}

/** The same review opened: with its save counter, its answers and the version it is answered on. */
export interface WireOpened extends WireMine {
  readonly saveCounter: number;
  readonly surveyVersion: { readonly id: string };
  readonly answers: readonly Answer[];
}

/**
 * Whether the group's answers are shown only combined. The database does not
 * send the run's minimum to a reviewer, so the product's floor is stated:
 * the run's own minimum is that or more, never less.
 */
function anonymityOf(group: RaterGroupType): FeedbackAnonymity {
  const isAnonymous = (ANONYMOUS_GROUP_TYPES as readonly string[]).includes(
    group,
  );
  return { isAnonymous, minimum: isAnonymous ? CYCLE_MINIMUM_FLOOR : null };
}

function summaryOf(
  wire: WireMine,
  facts: {
    readonly surveyTitle: string;
    readonly progress: AssignmentProgress;
    readonly today: DateOnly;
  },
): AssignmentSummary {
  const cycle = {
    id: wire.cycle.id,
    name: wire.cycle.name,
    dueDate: wire.cycle.endDate,
    status: wire.cycle.status,
  } as AssignmentSummary['cycle'];
  return {
    id: wire.id as AssignmentSummary['id'],
    cycle,
    surveyTitle: facts.surveyTitle,
    ratee: {
      displayName: wire.ratee.displayName,
      jobTitle: null,
      division: null,
    },
    raterGroupType: wire.raterGroupType,
    anonymity: anonymityOf(wire.raterGroupType),
    status: wire.status,
    submittedAt: wire.submittedAt,
    isOverdue: responseProductDate.isOverdue(
      facts.today,
      cycle,
      wire.status === 'SUBMITTED',
    ),
    progress: facts.progress,
  };
}

/**
 * One review as the list shows it. The list is read without opening any
 * review (the first opening binds a review to the account), so the database
 * gives counts only: how many questions are answered, out of how many. The
 * title of the questionnaire and the count of required questions are known
 * once the review is opened; until then the title is empty and nothing is
 * stated as required, which the page shows as no fraction.
 */
export function listedSummaryOf(
  wire: WireMine,
  today: DateOnly,
  known: { readonly surveyTitle: string } | undefined,
): AssignmentSummary {
  return summaryOf(wire, {
    surveyTitle: known?.surveyTitle ?? '',
    today,
    progress: {
      answered: 0,
      required: 0,
      answeredCount: wire.answeredCount ?? 0,
      questionCount: wire.questionCount ?? 0,
      sections: [],
    },
  });
}

/** One review opened, with the questionnaire it is answered on and the engine's count of its progress. */
export function openedDetailOf(
  wire: WireOpened,
  survey: SurveyDefinition,
  today: DateOnly,
): AssignmentDetail {
  const progress = responseProgress.progressOf(
    responseVersionIndex.indexOf(survey),
    wire.answers.map((answer) =>
      responseStoredAnswer.storedAnswerOf({
        questionId: answer.questionId,
        numericValue: answer.numericValue,
        textValue: answer.textValue,
        selectedOptionIds:
          answer.selectedOptionIds === null
            ? null
            : JSON.stringify(answer.selectedOptionIds),
      }),
    ),
  );
  return {
    ...summaryOf(wire, { surveyTitle: survey.title, progress, today }),
    saveCounter: wire.saveCounter,
    survey,
    answers: wire.answers.map(
      ({ questionId, numericValue, textValue, selectedOptionIds }) => ({
        questionId,
        numericValue,
        textValue,
        selectedOptionIds,
      }),
    ),
    // The platform keeps no pictures for a questionnaire.
    images: [],
  };
}

/** The summary inside a detail: what a submission answers with. */
export function summaryOfDetail(detail: AssignmentDetail): AssignmentSummary {
  const summary: Partial<AssignmentDetail> = { ...detail };
  for (const key of ['saveCounter', 'survey', 'answers', 'images'] as const) {
    delete summary[key];
  }
  return summary as AssignmentSummary;
}
