// Groq, on its free plan. The address is a constant: no setting can point
// the coach at another host. The answer is constrained to the schema by the
// provider (strict structured output), is never streamed, and the model is
// given no tool.
import {
  type Completion, type CompletionInput, count, failureOf, parsed, type ProviderSettings,
} from './provider.ts';

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

/**
 * The most tokens a minute Groq's free plan allows on any model the coach
 * may run. Groq sends an account's own limit with every answer, in the
 * header x-ratelimit-limit-tokens; a paid plan's is many times this. An
 * answer with a larger limit, or with none, is from an account that could
 * be charged: the coach stops.
 */
export const GROQ_FREE_TOKENS_PER_MINUTE = 8000;

/** Whether an answer of Groq's says the account is on the free plan. */
export function onFreePlan(headers: Headers): boolean {
  const said = headers.get('x-ratelimit-limit-tokens');
  if (said === null || !/^\d{1,9}$/.test(said.trim())) {
    return false;
  }
  const limit = Number(said.trim());
  return limit > 0 && limit <= GROQ_FREE_TOKENS_PER_MINUTE;
}

export async function completeWithGroq(
  settings: ProviderSettings, input: CompletionInput,
): Promise<Completion> {
  let answer: Response;
  try {
    answer = await settings.fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${settings.key}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: settings.model,
        messages: [{ role: 'system', content: input.system }, ...input.messages],
        response_format: {
          type: 'json_schema',
          json_schema: { name: input.schemaName, strict: true, schema: input.schema },
        },
        reasoning_effort: 'low',
        include_reasoning: false,
        temperature: 0.3,
        max_completion_tokens: input.maxTokens,
      }),
      signal: input.signal,
    });
  } catch (error) {
    return failureOf(error, input.signal);
  }
  if (answer.status === 429) {
    await answer.body?.cancel().catch(() => undefined);
    return { failure: 'RATE' };
  }
  if (answer.ok && !onFreePlan(answer.headers)) {
    let counted: any = null;
    try {
      counted = await answer.json();
    } catch {
      // Nothing to count.
    }
    return {
      failure: 'NOT_FREE',
      usage: {
        in: count(counted?.usage?.prompt_tokens), out: count(counted?.usage?.completion_tokens), cached: 0,
      },
    };
  }
  if (!answer.ok) {
    // The provider's own words are never read: they could repeat the request.
    await answer.body?.cancel().catch(() => undefined);
    return { failure: 'DOWN' };
  }
  let body: any;
  try {
    body = await answer.json();
  } catch (error) {
    return failureOf(error, input.signal);
  }
  const usage = {
    in: count(body?.usage?.prompt_tokens),
    out: count(body?.usage?.completion_tokens),
    cached: count(body?.usage?.prompt_tokens_details?.cached_tokens),
  };
  const choice = body?.choices?.[0];
  return parsed(choice?.message?.content, usage, choice?.finish_reason === 'length');
}
