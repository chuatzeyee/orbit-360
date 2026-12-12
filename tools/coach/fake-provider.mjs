// A stand-in for the model provider, for the tests, the scripted part of the
// evaluation and the local server. It answers the one address the coach
// calls on Groq, in Groq's shape, and keeps every request it was sent so
// that a test can look at exactly what would have left Orbit. It calls
// nobody. Nothing here is deployed: the Edge Function does not import it.
import { restUrl } from '../db/local.mjs';

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

/** What the request's system message offers: the comments and figures a reply may name. */
export function offered(body) {
  const system = body?.messages?.[0]?.content ?? '';
  const comments = [...system.matchAll(/^\[(c\d+)\] /gm)].map((found) => found[1]);
  const figures = [];
  let question = null;
  for (const line of system.split('\n')) {
    const head = /^(q\d+) rating /.exec(line);
    if (head) {
      question = head[1];
    } else if (/^q\d+ /.test(line)) {
      question = null;
    } else if (question && line.startsWith(' ')) {
      if (/\bpeers mean /.test(line)) figures.push({ questionId: question, group: 'PEER' });
      if (/\bdirect reports mean /.test(line)) figures.push({ questionId: question, group: 'DIRECT_REPORT' });
      if (/\byou \d/.test(line)) figures.push({ questionId: question, group: 'SELF' });
      if (/\byour manager \d/.test(line)) figures.push({ questionId: question, group: 'MANAGER' });
    }
  }
  return { system, comments, figures };
}

/** A reply a careful model would give: plain, short, naming one comment and one figure by id. */
export function carefulReply(body) {
  const { comments, figures } = offered(body);
  return {
    text: 'Here is one place to begin. The report points to something worth a closer look, and it may help to think of a recent situation it could describe.',
    quotes: comments.slice(0, 1),
    figures: figures.slice(0, 1),
    ask: 'Which recent situation comes to mind?',
  };
}

const tokens = (text) => Math.ceil(String(text).length / 4);

/** An answer in Groq's shape. `content` is the reply as an object, or a string to send as it is. */
export function groqAnswer(body, content, extra = {}) {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  const promptTokens = tokens(JSON.stringify(body?.messages ?? []));
  return new Response(
    JSON.stringify({
      id: 'fake',
      model: body?.model,
      choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: extra.finishReason ?? 'stop' }],
      usage: {
        prompt_tokens: extra.promptTokens ?? promptTokens,
        completion_tokens: tokens(text),
        total_tokens: (extra.promptTokens ?? promptTokens) + tokens(text),
      },
    }),
    {
      status: 200,
      headers: {
        'content-type': 'application/json',
        // Groq says an account's own limit with every answer: 8,000 tokens a minute on the free plan.
        'x-ratelimit-limit-tokens': String(extra.tokensPerMinute ?? 8000),
        ...(extra.headers ?? {}),
      },
    },
  );
}

/**
 * A provider that plays a script. `script(body, call)` answers each request:
 * an object is sent as the model's reply, a string as raw text, a Response
 * as it is, and a thrown error is a connection that failed. With no script
 * it gives the careful reply. Every request is kept in `calls`.
 */
export function fakeProvider(script = (body) => carefulReply(body)) {
  const calls = [];
  const provider = async (url, init = {}) => {
    const body = JSON.parse(init.body);
    calls.push({ url: String(url), headers: { ...init.headers }, body });
    const said = await script(body, calls.length, init);
    return said instanceof Response ? said : groqAnswer(body, said);
  };
  provider.calls = calls;
  return provider;
}

/**
 * The fetch the coach is given off the hosted platform. Calls to the Data
 * API of `supabaseUrl` go to the local harness (the hosted path /rest/v1/rpc/
 * is /rpc/ there); calls to Groq go to `provider`; a call to anywhere else
 * fails, so that a test would see the coach reach for a host it should not.
 */
export function routedFetch(supabaseUrl, provider, seen = []) {
  const base = supabaseUrl.replace(/\/+$/, '');
  return async (url, init = {}) => {
    const address = String(url);
    seen.push(address);
    if (address.startsWith(`${base}/rest/v1/rpc/`)) {
      return fetch(`${restUrl()}/rpc/${address.slice(`${base}/rest/v1/rpc/`.length)}`, init);
    }
    if (address === GROQ_URL) {
      return provider(address, init);
    }
    throw new Error(`the coach called an address it should not: ${new URL(address).host}`);
  };
}
