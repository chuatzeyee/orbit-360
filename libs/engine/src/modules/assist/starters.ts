import type { DraftContent } from '../survey/definition/draft-rules';
import { draftOfImport, type QuestionnaireImport } from './import';

/**
 * Three starter questionnaires. The wording is Orbit's own, written for
 * this product and taken from no published instrument. Every rating is one
 * idea a colleague can see, with no pronoun, so the same words serve a self
 * review. A starter becomes an ordinary draft, edited before it is
 * published.
 */

export const STARTER_KEYS = ['WORKING_TOGETHER', 'LEADING', 'SHORT'] as const;
export type StarterKey = (typeof STARTER_KEYS)[number];

type Row = readonly [title: string, text: string];

const section = (
  name: string,
  kind: 'RATING' | 'TEXT',
  rows: readonly Row[],
): QuestionnaireImport['sections'][number] => ({
  name,
  questions: rows.map(([title, text]) => ({
    kind,
    title,
    text,
    category: name,
  })),
});

const WORKING_TOGETHER: QuestionnaireImport = {
  title: 'Working together',
  sections: [
    section('Communication', 'RATING', [
      ['Timely updates', 'Tells people what they need to know in time to act on it'],
      ['Listening', 'Lets others finish before giving a view'],
      ['Plain writing', 'Writes messages that are understood on first reading'],
    ]),
    section('Reliability', 'RATING', [
      ['Commitments', 'Does what was agreed by the time agreed'],
      ['Early warning', 'Says early when something will be late'],
      ['Care with detail', 'Hands over work that needs little correction'],
    ]),
    section('Working with others', 'RATING', [
      ['Shares knowledge', 'Explains how something was done so that others can do it'],
      ['Helps', 'Gives time to a colleague who is stuck'],
      ['Disagreement', 'Raises disagreement respectfully'],
    ]),
    section('Growth', 'RATING', [
      ['Uses feedback', 'Acts on feedback received'],
      ['Learns', 'Picks up a new skill when the work needs it'],
      ['Owns mistakes', 'Admits a mistake without being asked'],
    ]),
    section('Comments', 'TEXT', [
      ['Keep doing', 'What should this person keep doing? Give one example'],
      ['Do differently', 'What one thing could this person do differently? Describe a situation'],
    ]),
  ],
};

const LEADING: QuestionnaireImport = {
  title: 'Leading a team',
  sections: [
    section('Direction', 'RATING', [
      ['Priorities', 'Makes clear which work matters most this month'],
      ['Reasons', 'Explains the reason behind a decision'],
      ['Expectations', 'Says what a good result looks like before work starts'],
    ]),
    section('Support', 'RATING', [
      ['Available', 'Makes time when a team member asks for help'],
      ['Obstacles', 'Clears obstacles the team cannot clear alone'],
      ['Credit', 'Gives credit to the person who did the work'],
    ]),
    section('Decisions', 'RATING', [
      ['Timely', 'Decides in time for the team to act'],
      ['Hears views', 'Asks for other views before deciding'],
      ['Owns outcomes', 'Owns a decision that turned out badly'],
    ]),
    section('Team climate', 'RATING', [
      ['Bad news', 'Responds calmly to bad news'],
      ['Fairness', 'Applies the same standards to everyone in the team'],
      ['Workload', 'Notices when someone has too much work'],
    ]),
    section('Developing people', 'RATING', [
      ['Feedback', 'Gives feedback that names a specific situation'],
      ['Stretch', 'Offers work that helps a person grow'],
      ['Direction of travel', 'Talks with each person about where they want to go'],
    ]),
    section('Comments', 'TEXT', [
      ['Helps most', 'What does this person do as a manager that helps you most? Give one example'],
      ['Start or stop', 'What could this person start or stop doing as a manager? Describe a situation'],
    ]),
  ],
};

const SHORT: QuestionnaireImport = {
  title: 'Short check',
  sections: [
    section('Work', 'RATING', [
      ['Dependable', 'Can be counted on to deliver'],
      ['Clear', 'Communicates clearly'],
      ['Improves', 'Looks for a better way to do the work'],
    ]),
    section('People', 'RATING', [
      ['Under pressure', 'Is easy to work with under pressure'],
      ['Other views', 'Takes other views into account'],
      ['Respect', 'Treats people with respect'],
    ]),
    section('Comments', 'TEXT', [
      ['Keep', 'One thing to keep doing'],
      ['Change', 'One thing to change'],
    ]),
  ],
};

/** Each starter in the small shape a pasted result also takes. */
export const STARTERS: Readonly<Record<StarterKey, QuestionnaireImport>> = {
  WORKING_TOGETHER,
  LEADING,
  SHORT,
};

export const STARTER_NAMES: Readonly<Record<StarterKey, string>> = {
  WORKING_TOGETHER: 'Working together',
  LEADING: 'Leading a team',
  SHORT: 'Short check',
};

/** A starter as the draft a save sends. */
export function starterDraft(key: StarterKey): DraftContent {
  return draftOfImport(STARTERS[key]);
}
