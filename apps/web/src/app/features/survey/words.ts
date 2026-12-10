// The sentences that are this feature's own: the states of
// its pages, the notices of the form, and what is said round saving and submitting.
// The opening sentence of My feedback is in landing/landing-sentence.ts. The sentences
// about anonymity, the status vocabulary and the words for counts are the and are
// not here.

import type { RaterGroupType } from '@orbit360/contract';
import type { Group } from '../../shared/ui';
import { countWord, numberWord } from './stand-ins/words';

/** "{Three} answers are", "One answer is": a count that opens a sentence, with its noun and verb. */
function counted(count: number, one: string, many: string): string {
  return `${countWord(count)} ${count === 1 ? one : many}`;
}

/** What to do about a failure that may pass, with the reference to quote where there is one. */
export function tryAgainOrQuote(requestId: string | null): string {
  return requestId
    ? `Try again. If it keeps happening, quote this reference: ${requestId}.`
    : 'Try again. If it keeps happening, check your connection.';
}

/** The reference of a failure that trying again will not cure; '' where there is none. */
export function quote(requestId: string | null): string {
  return requestId
    ? `If you report it, quote this reference: ${requestId}.`
    : '';
}

export const BACK_TO_MY_SURVEYS = 'Back to My feedback';
export const TRY_AGAIN = 'Try again';

// ─── My surveys ─────────────────────────────────────────────────────────────

export const MY_SURVEYS = {
  title: 'My feedback',
  loading: 'Loading your feedback',
  failed: 'Your forms could not be loaded.',
} as const;

/** The title of an entry: whom the feedback is for, or that it is the self-assessment. */
export function entryTitle(rateeName: string, self: boolean): string {
  return self ? 'Self-assessment' : `Feedback for ${rateeName}`;
}

/** The one action of an entry that is still to do, named for what it does. */
export function entryAction(started: boolean, self: boolean): string {
  return `${started ? 'Continue' : 'Start'} ${self ? 'self-assessment' : 'feedback'}`;
}

export const READ_WHAT_YOU_SENT = 'Read what you sent';

/** Under the due date: the days left, counted from the server's own today; '' once the date has passed. */
export function daysLeft(days: number | null): string {
  if (days === null || days < 0) {
    return '';
  }
  if (days === 0) {
    return 'Due today';
  }
  return days === 1 ? '1 day left' : `${days} days left`;
}

/** Under the figure of an entry: "4 of 12 required answers". `figure` is already "4 of 12". */
export function requiredAnswers(figure: string): string {
  return `${figure} required answers`;
}

/** Progress over every question, required or optional: "4 of 111 answered". `figure` is already "4 of 111". */
export function questionsAnswered(figure: string): string {
  return `${figure} answered`;
}

// ─── The form ───────────────────────────────────────────────────────────────

export const FORM = {
  loading: 'Loading form',
  failedToLoad: 'The form could not be loaded.',
  notFound: 'Form not found',
  notFoundNext: 'It may have been removed. Check the address.',
  cycleClosed: 'This review has closed.',
  cycleClosedNext: 'This feedback was not submitted and will not be counted.',
  cannotBeShown: 'This form cannot be shown.',
  cannotBeShownNext: 'Your saved answers are kept.',
  closedWhileEditing:
    'This review has closed, so nothing more can be submitted.',
  closedWhileEditingNext:
    'What you saved was not submitted and will not be counted.',
  cannotSave: 'Your latest answers could not be saved.',
  cannotSaveNext: 'Reload the page to carry on.',
  answerNeeded: 'Answer needed',
  answerRefused: 'Not saved. Change the answer to try again.',
  savesAsYouGo: 'Your answers save as you go.',
  noAnswerRequired: 'No answer is required.',
  onceSubmitted: 'Submitted feedback cannot be changed.',
  opensWhen: 'Opens when every required answer is in.',
  submit: 'Submit feedback',
  keepEditing: 'Keep editing',
  showUnanswered: 'Show unanswered questions',
  notSavedSoNotSubmitted:
    'Your answers could not be saved, so nothing was submitted.',
  notSavedSoNotSubmittedNext: 'They are still on this page. Try again.',
  notSubmitted: 'Your feedback could not be submitted.',
  notSubmittedNext: 'Try again.',
} as const;

/** Beneath "Not saved": how many answers the server does not hold. */
export function notSavedNote(count: number): string {
  return `${counted(count, 'answer is', 'answers are')} not saved yet. Keep this page open.`;
}

/** After the figure above "Submit feedback": "27 required answers to go". */
export function answersToGo(left: number): string {
  return left === 1 ? 'required answer to go' : 'required answers to go';
}

/** In that figure's place once nothing is missing. */
export function allRequiredIn(required: number): string {
  if (required === 0) {
    return FORM.noAnswerRequired;
  }
  return required === 1
    ? 'The one required answer is in.'
    : `All ${required} required answers are in.`;
}

/** The due date, or, once the server says the feedback is overdue, that it was due and can still be submitted. */
export function dueLine(dueDate: string, isOverdue: boolean): string {
  return isOverdue
    ? `Was due ${dueDate}. You can still submit it.`
    : `Due ${dueDate}`;
}

/** The title of the summary, where a stored answer was found not to fit its question. */
export const ANSWERS_DO_NOT_FIT =
  'Some answers do not fit their questions, so nothing was submitted.';

/** The title of the summary of missing answers. */
export function stillMissing(count: number): string {
  return `${counted(count, 'required answer is', 'required answers are')} still missing.`;
}

