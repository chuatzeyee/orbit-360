import { DESIGN_BLOCK_KINDS } from '@orbit360/contract';
import { BLANK_REPORT_DESIGN } from '../report-design/defaults/blank-design';
import type { QuestionnaireImport } from './import';
import { STARTERS } from './starters';

/**
 * Prompts an administrator copies into whatever AI tool they already have,
 * built on the device from two or three fields. Orbit calls no model. Orbit
 * adds nothing of the organisation to a prompt; what the administrator types
 * goes in as typed, so a field that seems to name a person is refused: an
 * e-mail address, a title before a name, or a full name in capitals. This is
 * a rule over text and can miss a name.
 */

export const PROMPT_LIMITS = {
  field: 300,
  questionsMin: 6,
  questionsMax: 30,
  pagesMin: 1,
  pagesMax: 12,
  colours: 3,
  /** The most characters of a whole prompt. */
  characters: 12_000,
} as const;

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const TITLE_AND_NAME = /\b(?:Mr|Mrs|Ms|Mdm|Dr|Prof)\.?\s+[A-Z]/;

/**
 * Capitalised words that are a role, a team or a value far more often than
 * part of a person's name: "Senior Engineer", "Human Resources".
 */
const ROLE_WORDS = new Set(
  `senior junior lead principal chief head deputy vice assistant associate managing general executive
  manager director officer engineer developer designer analyst consultant specialist coordinator
  technician administrator architect scientist researcher writer editor nurse doctor teacher lecturer
  president partner founder owner intern trainee apprentice staff team group unit division branch department
  board committee council office centre center customer client service services support success sales
  marketing finance accounting legal human resources people talent operations product project
  program data software hardware quality safety security risk compliance audit research development design
  business strategy supply chain logistics procurement communications public relations information technology
  emergency clinical medical care focus ownership writing clear plain calm respect trust integrity teamwork
  excellence innovation delivery management review reviews peer orbit singapore`
    .split(/\s+/)
    .filter((word) => word !== ''),
);
const PARTICLE = /^(?:bin|binte|bte|s\/o|d\/o|a\/l|a\/p)$/;

/** Two words in capitals one after the other, or joined by a particle, neither a word of a role. */
function holdsAFullName(text: string): boolean {
  const words = text.split(/\s+/).map((word) => word.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''));
  const isName = (word: string | undefined): boolean =>
    word !== undefined &&
    /^\p{Lu}\p{Ll}+$/u.test(word) &&
    !ROLE_WORDS.has(word.toLowerCase());
  return words.some((word, at) => {
    if (!isName(word)) {
      return false;
    }
    const next = words[at + 1];
    // The first word of a field is in capitals whatever it is.
    const opens = at === 0;
    if (next !== undefined && PARTICLE.test(next.toLowerCase())) {
      return isName(words[at + 2]);
    }
    return isName(next) && (!opens || isName(words[at + 2]) || words.length === 2);
  });
}

/** Whether a field seems to name a person: it may not go into a prompt. */
export function namesAPerson(text: string): boolean {
  return EMAIL.test(text) || TITLE_AND_NAME.test(text) || holdsAFullName(text);
}

/** The colours typed that are not a hash and six digits: said, so that none is left out unsaid. */
export function coloursNotTaken(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .filter((colour) => colour !== '' && !isColour(colour.toLowerCase()));
}

const oneLine = (text: string): string =>
  text.replace(/\s+/g, ' ').trim().slice(0, PROMPT_LIMITS.field);

const between = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : min)));

/** A small valid example of the shape a questionnaire is pasted in, from the first starter. */
export function questionnaireFormat(): QuestionnaireImport {
  const starter = STARTERS.WORKING_TOGETHER;
  const first = starter.sections[0];
  const comments = starter.sections[starter.sections.length - 1];
  return {
    title: starter.title,
    sections: [
      { name: first.name, questions: first.questions.slice(0, 2) },
      { name: comments.name, questions: comments.questions },
    ],
  };
}

export interface QuestionnairePromptFields {
  readonly role: string;
  readonly values: string;
  readonly count: number;
}

export function questionnairePrompt(fields: QuestionnairePromptFields): string {
  const count = between(
    fields.count,
    PROMPT_LIMITS.questionsMin,
    PROMPT_LIMITS.questionsMax,
  );
  return `You are helping to draft a questionnaire for a 360 peer review, in which colleagues
rate a colleague.

The role reviewed: ${oneLine(fields.role)}
What matters here: ${oneLine(fields.values)}
Rating questions wanted: ${count}

Rules
- One idea in each question. No "and" or "or" joining two behaviours
- Describe something a colleague can see the person do. No traits, no motives
- No pronoun for the person, so the same words serve a self review
- No leading wording, no "always" or "never", no negatives
- At most 20 words a question
- Three to five categories
- End with two questions answered in words: what to keep doing, and what to change,
  each asking for an example
- British English. No names of real people or organisations

Answer with JSON only, in exactly this shape, with nothing before or after it:
${JSON.stringify(questionnaireFormat())}`;
}

export interface DesignPromptFields {
  readonly look: string;
  readonly pages: number;
  /** Up to three colours, each `#rrggbb`. Others are left out. */
  readonly colours: readonly string[];
}

export const isColour = (text: string): boolean => /^#[0-9a-f]{6}$/.test(text);

export function designPrompt(fields: DesignPromptFields): string {
  const colours = fields.colours
    .map((colour) => colour.trim().toLowerCase())
    .filter(isColour)
    .slice(0, PROMPT_LIMITS.colours);
  return `You are helping to draft the layout of a report for a 360 peer review, as a design
document for a product called Orbit.

The look wanted: ${oneLine(fields.look)}
Pages: ${between(fields.pages, PROMPT_LIMITS.pagesMin, PROMPT_LIMITS.pagesMax)}
Colours: ${colours.length > 0 ? colours.join(', ') : 'as in the example'}

Rules
- Layout only. Where words are needed write the placeholder "Text"
- Use only the kinds of block listed below
- Every colour is a hash and six lower-case hexadecimal digits
- Every released comment must be shown. A design may not hide comments
- A design may raise the minimum group size and may not lower it
- At most 40 pages and 300 blocks

The kinds of block, and a small valid example:
${DESIGN_BLOCK_KINDS.join(', ')}
${JSON.stringify(BLANK_REPORT_DESIGN)}

Answer with the JSON of one design only, with nothing before or after it.`;
}
