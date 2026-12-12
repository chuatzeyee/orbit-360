// The one seam between the coach and whoever runs the model. One provider is
// active at a time, chosen by the operator; there is no automatic fallback
// from one to another and no paid call anywhere. A provider that fails, is
// over its free allowance or does not answer in time is a failure, and the
// reader is told the coach cannot answer and is left with the guided reading.
import { completeWithGroq } from './provider-groq.ts';
import { completeWithCloudflare } from './provider-cloudflare.ts';

export type ProviderName = 'groq' | 'cloudflare';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CompletionInput {
  system: string;
  messages: ChatMessage[];
  schemaName: string;
  schema: unknown;
  maxTokens: number;
  signal: AbortSignal;
}

export interface Usage {
  in: number;
  out: number;
  cached: number;
}

export type FailureKind =
  /** The provider said it is over a limit: its own allowance, not ours. */
  | 'RATE'
  /** No answer, a refusal of the key, or an error of the provider's. */
  | 'DOWN'
  /** No answer within the time allowed. Tokens may have been used. */
  | 'TIMEOUT'
  /** An answer that is not the JSON asked for, or one cut off at the token cap. */
  | 'BAD'
  /**
   * The account the key belongs to is not on the provider's free plan, or
   * the provider did not say what its limits are. Nothing more is sent.
   */
  | 'NOT_FREE';

export type Completion =
  | { json: unknown; usage: Usage }
  | { failure: FailureKind; usage?: Usage };

export interface ProviderSettings {
  provider: ProviderName;
  model: string;
  key: string;
  /** Cloudflare only: the account the token belongs to. */
  account: string | null;
  fetch: typeof fetch;
}

export function complete(settings: ProviderSettings, input: CompletionInput): Promise<Completion> {
  return settings.provider === 'groq'
    ? completeWithGroq(settings, input)
    : completeWithCloudflare(settings, input);
}

/** What a failed fetch was: the time running out, or anything else. */
export function failureOf(error: unknown, signal: AbortSignal): Completion {
  return { failure: signal.aborted || (error as any)?.name === 'AbortError' ? 'TIMEOUT' : 'DOWN' };
}

/** The reply's text as JSON, or a failure. */
export function parsed(text: unknown, usage: Usage, cut: boolean): Completion {
  if (cut || typeof text !== 'string') {
    return { failure: 'BAD', usage };
  }
  try {
    const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    return { json: JSON.parse(trimmed), usage };
  } catch {
    return { failure: 'BAD', usage };
  }
}

export const count = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.ceil(value) : 0;
