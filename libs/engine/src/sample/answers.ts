import type { RaterGroupType, SurveyQuestion } from '@orbit360/contract';
import { SAMPLE_COMMENTS, SAMPLE_OWN_COMMENTS } from './comments';
import { SAMPLE_QUESTIONS } from './questionnaire';

/**
 * The sample answers. Nobody typed them: each rating is drawn by a small
 * repeatable generator from who is answering about whom, so the same people
 * always give the same answers and every figure of a sample report is then
 * worked out by the product's own rules, never written by hand.
 */

/** One stored answer: exactly one of the three values is set. */
export interface SampleAnswer {
  readonly questionId: string;
  readonly numericValue: number | null;
  readonly textValue: string | null;
  readonly selectedOptionIds: string | null;
}

/** A whole number from text, the same on every machine. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (let at = 0; at < text.length; at += 1) {
    hash ^= text.charCodeAt(at);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** A repeatable source of numbers from 0 up to, not including, 1. */
function sourceOf(seed: string): () => number {
  let state = hashOf(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** How a rater group tends to answer, against the person's own level. */
const LEANING: Readonly<Record<RaterGroupType, number>> = {
  SELF: 0.3,
  MANAGER: -0.1,
  PEER: 0,
  DIRECT_REPORT: 0.15,
};

export interface Answering {
  /** Names the cycle, the rater and the ratee: the seed of the draw. */
  readonly seed: string;
  readonly group: RaterGroupType;
  /** Where the ratee tends to sit on the scale of 1 to 5, about 3 to 4.5. */
  readonly level: number;
  /** How many of the questionnaire's questions to answer, from the first; all where absent. */
  readonly upTo?: number;
  /**
   * The rater's place among those who answer about the same person, from 0,
   * with what names that person and the cycle. With them each rater takes the
   * next comment of the list, so no two write the same sentence about one
   * person; without them the comment is drawn.
   */
  readonly turn?: { readonly about: string; readonly place: number };
}

function ratingFor(
  question: Extract<SurveyQuestion, { type: 'RATING' }>,
  level: number,
  drawn: number,
): number {
  const { min, max } = question.scale;
  // A level on 1 to 5, moved to the question's own scale.
  const onScale = min + ((level - 1) / 4) * (max - min);
  const spread = (max - min) / 4;
  const value = Math.round(onScale + (drawn - 0.5) * 2 * spread);
  return Math.min(max, Math.max(min, value));
}

/** The answers one rater gives about one ratee: every rating, and a comment to about half the comment questions. */
export function sampleAnswers(given: Answering): SampleAnswer[] {
  const draw = sourceOf(given.seed);
  const level = given.level + LEANING[given.group];
  let commentQuestion = -1;
  const answers: SampleAnswer[] = [];
  SAMPLE_QUESTIONS.slice(0, given.upTo).forEach((question, position) => {
    // Each question leans a little its own way, the same for every rater.
    const lean = ((hashOf(`question ${position}`) % 7) - 3) / 10;
    if (question.type === 'RATING') {
      answers.push({
        questionId: question.id,
        numericValue: ratingFor(question, level + lean, draw()),
        textValue: null,
        selectedOptionIds: null,
      });
      return;
    }
    commentQuestion += 1;
    const own = given.group === 'SELF';
    const pool =
      (own ? SAMPLE_OWN_COMMENTS : SAMPLE_COMMENTS)[commentQuestion] ?? [];
    const writes = draw() < 0.6;
    const drawn = Math.floor(draw() * pool.length);
    const which =
      own || !given.turn || pool.length === 0
        ? drawn
        : (hashOf(`${given.turn.about} ${commentQuestion}`) +
            given.turn.place) %
          pool.length;
    if (writes && pool[which] !== undefined) {
      answers.push({
        questionId: question.id,
        numericValue: null,
        textValue: pool[which],
        selectedOptionIds: null,
      });
    }
  });
  return answers;
}
