// The coach, as one function of a request. It runs the same under Deno on
// Supabase (index.ts) and under Node beside the local harness
// (tools/coach/serve.mjs, the tests): web-standard fetch, Request, Response
// and crypto.subtle only, and no import from outside this folder.
//
// The one rule: the model is given only the caller's own released report,
// read with the caller's own token, with names removed. It has no tools and
// no memory, and nothing of a request or a reply is stored or logged.
import { corsHeaders } from './cors.ts';
import { type Caller, type DataAnswer, rpc } from './data-api.ts';
import {
  type CoachAnswer, type CoachRequest, LIMITS, readRequest, REFUSAL_MESSAGE, REFUSAL_STATUS,
  type RefusalCode, type Reply, REPORT_TOO_LARGE,
} from './shapes.ts';
import { CHOICE_TEXT, FIXED_TEXT, matchFixed } from './refusals.ts';
import {
  type Comment, readReport, type ReportModel, withheldGroups, writeReport,
} from './report-text.ts';
import { maskNames } from './names.ts';
import { promptHash, SCHEMA, SCHEMA_NAME, systemMessage } from './prompt.ts';
import { type ChatMessage, complete, type ProviderName, type ProviderSettings } from './provider.ts';
import { type CheckReason, checkReply } from './check-reply.ts';
import { draw } from './draw.ts';
import { type Place, sign, verifyHistory } from './sign.ts';
import { estimateTokens, SIZES, weigh } from './budget.ts';

export interface Deps {
  supabaseUrl: string | null;
  provider: ProviderName | null;
  model: string | null;
  key: string | null;
  account: string | null;
  signing: string | null;
  proof: string | null;
  /** True only on a developer's machine: lets pages on localhost call the function. */
  local: boolean;
  fetch: typeof fetch;
  random: (bytes: number) => Uint8Array;
  /** One line with a reference and a code. Never anything of a request or a reply. */
  log: (line: string) => void;
  timeoutMs: number;
}

export interface Env {
  get(name: string): string | undefined;
}

/** The settings, from the environment. The only platform variable read is SUPABASE_URL. */
export function depsFromEnv(env: Env): Deps {
  const read = (name: string): string | null => {
    const value = env.get(name);
    return value === undefined || value.trim() === '' ? null : value.trim();
  };
  const provider = read('ORBIT_COACH_PROVIDER');
  return {
    supabaseUrl: read('SUPABASE_URL'),
    provider: provider === 'groq' || provider === 'cloudflare' ? provider : null,
    model: read('ORBIT_COACH_MODEL'),
    key: read('ORBIT_COACH_KEY'),
    account: read('ORBIT_COACH_ACCOUNT'),
    signing: read('ORBIT_COACH_SIGNING'),
    proof: read('ORBIT_COACH_PROOF'),
    local: read('ORBIT_COACH_LOCAL') === 'yes',
    fetch: (input, init) => fetch(input, init),
    random: (bytes) => crypto.getRandomValues(new Uint8Array(bytes)),
    log: (line) => console.error(line),
    timeoutMs: 20000,
  };
}

interface Ready extends Deps {
  supabaseUrl: string;
  provider: ProviderName;
  model: string;
  key: string;
  signing: string;
  proof: string;
}

function ready(deps: Deps): deps is Ready {
  return Boolean(
    deps.supabaseUrl && deps.provider && deps.model && deps.key &&
    deps.signing && deps.signing.length >= 32 && deps.proof && deps.proof.length >= 32 &&
    (deps.provider !== 'cloudflare' || deps.account),
  );
}

const BUSY_WAIT_SECONDS = 60;

