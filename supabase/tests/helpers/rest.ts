// Calls through the Data API of the harness: the same door a browser has.
import { restUrl } from '../../../tools/db/local.mjs';
import type { Persona } from './personas.ts';

export interface Answer {
  status: number;
  body: any;
  headers: Headers;
}

export type Caller = Persona | { token: string } | null;

export interface CallOptions {
  method?: string;
  headers?: Record<string, string>;
  /** The body exactly as given, instead of the arguments as JSON. */
  rawBody?: string;
  path?: string;
}

export const REST = restUrl();

/** One call of a function of api. A null caller is nobody: no token at all. */
export async function call(
  who: Caller,
  name: string,
  args: Record<string, unknown> = {},
  options: CallOptions = {},
): Promise<Answer> {
  const method = options.method ?? 'POST';
  const headers: Record<string, string> = { ...options.headers };
  if (who) {
    headers.authorization = `Bearer ${who.token}`;
  }
  let body: string | undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    headers['content-type'] ??= 'application/json';
    body = options.rawBody ?? JSON.stringify(args);
  }
  const answer = await fetch(`${REST}${options.path ?? `/rpc/${name}`}`, {
    method,
    headers,
    body,
  });
  const text = await answer.text();
  let parsed: any = text;
  try {
    parsed = text === '' ? null : JSON.parse(text);
  } catch {
    // Not JSON: the text is what the test will look at.
  }
  return { status: answer.status, body: parsed, headers: answer.headers };
}

/** A request to any address of the Data API, for the attacks on its surface. */
export async function raw(
  who: Caller,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<Answer> {
  return call(who, '', {}, {
    method,
    path,
    headers,
    rawBody: body === undefined ? '' : JSON.stringify(body),
  });
}
