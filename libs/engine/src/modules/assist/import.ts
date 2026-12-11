import type { FieldError, RatingScale } from '@orbit360/contract';
import '../../common/zod';
import * as z from 'zod';
import { checkDraft, type DraftContent } from '../survey/definition/draft-rules';

/**
 * The small shape a questionnaire is pasted in: a title, sections, and for
 * each question its kind, title, text and category. Orbit fills the scale
 * and every other setting. A pasted text is data: its size is checked before
 * anything is read, it is parsed as JSON and never evaluated, and what it
 * becomes is an ordinary draft under the draft's own rules.
 */

export const IMPORT_LIMITS = {
  /** The most bytes of a pasted questionnaire. */
  questionnaireBytes: 60_000,
  /** The most bytes of a pasted design: the design's own ceiling. */
  designBytes: 204_800,
  questions: 60,
  sections: 20,
} as const;

const line = (most: number) => z.string().trim().min(1).max(most);

const QUESTION = z.strictObject({
  kind: z.literal(['RATING', 'TEXT']),
  title: line(200),
  text: line(1000),
  category: line(100),
});

export const QUESTIONNAIRE_IMPORT_SCHEMA = z
  .strictObject({
    title: line(200),
    sections: z
      .array(
        z.strictObject({
          name: line(200),
          questions: z.array(QUESTION).min(1).max(IMPORT_LIMITS.questions),
        }),
      )
      .min(1)
      .max(IMPORT_LIMITS.sections),
  })
  .refine(
    ({ sections }) =>
      sections.reduce((count, { questions }) => count + questions.length, 0) <=
      IMPORT_LIMITS.questions,
    { path: ['sections'], message: `At most ${IMPORT_LIMITS.questions} questions.` },
  );

export type QuestionnaireImport = z.infer<typeof QUESTIONNAIRE_IMPORT_SCHEMA>;

/** The scale every starter and every pasted rating question is given. */
export const STARTER_SCALE: RatingScale = {
  min: 1,
  max: 5,
  step: 1,
  minLabel: 'Rarely',
  maxLabel: 'Almost always',
};

export function draftOfImport(given: QuestionnaireImport): DraftContent {
  return {
    title: given.title,
    description: null,
    displayMode: 'SEQUENTIAL',
    sections: given.sections.map(({ name, questions }) => ({
      name,
      description: null,
      questions: questions.map(({ kind, title, text, category }) => {
        const base = {
          title,
          text,
          selfText: null,
          category,
          isRequired: kind === 'RATING',
        };
        return kind === 'RATING'
          ? {
              ...base,
              type: 'RATING' as const,
              scale: STARTER_SCALE,
              ratingDisplay: 'NUMERIC' as const,
            }
          : { ...base, type: 'TEXT' as const };
      }),
    })),
  };
}

export type Pasted<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly problems: readonly FieldError[] };

const refused = (message: string, path = ''): Pasted<never> => ({
  ok: false,
  problems: [{ path, message }],
});

/**
 * The JSON object in a pasted text: code fences dropped, then the text from
 * the first `{` to the `}` that closes it. Parsed, never evaluated.
 */