/** The title of the reminder after a section was left: its required answers still missing. */
export function missingInSection(count: number, section: string): string {
  return `${counted(count, 'required answer is', 'required answers are')} still missing in ${section}.`;
}

/** How many optional questions have no answer, in a section where one is named. */
export function optionalNoAnswer(count: number, section?: string): string {
  const where = section ? ` in ${section}` : '';
  return count === 1
    ? `One optional question${where} has no answer.`
    : `${countWord(count)} optional questions${where} have no answer.`;
}

/** A required part and an optional part of a title, as one or two sentences. */
export function unansweredTitle(required: string, optional: string): string {
  return [required, optional].filter(Boolean).join(' ');
}

/** In the dialog, under the count of optional questions without an answer. */
export function canStillAnswer(count: number): string {
  return `You can still answer ${count === 1 ? 'it' : 'them'} before you submit.`;
}

/** One optional entry of a summary: the same as a required one, marked as optional. */
export function optionalEntry(
  section: string,
  number: number,
  title: string,
): string {
  return `${missingEntry(section, number, title)}, optional`;
}

/** One entry of that summary: the section, then the question by its number and its short name. */
export function missingEntry(
  section: string,
  number: number,
  title: string,
): string {
  return `${section}: question ${number}, ${title}`;
}

/** The question the dialog asks before a submission. */
export function submitQuestion(rateeName: string, self: boolean): string {
  return self
    ? 'Submit your self-assessment?'
    : `Submit feedback for ${rateeName}?`;
}

/** The title of a form: whom the feedback is for, or that it is the self-assessment. */
export function formTitle(rateeName: string, self: boolean): string {
  return self ? 'Your self-assessment' : `Feedback for ${rateeName}`;
}

// ─── After submitting ───────────────────────────────────────────────────────

/** The opening sentence of the confirmation page. */
export function submittedSentence(rateeName: string, self: boolean): string {
  return self
    ? 'Your self-assessment has been submitted.'
    : `Your feedback for ${rateeName} has been submitted.`;
}

/** When it was submitted, and that it is final. `when` is already in product time. */
export function submittedAndFinal(when: string): string {
  return `Submitted ${when}. It cannot be changed.`;
}

export const CONFIRMATION = {
  loading: 'Loading confirmation',
  failed: 'The confirmation could not be loaded.',
  whatWasSubmitted: 'What was submitted',
  everything: 'You have submitted everything asked of you.',
  stillToDo: 'Still to do',
} as const;

/** The next thing still to do, in a sentence: whose feedback it is, and when it is due. `due` is already a date in words. */
export function nextAssignment(
  rateeName: string,
  self: boolean,
  due: string,
): string {
  return self
    ? `Your self-assessment is due ${due}.`
    : `Your feedback for ${rateeName} is due ${due}.`;
}

/** The same, where the next thing is a review session. */
export function nextReviewSession(reviewees: number, due: string): string {
  return `Your feedback for ${numberWord(reviewees)} reviewees is due ${due}.`;
}

/** The side head over what is still to do: "One thing left", "Three things left". */
export function thingsLeft(count: number): string {
  return `${counted(count, 'thing', 'things')} left`;
}

// ─── The Luminous pages ──────────────

/** The rater's relationship as a group chip says it, from the reviewer's side. */
export function relationshipChip(group: RaterGroupType): string {
  switch (group) {
    case 'SELF':
      return 'Self-assessment';
    case 'MANAGER':
      return 'Reports to you';
    case 'PEER':
      return 'Your peer';
    case 'DIRECT_REPORT':
      return 'Your manager';
  }
}

/** The group a rater group is drawn in: its hue and glyph. */
export function groupOf(group: RaterGroupType): Group {
  switch (group) {
    case 'SELF':
      return 'self';
    case 'MANAGER':
      return 'manager';
    case 'PEER':
      return 'peer';
    case 'DIRECT_REPORT':
      return 'report';
  }
}

/** The greeting at the top of My feedback, by the hour of the day in product time. */
export function greeting(hour: number): string {
  if (hour < 12) {
    return 'Good morning';
  }
  return hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** The hour of the day in product time, 0 to 23, of a moment. */
export function productHour(at: Date): number {
  const hour = new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric',
    hourCycle: 'h23',
    timeZone: 'Etc/GMT-8',
  }).format(at);
  return Number(hour) % 24;
}

/** "3 forms", "1 form". */
export function forms(count: number): string {
  return count === 1 ? '1 form' : `${count} forms`;
}

export const MY_FEEDBACK = {
  toDo: 'To do',
  submitted: 'Submitted',
  caughtUp: 'Nothing to answer',
  caughtUpNext: 'New forms appear here when a review starts.',
  tips: 'Useful feedback',
  formsDone: 'submitted',
} as const;

/** Three habits of useful feedback: interface copy, no data behind it. */
export const TIPS = [
  {
    icon: 'category',
    tone: 'royal',
    lead: 'Be specific.',
    text: 'Name a moment: “in the October design review” beats “always”.',
  },
  {
    icon: 'develop',
    tone: 'iris',
    lead: 'Say what to keep and what to try.',
    text: 'One of each is plenty.',
  },
  {
    icon: 'hidden-strength',
    tone: 'emerald',
    lead: 'Rate what you have seen.',
    text: 'Where you have not seen it, say so in a comment.',
  },
] as const;

/** The visibility chip of a form's session bar, in the relationship's words. */
export function visibility(
  group: RaterGroupType,
  isAnonymous: boolean,
): string {
  if (group === 'SELF') {
    return 'Shown as your own';
  }
  return `${relationshipChip(group)}: your name is ${isAnonymous ? 'not shown' : 'shown'}`;
}
