import type {
  Answer,
  AssignmentProgress,
  ReviewSessionDetail,
  ReviewSessionMemberSummary,
  ReviewSessionSummary,
  SaveReviewSessionAnswersResult,
  SurveyImageForRater,
  SubmitReviewSessionResult,
} from '@orbit360/contract';
import type { Shape } from '../../../../test/expect-shape';

/**
 * TEST SUPPORT ONLY: the keys of the contract types of the routes, and
 * of a review session on the landing page, written out once for the specs
 * that hold an answer to exactly those keys.
 */

const PROGRESS: Shape<AssignmentProgress> = {
  answered: true,
  required: true,
  answeredCount: true,
  questionCount: true,
  sections: {
    sectionId: true,
    name: true,
    answered: true,
    required: true,
    answeredCount: true,
    questionCount: true,
  },
};
const MEMBER_SUMMARY: Shape<ReviewSessionMemberSummary> = {
  assignmentId: true,
  position: true,
  ratee: { displayName: true, jobTitle: true, division: true },
  raterGroupType: true,
  anonymity: { isAnonymous: true, minimum: true },
  status: true,
  submittedAt: true,
  progress: PROGRESS,
};
const ANSWER: Shape<Answer> = {
  questionId: true,
  numericValue: true,
  textValue: true,
  selectedOptionIds: true,
};

/** A picture as an opened assignment or review session carries it. */
export const IMAGE: Shape<SurveyImageForRater> = {
  id: true,
  surveyId: true,
  target: { kind: true, id: true },
  position: true,
  altText: true,
  caption: true,
  contentType: true,
  byteSize: true,
  width: true,
  height: true,
  revision: true,
  contentUrl: true,
};

export const SUMMARY: Shape<ReviewSessionSummary> = {
  id: true,
  cycle: { id: true, name: true, dueDate: true, status: true },
  surveyTitle: true,
  state: true,
  isOverdue: true,
  progress: {
    answered: true,
    required: true,
    answeredCount: true,
    questionCount: true,
  },
  lastSubmittedAt: true,
  lastSavedAt: true,
  members: MEMBER_SUMMARY,
};
export const DETAIL: Shape<ReviewSessionDetail> = {
  ...SUMMARY,
  survey: true,
  members: { ...MEMBER_SUMMARY, saveCounter: true, answers: ANSWER },
  images: IMAGE,
};
export const SAVE_RESULT: Shape<SaveReviewSessionAnswersResult> = {
  savedAt: true,
  members: { assignmentId: true, status: true, saveCounter: true },
  refused: { assignmentId: true, questionId: true, reason: true },
};
export const SUBMIT_RESULT: Shape<SubmitReviewSessionResult> = {
  state: true,
  submissions: {
    assignmentId: true,
    submittedAt: true,
    wasAlreadySubmitted: true,
  },
};