export function jsonOf(text: string, mostBytes: number): Pasted<unknown> {
  if (new TextEncoder().encode(text).length > mostBytes) {
    return refused(`This is larger than ${Math.round(mostBytes / 1000)} kB`);
  }
  const bare = text.replace(/```[a-zA-Z]*/g, '');
  const start = bare.indexOf('{');
  if (start < 0) {
    return refused('No JSON was found in this');
  }
  let depth = 0;
  let inString = false;
  let end = -1;
  for (let at = start; at < bare.length; at += 1) {
    const character = bare[at];
    if (inString) {
      if (character === '\\') {
        at += 1;
      } else if (character === '"') {
        inString = false;
      }
    } else if (character === '"') {
      inString = true;
    } else if (character === '{') {
      depth += 1;
    } else if (character === '}') {
      depth -= 1;
      if (depth === 0) {
        end = at;
        break;
      }
    }
  }
  if (end < 0) {
    return refused('The JSON is cut short');
  }
  try {
    return { ok: true, value: JSON.parse(bare.slice(start, end + 1)) };
  } catch {
    return refused('This is not valid JSON');
  }
}

/** A pasted questionnaire as a draft, or what is wrong with it. */
export function pastedQuestionnaire(text: string): Pasted<DraftContent> {
  const json = jsonOf(text, IMPORT_LIMITS.questionnaireBytes);
  if (!json.ok) {
    return json;
  }
  const parsed = QUESTIONNAIRE_IMPORT_SCHEMA.safeParse(json.value);
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.slice(0, 20).map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }
  const checked = checkDraft(draftOfImport(parsed.data));
  return checked.fields.length > 0
    ? { ok: false, problems: checked.fields }
    : { ok: true, value: checked.draft };
}

// ─── What is wrong, in plain words ─────────────────────────────────────────

const ONE_OF: Readonly<Record<string, string>> = {
  sections: 'Section',
  questions: 'question',
  options: 'option',
  pages: 'Page',
  blocks: 'block',
  items: 'item',
  columns: 'column',
  rows: 'row',
  series: 'series',
  children: 'block',
};

const WHAT: Readonly<Record<string, string>> = {
  array: 'a list',
  string: 'text',
  number: 'a number',
  int: 'a whole number',
  boolean: 'true or false',
  object: 'a group of fields in braces',
  null: 'empty',
};

const capital = (text: string): string =>
  text === '' ? text : text[0].toUpperCase() + text.slice(1);

/** `sections.0.questions.1.title` as "Section 1, question 2, title". */
function plainPath(path: string): string {
  const parts: string[] = [];
  const tokens = path.split('.').filter((token) => token !== '');
  for (let at = 0; at < tokens.length; at += 1) {
    const token = tokens[at];
    const next = tokens[at + 1];
    if (next !== undefined && /^\d+$/.test(next)) {
      parts.push(`${ONE_OF[token] ?? token} ${Number(next) + 1}`);
      at += 1;
    } else if (/^\d+$/.test(token)) {
      parts.push(`item ${Number(token) + 1}`);
    } else {
      parts.push(token.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase());
    }
  }
  return capital(parts.join(', '));
}

/**
 * The validator's sentence as a person would say it, to follow the place it
 * is about. A sentence written for people already (it opens with a capital
 * and is none of the validator's) is kept, after a colon.
 */
function plainMessage(given: string): { readonly joined: boolean; readonly text: string } {
  const message = given.replace(/^"[^"]+"\s+/, '').replace(/\.$/, '');
  const type = /^Invalid input: expected (\w+), received (\w+)/.exec(message);
  if (type) {
    return {
      joined: true,
      text: type[2] === 'undefined' ? 'is missing' : `must be ${WHAT[type[1]] ?? type[1]}`,
    };
  }
  const option = /^Invalid (?:option|input): expected (?:one of )?(.+)$/.exec(message);
  if (option) {
    return {
      joined: true,
      text: `must be one of ${option[1].replace(/"/g, '').replace(/\|/g, ', ')}`,
    };
  }
  const keys = /^Unrecognized keys?: (.+)$/.exec(message);
  if (keys) {
    return {
      joined: true,
      text: `has a field Orbit does not take, ${keys[1].replace(/"/g, '')}`,
    };
  }
  const small = /^Too small: expected (\w+) to have >=?(\d+) (\w+)/.exec(message);
  if (small) {
    return {
      joined: true,
      text:
        small[1] === 'string'
          ? Number(small[2]) <= 1
            ? 'is empty'
            : `needs at least ${small[2]} characters`
          : `needs at least ${small[2]}`,
    };
  }
  const big = /^Too big: expected (\w+) to have <=?(\d+) (\w+)/.exec(message);
  if (big) {
    return {
      joined: true,
      text:
        big[1] === 'string'
          ? `is longer than ${big[2]} characters`
          : `has more than ${big[2]}`,
    };
  }
  if (/^(?:Invalid|Too small|Too big)\b/.test(message)) {
    return { joined: true, text: 'is not what Orbit takes here' };
  }
  return /^[A-Z]/.test(message)
    ? { joined: false, text: message }
    : { joined: true, text: message };
}

/**
 * The problems of a pasted questionnaire or design as lines a person can
 * act on: where, counted from one, and what, with no word of the validator.
 */
export function plainProblems(problems: readonly FieldError[]): string[] {
  return problems.map(({ path, message }) => {
    const where = plainPath(path);
    const { joined, text } = plainMessage(message);
    if (where === '') {
      return capital(text);
    }
    return joined ? `${where} ${text}` : `${where}: ${text}`;
  });
}
