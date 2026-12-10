// The sentences that are the form of a review session's own,
// beside those it shares with the form for one reviewee (../words.ts).
//
// The functions of the first block are the sentences about anonymity in the
// forms the design gives for this screen: a reviewee's head,
// the dialog before submitting and the confirmation. The forms ../stand-ins/words.ts holds are the
// longer ones of the form for one reviewee.

import type {
  FeedbackAnonymity,
  RaterGroupType,
  ReviewSessionState,
} from '@orbit360/contract';
import { countWord, numberWord, relationship } from '../stand-ins/words';

// ─── What the product says about anonymity, as this screen says it ──────────

/** A reviewee's head on the form: "Your peer." How answers are shown is said once, in the notes beside the sections. */
export function headLine(group: RaterGroupType): string {
  return relationship(group);
}

/** The group a reviewee is named under in the dialog before submitting. */
export function shownAs(
  group: RaterGroupType,
  anonymity: FeedbackAnonymity,
): string {
  if (!anonymity.isAnonymous) {
    return 'Shown with your name';
  }
  return group === 'DIRECT_REPORT'
    ? 'Combined with other direct reports’ answers'
    : 'Combined with other peers’ answers';
}

// ─── Counts of reviewees ────────────────────────────────────────────────────

/** "two reviewees", "four reviewees". A review session never has one. */
export function reviewees(count: number): string {
  return `${numberWord(count)} reviewees`;
}

/** The heading of the form and of its entry on My feedback. */
export function feedbackFor(count: number): string {
  return `Feedback for ${reviewees(count)}`;
}


// ─── The form ───────────────────────────────────────────────────────────────

export const REVIEW_SESSION = {
  title: 'Give feedback',
  notFound: 'Review session not found',
  notFoundNext: 'It may have been removed. Check the address.',
  band: 'Reviewees',
  relationships: 'Reviewees and your relationship to each',
  submitted: 'Submitted',
  notSubmitted: 'Not submitted',
  notCounted: 'Not submitted. This feedback was not counted.',
  cannotBeShownHere: 'This question cannot be shown here.',
  nothingChosen: 'Nothing chosen yet',
  submitOne: 'Submit for one reviewee',
  submitOneButton: 'Submit',
  nothingSubmitted: 'Nothing was submitted.',
  notSubmittedNow: 'Still to submit',
  onceSubmitted: 'Submitted feedback cannot be changed.',
} as const;

/** Said when a reviewee's entry in the band is pressed and nothing is missing for them. */
export function everyAnswerIn(name: string): string {
  return `Every required answer for ${name} is in.`;
}

/** After "Required.": "Answered for both.", "Answered for all four." */
export function answeredForAll(count: number): string {
  return count === 2
    ? 'Answered for both.'
    : `Answered for all ${numberWord(count)}.`;
}

/** After "Required.": "Still needed for Nurul Hartley and Lise Jo Hurst." */
export function stillNeededFor(names: string): string {
  return `Still needed for ${names}.`;
}

/** One reviewee's count, as their entry in the band is named: "6 of 12 required answers". */
export function countInWords(answered: number, required: number): string {
  return required === 0
    ? 'No answer is required'
    : `${answered} of ${required} required answers`;
}

/** One reviewee's progress over every question, required or optional: "6 of 111 answered". */
export function answeredInWords(answered: number, questions: number): string {
  return `${answered} of ${questions} answered`;
}

function missing(count: number): string {
  return `${countWord(count)} required ${count === 1 ? 'answer is' : 'answers are'}`;
}

/** The title of the list of missing answers, after a section was left. */
export function missingIn(count: number, section: string): string {
  return `${missing(count)} still missing in ${section}.`;
}

/** The same, after an attempt to submit one reviewee. */
export function missingFor(count: number, name: string): string {
  return `${missing(count)} still missing for ${name}.`;
}

/** One entry of that list: the question by its number, and the reviewee. */
export function gapEntry(number: number, name: string): string {
  return `Question ${number}, ${name}`;
}

/** One optional entry of that list: the question by its number, and who has no answer to it. */
export function optionalGapEntry(number: number, names: string): string {
  return `Question ${number}, optional, no answer for ${names}`;
}

/** At the foot of a section, before it is left: what is missing in it, and where the first gap is. */
export function footNote(count: number, number: number, name: string): string {
  return `${missing(count)} missing in this section. The first is question ${number}, ${name}.`;
}

/** "Section 2 of 6". */
export function sectionOf(at: number, count: number): string {
  return `Section ${at} of ${count}`;
}

// ─── Submitting ─────────────────────────────────────────────────────────────

/** The question the dialog asks: for one reviewee by name, for several by their number. */
export function submitFor(names: readonly string[]): string {
  return names.length === 1
    ? `Submit feedback for ${names[0]}?`
    : `Submit feedback for ${reviewees(names.length)}?`;
}

/** The accessible name of a reviewee's own submit button. */
export function submitOneFor(name: string): string {
  return `Submit feedback for ${name}`;
}

/** Said once a submission has been confirmed for some of the reviewees. */
export function submittedFor(names: string): string {
  return `Feedback for ${names} submitted.`;
}

/** The opening sentence once every reviewee is submitted. */
export function allSubmitted(count: number): string {
  return `Your feedback for ${reviewees(count)} has been submitted.`;
}

/** The state of a review session part of whose reviewees are submitted. */
export function submittedForSome(submitted: number, of: number): string {
  return `Submitted for ${submitted} of ${of}`;
}

/** The one action a review session offers on My surveys and after a submission. */
export function sessionAction(state: ReviewSessionState): string {
  switch (state) {
    case 'NOT_STARTED':
      return 'Start feedback';
    case 'IN_PROGRESS':
    case 'PARTLY_SUBMITTED':
      return 'Continue feedback';
    case 'SUBMITTED':
      return 'Read what you sent';
  }
}
