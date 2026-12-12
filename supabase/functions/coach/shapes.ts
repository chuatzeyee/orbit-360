// The request and the reply of the coach, and the reading of a request.
// Nothing here is trusted until it has passed readRequest: a signed-in person
// can call the function directly with any body.

export const GROUPS = ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'] as const;
export type Group = (typeof GROUPS)[number];

export const CHOICES = ['STRENGTHS', 'GAPS', 'UNDERSTAND', 'GOALS'] as const;
export type Choice = (typeof CHOICES)[number];

export const FIXED_KINDS = ['AUTHORSHIP', 'WITHHELD', 'COUNTS', 'WORTH', 'ENGLISH'] as const;
export type FixedKind = (typeof FIXED_KINDS)[number];

export interface Figure {
  questionId: string;
  group: Group;
  question: string;
  mean: number | null;
  count: number | null;
  own: number | null;
}

export interface Quote {
  questionId: string;
  group: Group;
  text: string;
}

export interface Reply {
  text: string;
  figures: Figure[];
  quotes: Quote[];
  ask: string | null;
  fixed: FixedKind | null;
}

export type HistoryItem =
  | { role: 'reader'; text: string }
  | { role: 'coach'; reply: Reply; signature: string };

export interface CoachRequest {
  ws: string;
  cycleId: string;
  message: string | null;
  choice: Choice | null;
  history: HistoryItem[];
}

export interface CoachAnswer {
  kind: 'REPLY' | 'FIXED';
  said: string;
  reply: Reply;
  signature: string;
  partial: boolean;
}

export type RefusalCode =
  | 'COACH_OFF'
  | 'REPORT_NOT_FOUND'
  | 'COACH_BAD_REQUEST'
  | 'COACH_HISTORY_REFUSED'
  | 'COACH_BUSY'
  | 'COACH_LIMIT_SERVICE'
  | 'COACH_LIMIT_ORGANISATION'
  | 'COACH_LIMIT_PERSON'
  | 'COACH_UNAVAILABLE'
  | 'UNAUTHENTICATED';

export const REFUSAL_STATUS: Record<RefusalCode, number> = {
  COACH_OFF: 403,
  REPORT_NOT_FOUND: 404,
  COACH_BAD_REQUEST: 400,
  COACH_HISTORY_REFUSED: 400,
  COACH_BUSY: 429,
  COACH_LIMIT_SERVICE: 429,
  COACH_LIMIT_ORGANISATION: 429,
  COACH_LIMIT_PERSON: 429,
  COACH_UNAVAILABLE: 503,
  UNAUTHENTICATED: 401,
};

/** The words of each refusal. Orbit's own, never a provider's and never the request's. */
export const REFUSAL_MESSAGE: Record<RefusalCode, string> = {
  COACH_OFF: 'The coach is not available.',
  REPORT_NOT_FOUND: 'There is no such report.',
  COACH_BAD_REQUEST: 'The coach cannot read this request.',
  COACH_HISTORY_REFUSED: 'This conversation cannot be continued. Start a new one.',
  COACH_BUSY: 'The coach is busy. Try again in a moment.',
  COACH_LIMIT_SERVICE: 'The coach has reached today\'s limit.',
  COACH_LIMIT_ORGANISATION: 'The coach has reached today\'s limit.',
  COACH_LIMIT_PERSON: 'You have reached today\'s limit with the coach.',
  COACH_UNAVAILABLE: 'The coach cannot answer right now.',
  UNAUTHENTICATED: 'Sign in to continue.',
};

export const REPORT_TOO_LARGE = 'This report is too large for the coach.';

export const LIMITS = {
  bodyBytes: 16000,
  messageChars: 600,
  historyItems: 12,
  replyChars: 900,
  askChars: 300,
  quotes: 3,
  figures: 4,
  commentChars: 3000,
  signatureChars: 200,
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const onlyKeys = (value: Record<string, unknown>, keys: readonly string[]): boolean =>
  Object.keys(value).every((key) => keys.includes(key));

const isText = (value: unknown, most: number, least = 0): value is string =>
  typeof value === 'string' && value.length >= least && value.length <= most;

const isNumberOrNull = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && Number.isFinite(value));