class Refused extends Error {
  code: RefusalCode;
  status: number;
  words: string;
  retryAfterSeconds: number | undefined;
  constructor(code: RefusalCode, options: { status?: number; words?: string; retryAfterSeconds?: number } = {}) {
    super(code);
    this.code = code;
    this.status = options.status ?? REFUSAL_STATUS[code];
    this.words = options.words ?? REFUSAL_MESSAGE[code];
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

/** What a refusal of the Data API means for the reader. Its own words are not passed on. */
function refusalOf(answer: DataAnswer, reading: boolean): Refused {
  const code = typeof answer.body?.code === 'string' ? answer.body.code : '';
  if (answer.status === 401 || code === 'UNAUTHENTICATED') {
    return new Refused('UNAUTHENTICATED');
  }
  if (code === 'COACH_BUSY') {
    // Always the same wait: how long is left of somebody else's minute is
    // not said.
    return new Refused('COACH_BUSY', { retryAfterSeconds: BUSY_WAIT_SECONDS });
  }
  if (code === 'COACH_OFF' || code === 'COACH_LIMIT_SERVICE' || code === 'COACH_LIMIT_ORGANISATION' || code === 'COACH_LIMIT_PERSON') {
    return new Refused(code);
  }
  if (answer.status === 404) {
    return new Refused(reading ? 'REPORT_NOT_FOUND' : 'COACH_OFF');
  }
  if (answer.status === 403) {
    return new Refused('COACH_OFF');
  }
  if (answer.status === 429) {
    // The gate's own limit on the account's calls.
    return new Refused('COACH_BUSY', { retryAfterSeconds: BUSY_WAIT_SECONDS });
  }
  return new Refused('COACH_UNAVAILABLE');
}

function fixedReply(kind: keyof typeof FIXED_TEXT): Reply {
  return { text: FIXED_TEXT[kind], figures: [], quotes: [], ask: null, fixed: kind };
}

/** Earlier turns as the model is sent them: names replaced, the newest kept, within the size. */
function historyMessages(
  request: CoachRequest, report: ReportModel, sent: Map<string, Comment>, capTokens: number,
): ChatMessage[] {
  const pairs: ChatMessage[][] = [];
  for (let at = 0; at + 1 < request.history.length; at += 2) {
    const reader = request.history[at];
    const coach = request.history[at + 1];
    if (reader.role !== 'reader' || coach.role !== 'coach') {
      continue;
    }
    const shownIds = coach.reply.quotes
      .map((quote) => [...sent.values()].find((c) => c.text === quote.text && c.questionId === quote.questionId)?.key)
      .filter((key): key is string => typeof key === 'string');
    const said = [coach.reply.text, coach.reply.ask ?? '', shownIds.length > 0 ? `(shown: ${shownIds.join(', ')})` : '']
      .filter((part) => part !== '')
      .join(' ');
    pairs.push([
      { role: 'user', content: maskNames(reader.text, report.mask) },
      { role: 'assistant', content: maskNames(said, report.mask) },
    ]);
  }
  const size = (pair: ChatMessage[]) => weigh(pair[0].content) + weigh(pair[1].content);
  while (pairs.length > 0 && pairs.reduce((sum, pair) => sum + size(pair), 0) > capTokens) {
    pairs.shift();
  }
  return pairs.flat();
}

async function answerOf(request: Request, deps: Deps): Promise<CoachAnswer> {
  if (!ready(deps)) {
    throw new Refused('COACH_OFF');
  }
  const authorization = request.headers.get('authorization') ?? '';
  if (!/^Bearer [A-Za-z0-9._~+/=-]{20,4096}$/.test(authorization)) {
    throw new Refused('UNAUTHENTICATED');
  }
  const caller: Caller = { authorization, apikey: request.headers.get('apikey') };

  // The size is checked before anything is parsed.
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (!Number.isFinite(declared) || declared > LIMITS.bodyBytes) {
    throw new Refused('COACH_BAD_REQUEST');
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > LIMITS.bodyBytes) {
    throw new Refused('COACH_BAD_REQUEST');
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new Refused('COACH_BAD_REQUEST');
  }
  const asked = readRequest(body);
  if (!asked) {
    throw new Refused('COACH_BAD_REQUEST');
  }
  const at = { ws: asked.ws, cycle_id: asked.cycleId };
  const call = (name: string, args: Record<string, unknown>) =>
    rpc(deps.fetch, deps.supabaseUrl, caller, name, args);

  // The caller's own released report, as the caller. There is no other door.
  const read = await call('my_report_cells', at);
  if (read.status !== 200) {
    throw refusalOf(read, true);
  }
  const status = await call('coach_status', at);
  if (status.status !== 200) {
    throw refusalOf(status, false);
  }
  if (status.body?.offered !== true) {
    throw new Refused('COACH_OFF');
  }
  const report = readReport(read.body);
  const conversation = { ws: asked.ws, cycleId: asked.cycleId, personId: report.personId };

  const place = await verifyHistory(deps.signing, conversation, asked.history, deps.random);
  if (!place) {
    throw new Refused('COACH_HISTORY_REFUSED');
  }
  const said = asked.message ?? CHOICE_TEXT[asked.choice!];
  const finish = async (kind: CoachAnswer['kind'], reply: Reply, partial: boolean): Promise<CoachAnswer> => ({
    kind,
    said,
    reply,
    signature: await sign(deps.signing, conversation, place, said, reply),
    partial,
  });

  // A question no model is asked: answered with fixed words, with nothing
  // reserved and nothing sent anywhere.
  if (asked.message !== null) {
    const fixed = matchFixed(asked.message, withheldGroups(report));
    if (fixed) {
      return finish('FIXED', fixedReply(fixed), false);
    }
  }

  const written = writeReport(report, place.marker, SIZES.reportTokens);
  if (!written) {
    throw new Refused('COACH_BAD_REQUEST', { words: REPORT_TOO_LARGE });
  }
  const system = systemMessage(written.text, place.marker);
  const messages: ChatMessage[] = [
    ...historyMessages(asked, report, written.sent, SIZES.historyTokens),
    { role: 'user', content: maskNames(said, report.mask) },
  ];
  const input = estimateTokens(system) + messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
  if (input > SIZES.inputTokens) {
    throw new Refused('COACH_BAD_REQUEST', { words: REPORT_TOO_LARGE });
  }
  const worstCase = input + SIZES.outputTokens;
  const hash = await promptHash();
  const settings: ProviderSettings = {
    provider: deps.provider, model: deps.model, key: deps.key, account: deps.account, fetch: deps.fetch,
  };
  const readerTexts = [said, ...asked.history.flatMap((item) => (item.role === 'reader' ? [item.text] : []))];

  const reasons: CheckReason[] = [];
  let earlier: string | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    // The worst case of this one call is taken out of every ceiling first.
    // A second call for the same turn is a second request and is reserved
    // again in full; it is not a second turn of the person.
    const reserved = await call('coach_reserve', {
      ...at, proof: deps.proof, provider: deps.provider, model: deps.model,
      prompt_hash: hash, tokens: worstCase, retry_of: earlier,
    });
    if (reserved.status !== 200 || typeof reserved.body?.reservation !== 'string') {
      throw attempt === 0 ? refusalOf(reserved, false) : new Refused('COACH_UNAVAILABLE');
    }
    const reservation: string = reserved.body.reservation;
    const settle = (tokens: number, notFree = false) =>
      call('coach_settle', { reservation, proof: deps.proof, tokens, not_free: notFree });

    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), deps.timeoutMs);
    let completion;
    try {
      completion = await complete(settings, {
        system, messages, schemaName: SCHEMA_NAME, schema: SCHEMA,
        maxTokens: SIZES.outputTokens, signal: stop.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if ('failure' in completion && completion.failure === 'NOT_FREE') {
      // The provider's account is not on the free plan, or does not say so:
      // this call may have been charged for, and no other is made. The
      // database switches the coach off for the whole service until the
      // operator has looked, and the answer is thrown away unread.
      await settle((completion.usage?.in ?? 0) + (completion.usage?.out ?? 0), true);
      deps.log(`coach ${reservation.slice(0, 8)} NOT_FREE`);
      throw new Refused('COACH_OFF');
    }
    if ('failure' in completion && completion.failure !== 'BAD') {
      // Never reached the model: the reservation is given back. Over the
      // provider's own limit, or no answer in time: it stays spent, since
      // the provider may have counted it.
      if (completion.failure === 'DOWN') {
        await settle(0);
      }
      throw new Refused('COACH_UNAVAILABLE');
    }
    const usage = completion.usage;
    if (usage && usage.in + usage.out > 0) {
      await settle(usage.in + usage.out);
    }
    const checked: ReturnType<typeof checkReply> =
      'failure' in completion
        ? { ok: false, reason: 'SHAPE' }
        : checkReply(completion.json, { report, sent: written.sent, marker: place.marker, readerTexts });
    if (checked.ok) {
      return finish('REPLY', draw(report, written.sent, checked.reply), written.partial);
    }
    reasons.push(checked.reason);
    earlier = reservation;
  }
  // Twice a verdict on the reader: the fixed words say what the coach will not do.
  if (reasons.every((reason) => reason === 'VERDICT')) {
    return finish('FIXED', fixedReply('WORTH'), false);
  }
  throw new Refused('COACH_UNAVAILABLE');
}

export async function handle(request: Request, deps: Deps): Promise<Response> {
  const cors = corsHeaders(request.headers.get('origin'), deps.local);
  const json = (status: number, body: unknown): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== 'POST') {
    return json(405, { code: 'COACH_BAD_REQUEST', message: REFUSAL_MESSAGE.COACH_BAD_REQUEST });
  }
  try {
    return json(200, await answerOf(request, deps));
  } catch (error) {
    if (error instanceof Refused) {
      return json(error.status, {
        code: error.code,
        message: error.words,
        ...(error.retryAfterSeconds === undefined ? {} : { retryAfterSeconds: error.retryAfterSeconds }),
      });
    }
    // A fault of ours. What went wrong is not written down: an error's text
    // could repeat a report. A reference and a code are all the log holds.
    const reference = [...deps.random(4)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    try {
      deps.log(`coach ${reference} FAULT`);
    } catch {
      // Nothing to do: the reader is still answered.
    }
    return json(503, { code: 'COACH_UNAVAILABLE', message: REFUSAL_MESSAGE.COACH_UNAVAILABLE });
  }
}
