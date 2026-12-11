import {
  QUESTION_TYPES,
  RATING_DISPLAYS,
  SURVEY_DISPLAY_MODES,
  isId,
  type OptionId,
  type QuestionId,
  type SectionId,
  type SurveyDefinition,
} from '@orbit360/contract';
import '../../../common/zod';
import * as z from 'zod';
import { checksumOf } from './canonical';

/**
 * The declared shape of a frozen survey document, as a strict schema held to
 * the contract's `SurveyDefinition` by the compiler (* plan). Strict at every depth: a key the type does not
 * have, a field for a deferred function among them, makes the document not
 * well-formed, and so does a key it has that is missing.
 *
 * It states the shape and nothing of the rules: the limits are working
 * figures that may change, and a version published under earlier figures
 * must still be read.
 */
const [RATING, TEXT, MCQ] = QUESTION_TYPES;

const idOf = <T extends string>() => z.custom<T>((value) => isId(value));

const common = {
  id: idOf<QuestionId>(),
  title: z.string(),
  text: z.string(),
  selfText: z.string().nullable(),
  category: z.string(),
  isRequired: z.boolean(),
};

const questionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...common,
    type: z.literal(RATING),
    scale: z.strictObject({
      min: z.int(),
      max: z.int(),
      step: z.int(),
      minLabel: z.string().nullable(),
      maxLabel: z.string().nullable(),
    }),
    ratingDisplay: z.enum(RATING_DISPLAYS),
  }),
  z.strictObject({ ...common, type: z.literal(TEXT) }),
  z.strictObject({
    ...common,
    type: z.literal(MCQ),
    allowsMultiple: z.boolean(),
    options: z.array(
      z.strictObject({ id: idOf<OptionId>(), text: z.string() }),
    ),
  }),
]);

const definitionSchema: z.ZodType<SurveyDefinition> = z.strictObject({
  title: z.string(),
  description: z.string().nullable(),
  displayMode: z.enum(SURVEY_DISPLAY_MODES),
  sections: z.array(
    z.strictObject({
      id: idOf<SectionId>(),
      name: z.string(),
      description: z.string().nullable(),
      questions: z.array(questionSchema),
    }),
  ),
});

/**
 * The value as a definition where it has the declared shape, otherwise
 * `null`. Publishing checks what it is about to freeze with it.
 */
export function parseDefinition(value: unknown): SurveyDefinition | null {
  const parsed = definitionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Why a stored document cannot be read: which of the two checks failed. */
export type UnreadableReason = 'NOT_WELL_FORMED' | 'CHECKSUM_DIFFERS';

export type DefinitionReading =
  | { readonly ok: true; readonly definition: SurveyDefinition }
  | { readonly ok: false; readonly reason: UnreadableReason };

/**
 * Reads a version's frozen document: the definition, complete, or the reason
 * it cannot be read. A document must have the declared shape
 * and must still give the checksum recorded with it; the
 * checksum is taken over the canonical form of what was parsed, so it does
 * not depend on how the stored text is laid out. Nothing is repaired and no
 * part of an unreadable document is returned.
 */
export function readDefinition(
  json: string,
  checksum: string,
): DefinitionReading {
  const definition = parseDefinition(parsedJson(json));
  if (definition === null) {
    return { ok: false, reason: 'NOT_WELL_FORMED' };
  }
  return checksumOf(definition) === checksum
    ? { ok: true, definition }
    : { ok: false, reason: 'CHECKSUM_DIFFERS' };
}

function parsedJson(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}
