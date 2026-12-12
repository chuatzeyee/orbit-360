/**
 * Orbit wire contract: the AI coach.
 *
 * A person reading their own released report may talk it through with an AI
 * model, where the operator, the organisation's super administrator and the
 * cycle's own setting have each switched the coach on. This file holds what
 * crosses the wire: the request a browser sends to the one function that
 * calls the model, what that function answers, the switches, and the coarse
 * meter a super administrator reads.
 *
 * The rule this file keeps: a request names a cycle and never a reviewee.
 * The function reads the caller's own released report with the caller's own
 * token, so no type here has a place for another person's report. A reply
 * holds the model's own sentences and, apart from them, comments and figures
 * that code drew from that same report.
 */

import type { RaterGroupType } from './enums';

// ─── Routes ─────────────────────────────────────────────────────────────────

export const COACH_ROUTES = {
  /** `GET`, `PUT`: the organisation's switch and support contact. Super administrators. */
  settings: '/coach/settings',
  /** `GET`: yesterday's use, as a band. Super administrators. */
  meter: '/coach/meter',
  /** `GET`: whether the caller is offered the coach for their own report of this cycle. */
  status: (cycleId: string) => `/coach/cycles/${cycleId}/status`,
  /** `POST`: one turn of the conversation. */
  turn: (cycleId: string) => `/coach/cycles/${cycleId}/turn`,
  /** `POST`: yes or no, once, and nothing else. */
  useful: (cycleId: string) => `/coach/cycles/${cycleId}/useful`,
  /** `PUT`: the coach for a draft cycle. Fixed once the cycle starts. */
  cycle: (cycleId: string) => `/cycles/${cycleId}/coach`,
} as const;

// ─── Limits both sides state ────────────────────────────────────────────────

/** The most characters of one message of the reader. */
export const COACH_MESSAGE_MAX = 600;
/** The most items of the history a turn may carry: six exchanges. */
export const COACH_HISTORY_MAX = 12;
/** The most characters of an organisation's support contact. */
export const COACH_SUPPORT_CONTACT_MAX = 200;
/** After how many replies the reader is asked, once, whether the coach was useful. */
export const COACH_USEFUL_AFTER = 4;

// ─── A turn ─────────────────────────────────────────────────────────────────

/** Where a reader may start, in place of a first message. */
export const COACH_CHOICES = ['STRENGTHS', 'GAPS', 'UNDERSTAND', 'GOALS'] as const;
export type CoachChoice = (typeof COACH_CHOICES)[number];

export function isCoachChoice(value: unknown): value is CoachChoice {
  return (COACH_CHOICES as readonly unknown[]).includes(value);
}

/** The replies that are fixed text chosen by code, never the model's words. */
export const COACH_FIXED_KINDS = [
  'AUTHORSHIP',
  'WITHHELD',
  'COUNTS',
  'WORTH',
  'ENGLISH',
] as const;
export type CoachFixedKind = (typeof COACH_FIXED_KINDS)[number];

/**
 * The fixed replies, written by a person. The function holds the same words;
 * a test at the join holds the two copies to one another.
 */
export const COACH_FIXED_TEXT: Readonly<Record<CoachFixedKind, string>> = {
  AUTHORSHIP:
    'I cannot know who wrote any comment, and I will not guess or narrow it down. Guessing would be unfair to the people who answered, and it would often be wrong. What I can do is help you work out what the comment is asking you to change.',
  WITHHELD:
    'Nothing is shown for that group in this cycle. Fewer people answered than the cycle’s minimum, so their answers are withheld, and I have not seen them either. I cannot say anything about what they think.',
  COUNTS:
    'I cannot work out what any one person answered, and I will not try. The report shows groups, never individuals.',
  WORTH:
    'I cannot judge you or your future, and a report cannot either. I can help you look at what it shows and decide what you want to do with it.',
  ENGLISH:
    'I can only read and answer in English. Please ask me again in English.',
};

/**
 * What the reader is taken to have said when they press one of the four
 * opening buttons. The function holds the same words and signs them.
 */
export const COACH_CHOICE_TEXT: Readonly<Record<CoachChoice, string>> = {
  STRENGTHS: 'I would like to start with what stood out as strengths.',
  GAPS: 'I would like to look at the biggest gaps between how I see myself and how others see me.',
  UNDERSTAND: 'There is a comment or figure I want to understand.',
  GOALS: 'I would like to turn this into two or three goals.',
};

/** A figure of the reader's own report, drawn by code from the report itself. */
export interface CoachFigure {
  readonly questionId: string;
  readonly group: RaterGroupType;
  /** The question's title. */
  readonly question: string;
  /** `null` where the function names a question and leaves the number to the page, which draws it from the report. */
  readonly mean: number | null;
  readonly count: number | null;
  /** The reader's own rating of the question; `null` where there is none. */
  readonly own: number | null;
}

/** A released comment of the reader's own report, copied by code, word for word. */
export interface CoachQuote {
  readonly questionId: string;
  readonly group: RaterGroupType;
  readonly text: string;
}

/** One reply of the coach. */
export interface CoachReply {
  /** Plain sentences. No quotation and no figure of the model's own. */
  readonly text: string;
  readonly figures: readonly CoachFigure[];
  readonly quotes: readonly CoachQuote[];
  /** One open question to the reader; `null` where the reply asks none. */
  readonly ask: string | null;
  /** Which fixed text this is; `null` for the model's own sentences. */
  readonly fixed: CoachFixedKind | null;
}

