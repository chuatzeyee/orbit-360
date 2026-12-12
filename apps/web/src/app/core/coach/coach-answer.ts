import {
  COACH_FIXED_KINDS,
  COACH_REFUSAL_STATUS,
  RATER_GROUP_TYPES,
  isCoachRefusalCode,
  type CoachAnswer,
  type CoachFigure,
  type CoachFixedKind,
  type CoachQuote,
  type CoachRefused,
  type CoachReply,
  type RaterGroupType,
} from '@orbit360/contract';

/**
 * What the function answered, read as the contract's shapes and as nothing
 * else. The function is outside this application: whatever it sends is
 * checked here before a page is given it, and anything that is not a reply
 * of the contract is treated as no reply at all.
 */

/** The most a reply may hold. A longer one is not the coach's. */
export const REPLY_BOUNDS = { text: 2000, ask: 600, said: 600, quotes: 3, figures: 4 } as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isGroup = (value: unknown): value is RaterGroupType =>
  (RATER_GROUP_TYPES as readonly unknown[]).includes(value);

const isFixed = (value: unknown): value is CoachFixedKind =>
  (COACH_FIXED_KINDS as readonly unknown[]).includes(value);

const textUpTo = (value: unknown, most: number): value is string =>
  typeof value === 'string' && value.length <= most;

function quoteFrom(value: unknown): CoachQuote | null {
  if (
    !isRecord(value) ||
    typeof value['questionId'] !== 'string' ||
    !isGroup(value['group']) ||
    typeof value['text'] !== 'string'
  ) {
    return null;
  }
  return {
    questionId: value['questionId'],
    group: value['group'],
    text: value['text'],
  };
}

function figureFrom(value: unknown): CoachFigure | null {
  if (
    !isRecord(value) ||
    typeof value['questionId'] !== 'string' ||
    !isGroup(value['group']) ||
    typeof value['question'] !== 'string'
  ) {
    return null;
  }
  const { mean, count, own } = value;
  const numberOrNull = (given: unknown): number | null =>
    typeof given === 'number' && Number.isFinite(given) ? given : null;
  return {
    questionId: value['questionId'],
    group: value['group'],
    question: value['question'],
    mean: numberOrNull(mean),
    count: numberOrNull(count),
    own: numberOrNull(own),
  };
}

function listOf<T>(
  value: unknown,
  most: number,
  each: (item: unknown) => T | null,
): readonly T[] | null {
  if (!Array.isArray(value) || value.length > most) {
    return null;
  }
  const read = value.map(each);
  return read.every((item): item is NonNullable<typeof item> => item !== null)
    ? (read as T[])
    : null;
}

/** A reply of the contract, or `null` for anything else. */
export function coachReplyFrom(value: unknown): CoachReply | null {
  if (!isRecord(value) || !textUpTo(value['text'], REPLY_BOUNDS.text)) {
    return null;
  }
  const quotes = listOf(value['quotes'], REPLY_BOUNDS.quotes, quoteFrom);
  const figures = listOf(value['figures'], REPLY_BOUNDS.figures, figureFrom);
  const ask = value['ask'] ?? null;
  const fixed = value['fixed'] ?? null;
  if (
    quotes === null ||
    figures === null ||
    !(ask === null || textUpTo(ask, REPLY_BOUNDS.ask)) ||
    !(fixed === null || isFixed(fixed))
  ) {
    return null;
  }
  return { text: value['text'], figures, quotes, ask, fixed };
}

/** An answer of the contract, or `null` for anything else. */
export function coachAnswerFrom(body: unknown): CoachAnswer | null {
  if (!isRecord(body)) {
    return null;
  }
  const reply = coachReplyFrom(body['reply']);
  const { kind, signature, said } = body;
  if (
    reply === null ||
    (kind !== 'REPLY' && kind !== 'FIXED') ||
    !textUpTo(said, REPLY_BOUNDS.said) ||
    typeof signature !== 'string' ||
    signature === '' ||
    signature.length > 512 ||
    // A fixed reply names which text it is; the model's own never does.
    (kind === 'FIXED') !== (reply.fixed !== null)
  ) {
    return null;
  }
  return { kind, said, reply, signature, partial: body['partial'] === true };
}

const UNAVAILABLE: CoachRefused = { kind: 'REFUSED', code: 'COACH_UNAVAILABLE' };

/**
 * A refusal of the function as the page reads it: its code and, where busy,
 * how long to wait. Nothing else of the body is kept, so no text of the
 * provider can reach a page. A code that does not belong to the status it
 * came with, and anything unknown, is "cannot answer right now".
 */
export function coachRefusalFrom(status: number, body: unknown): CoachRefused {
  const code = isRecord(body) ? body['code'] : undefined;
  if (!isCoachRefusalCode(code) || COACH_REFUSAL_STATUS[code] !== status) {
    return UNAVAILABLE;
  }
  const seconds = isRecord(body) ? body['retryAfterSeconds'] : undefined;
  return code === 'COACH_BUSY'
    ? {
        kind: 'REFUSED',
        code,
        retryAfterSeconds:
          typeof seconds === 'number' && seconds > 0 && seconds <= 120
            ? Math.ceil(seconds)
            : 60,
      }
    : { kind: 'REFUSED', code };
}