function readReply(value: unknown): Reply | null {
  if (!isObject(value) || !onlyKeys(value, ['text', 'figures', 'quotes', 'ask', 'fixed'])) {
    return null;
  }
  const { text, figures, quotes, ask, fixed } = value;
  if (!isText(text, LIMITS.replyChars, 1)) {
    return null;
  }
  if (ask !== null && !isText(ask, LIMITS.askChars, 1)) {
    return null;
  }
  if (fixed !== null && !FIXED_KINDS.includes(fixed as FixedKind)) {
    return null;
  }
  if (!Array.isArray(figures) || figures.length > LIMITS.figures) {
    return null;
  }
  if (!Array.isArray(quotes) || quotes.length > LIMITS.quotes) {
    return null;
  }
  const readFigures: Figure[] = [];
  for (const figure of figures) {
    if (
      !isObject(figure) ||
      !onlyKeys(figure, ['questionId', 'group', 'question', 'mean', 'count', 'own']) ||
      !isText(figure.questionId, 36, 36) ||
      !UUID.test(figure.questionId) ||
      !GROUPS.includes(figure.group as Group) ||
      !isText(figure.question, 600) ||
      !isNumberOrNull(figure.mean) ||
      !isNumberOrNull(figure.count) ||
      !isNumberOrNull(figure.own)
    ) {
      return null;
    }
    readFigures.push({
      questionId: figure.questionId,
      group: figure.group as Group,
      question: figure.question,
      mean: figure.mean,
      count: figure.count,
      own: figure.own,
    });
  }
  const readQuotes: Quote[] = [];
  for (const quote of quotes) {
    if (
      !isObject(quote) ||
      !onlyKeys(quote, ['questionId', 'group', 'text']) ||
      !isText(quote.questionId, 36, 36) ||
      !UUID.test(quote.questionId) ||
      !GROUPS.includes(quote.group as Group) ||
      !isText(quote.text, LIMITS.commentChars)
    ) {
      return null;
    }
    readQuotes.push({ questionId: quote.questionId, group: quote.group as Group, text: quote.text });
  }
  return {
    text,
    figures: readFigures,
    quotes: readQuotes,
    ask: ask as string | null,
    fixed: fixed as FixedKind | null,
  };
}

/** A request as sent, checked whole, or null where any part of it is not what the coach takes. */
export function readRequest(value: unknown): CoachRequest | null {
  if (!isObject(value) || !onlyKeys(value, ['ws', 'cycleId', 'message', 'choice', 'history'])) {
    return null;
  }
  const { ws, cycleId, history } = value;
  const message = value.message ?? null;
  const choice = value.choice ?? null;
  if (!isText(ws, 36, 36) || !UUID.test(ws) || !isText(cycleId, 36, 36) || !UUID.test(cycleId)) {
    return null;
  }
  // Exactly one of the two.
  if ((message === null) === (choice === null)) {
    return null;
  }
  if (message !== null && (!isText(message, LIMITS.messageChars, 1) || message.trim() === '')) {
    return null;
  }
  if (choice !== null && !CHOICES.includes(choice as Choice)) {
    return null;
  }
  if (!Array.isArray(history) || history.length > LIMITS.historyItems || history.length % 2 !== 0) {
    return null;
  }
  const items: HistoryItem[] = [];
  for (const [at, item] of history.entries()) {
    if (!isObject(item)) {
      return null;
    }
    if (at % 2 === 0) {
      if (
        item.role !== 'reader' ||
        !onlyKeys(item, ['role', 'text']) ||
        !isText(item.text, LIMITS.messageChars, 1)
      ) {
        return null;
      }
      items.push({ role: 'reader', text: item.text });
    } else {
      if (
        item.role !== 'coach' ||
        !onlyKeys(item, ['role', 'reply', 'signature']) ||
        !isText(item.signature, LIMITS.signatureChars, 1)
      ) {
        return null;
      }
      const reply = readReply(item.reply);
      if (!reply) {
        return null;
      }
      items.push({ role: 'coach', reply, signature: item.signature });
    }
  }
  return {
    ws: ws.toLowerCase(),
    cycleId: cycleId.toLowerCase(),
    message: message as string | null,
    choice: choice as Choice | null,
    history: items,
  };
}