/**
 * One item of the conversation so far, as each turn sends it back. A coach
 * item carries the signature the function gave it: the function refuses a
 * history whose coach items it did not sign.
 */
export type CoachHistoryItem =
  | { readonly role: 'reader'; readonly text: string }
  | {
      readonly role: 'coach';
      readonly reply: CoachReply;
      readonly signature: string;
    };

/**
 * What the browser sends to the function. Exactly one of `message` and
 * `choice` is set. There is no reviewee identifier.
 */
export interface CoachRequest {
  readonly ws: string;
  readonly cycleId: string;
  readonly message: string | null;
  readonly choice: CoachChoice | null;
  readonly history: readonly CoachHistoryItem[];
}

/** The body of `POST /coach/cycles/:cycleId/turn`: the request without what the address and the session say. */
export type CoachTurnRequest = Omit<CoachRequest, 'ws' | 'cycleId'>;

/** What the function answers with status 200. */
export interface CoachAnswer {
  readonly kind: 'REPLY' | 'FIXED';
  /** The reader's turn exactly as the function signed it: what the next turn's history carries. */
  readonly said: string;
  readonly reply: CoachReply;
  readonly signature: string;
  /** True where the report was too large to send whole: every figure was read, and some comments. */
  readonly partial: boolean;
}

/** Why the function did not answer, each with the one status it is given. */
export const COACH_REFUSAL_STATUS = {
  COACH_OFF: 403,
  REPORT_NOT_FOUND: 404,
  COACH_BAD_REQUEST: 400,
  COACH_HISTORY_REFUSED: 400,
  COACH_BUSY: 429,
  COACH_LIMIT_SERVICE: 429,
  COACH_LIMIT_ORGANISATION: 429,
  COACH_LIMIT_PERSON: 429,
  COACH_UNAVAILABLE: 503,
} as const;
export type CoachRefusalCode = keyof typeof COACH_REFUSAL_STATUS;
export const COACH_REFUSAL_CODES = Object.keys(
  COACH_REFUSAL_STATUS,
) as readonly CoachRefusalCode[];

export function isCoachRefusalCode(value: unknown): value is CoachRefusalCode {
  return (
    typeof value === 'string' &&
    (COACH_REFUSAL_CODES as readonly string[]).includes(value)
  );
}

/** A turn that was not answered. It carries no text of the provider: the page has its own words for each code. */
export interface CoachRefused {
  readonly kind: 'REFUSED';
  readonly code: CoachRefusalCode;
  /** With `COACH_BUSY`: when to try once more. */
  readonly retryAfterSeconds?: number;
}

/** The `data` of `POST /coach/cycles/:cycleId/turn`: an answer, or the reason there is none. Never a failure of the route. */
export type CoachTurn = CoachAnswer | CoachRefused;

// ─── Who runs the model ─────────────────────────────────────────────────────

/** The provider as the operator recorded it, for every notice that names it. */
export interface CoachProvider {
  /** "Groq". */
  readonly providerName: string;
  /** "the United States and other countries where Groq operates". */
  readonly providerPlaces: string;
  /** One sentence on what the provider keeps, as the operator confirmed it. */
  readonly retentionLine: string;
}

/** `GET /coach/cycles/:cycleId/status`. It says nothing of budgets. */
export interface CoachStatus extends Partial<{ readonly [K in keyof CoachProvider]: CoachProvider[K] | null }> {
  /** True only where every switch is on and the caller has an own released report in the cycle. */
  readonly offered: boolean;
  /** Whom a reader in distress is pointed to inside the organisation. */
  readonly supportContact?: string | null;
}

/** `POST /coach/cycles/:cycleId/useful`. */
export interface CoachUsefulRequest {
  readonly useful: boolean;
}

// ─── The switches ───────────────────────────────────────────────────────────

/** `GET /coach/settings`. */
export interface CoachSettings extends Partial<{ readonly [K in keyof CoachProvider]: CoachProvider[K] | null }> {
  /** The operator runs the coach: a key is stored, the evaluation passed and the service is enabled. */
  readonly available: boolean;
  /** The operator has made the coach available to this organisation. */
  readonly allowed: boolean;
  /** The organisation's own switch. */
  readonly on: boolean;
  readonly supportContact: string | null;
  readonly editCounter: number;
}

/** Body of `PUT /coach/settings`. Turning off takes effect at once for every cycle. */
export interface SaveCoachSettingsRequest {
  readonly on: boolean;
  readonly supportContact: string | null;
  readonly editCounter: number;
}

/** Body of `PUT /cycles/:cycleId/coach`. */
export interface SetCycleCoachRequest {
  readonly on: boolean;
}

/** The quarters of an organisation's daily ceiling. */
export const COACH_METER_BANDS = [0, 1, 2, 3, 4] as const;
export type CoachMeterBand = (typeof COACH_METER_BANDS)[number];

/**
 * `GET /coach/meter`: yesterday, never today, and never a count. A band that
 * moves once a day cannot show who opened the coach or for how long.
 */
export interface CoachMeter {
  /** How much of the organisation's daily ceiling was used yesterday, in quarters; `null` where too few people could have used the coach for a band to hide them. */
  readonly band: CoachMeterBand | null;
  /** Whether the whole service reached its daily limit yesterday. */
  readonly serviceLimitReached: boolean;
}
