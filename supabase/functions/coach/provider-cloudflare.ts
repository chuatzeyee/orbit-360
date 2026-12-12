// Cloudflare Workers AI, on its free allocation: the fallback the operator
// may swap to by hand after the evaluation suite has passed on it. It does
// not enforce a schema for this model, so the shape asked for is written
// into the instructions and the reply is parsed and checked like any other.
// The address is a constant but for the account, which must be 32
// hexadecimal characters.
import {
  type Completion, type CompletionInput, count, failureOf, parsed, type ProviderSettings,
} from './provider.ts';

export const CLOUDFLARE_URL = 'https://api.cloudflare.com/client/v4/accounts';

/** The text of an answer, in whichever of the service's shapes it came. */
function textOf(result: any): unknown {
  if (typeof result?.response === 'string') {
    return result.response;
  }
  const chat = result?.choices?.[0]?.message?.content;
  if (typeof chat === 'string') {
    return chat;
  }
  for (const item of Array.isArray(result?.output) ? result.output : []) {
    for (const part of Array.isArray(item?.content) ? item.content : []) {
      if (item?.type === 'message' && typeof part?.text === 'string') {
        return part.text;
      }
    }
  }
  return null;
}

export async function completeWithCloudflare(
  settings: ProviderSettings, input: CompletionInput,
): Promise<Completion> {
  if (!settings.account || !/^[0-9a-f]{32}$/.test(settings.account) || !/^@cf\/[a-z0-9./_-]+$/.test(settings.model)) {
    return { failure: 'DOWN' };
  }
  let answer: Response;
  try {
    answer = await settings.fetch(`${CLOUDFLARE_URL}/${settings.account}/ai/run/${settings.model}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${settings.key}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            role: 'system',
            content: `${input.system}\n\nAnswer with one JSON object and nothing else, in exactly this shape: ${JSON.stringify(input.schema)}`,
          },
          ...input.messages,
        ],
        reasoning: { effort: 'low' },
        temperature: 0.3,
        max_tokens: input.maxTokens,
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
  if (!answer.ok) {
    await answer.body?.cancel().catch(() => undefined);
    return { failure: 'DOWN' };
  }
  let body: any;
  try {
    body = await answer.json();
  } catch (error) {
    return failureOf(error, input.signal);
  }
  if (body?.success === false) {
    return { failure: 'DOWN' };
  }
  const result = body?.result ?? {};
  const usage = {
    in: count(result?.usage?.prompt_tokens ?? result?.usage?.input_tokens),
    out: count(result?.usage?.completion_tokens ?? result?.usage?.output_tokens),
    cached: 0,
  };
  const cut = result?.choices?.[0]?.finish_reason === 'length' || result?.status === 'incomplete';
  return parsed(textOf(result), usage, cut);
}
