import { rpcAddress, type PlatformConfig } from '../platform-config';
import type { PlatformAuth } from '../platform-seam';
import type { Refused } from './error-codes';

/** A call that succeeded: what the function returned, and the gateway's request identifier where it gave one. */
export interface Returned {
  readonly ok: true;
  readonly data: unknown;
  readonly requestId: string | null;
}

export type RpcResult = Returned | Refused;

/** One call of a function of the Data API by name, with its arguments by name. */
export type Rpc = (
  name: string,
  args?: Readonly<Record<string, unknown>>,
) => Promise<RpcResult>;

export interface RpcClientOptions {
  readonly config: PlatformConfig;
  readonly auth: PlatformAuth;
  readonly fetch?: typeof fetch;
  /** Called once for every request sent: a test counts the calls a page costs. */
  readonly onCall?: (name: string) => void;
}

/** A code the Data API or the database gives for a token it will not take. */
function refusesToken(status: number, body: unknown): boolean {
  if (status === 401) {
    return true;
  }
  const code = (body as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^PGRST30[1-3]$/.test(code);
}

/**
 * The hand-written client of the Data API: every function is a POST with its
 * arguments as JSON. It keeps no token: it asks the session keeper for one
 * before each call. A call the server will not take the token for is tried
 * once more after one refresh; refused again, the session is over.
 */
export function createRpcClient(options: RpcClientOptions): Rpc {
  const { config, auth } = options;
  const send = options.fetch ?? globalThis.fetch.bind(globalThis);

  async function once(
    name: string,
    args: Readonly<Record<string, unknown>>,
    token: string | null,
  ): Promise<RpcResult> {
    options.onCall?.(name);
    let answer: Response;
    try {
      answer = await send(rpcAddress(config, name), {
        method: 'POST',
        headers: {
          apikey: config.publishableKey,
          // Signed out, the key alone names the caller as nobody.
          ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
          'Content-Type': 'application/json',
        },
        // Always a body: a call that states no length is turned away.
        body: JSON.stringify(args),
        cache: 'no-store',
        credentials: 'omit',
      });
    } catch {
      return { ok: false, status: 0, body: null };
    }
    let text: string;
    try {
      text = await answer.text();
    } catch {
      // The answer was cut off before its body arrived (the page is leaving, or the line dropped): that is no answer, and never an empty one.
      return { ok: false, status: 0, body: null };
    }
    let body: unknown = null;
    try {
      body = text === '' ? null : JSON.parse(text);
    } catch {
      body = null;
    }
    return answer.ok
      ? { ok: true, data: body, requestId: answer.headers.get('sb-request-id') }
      : { ok: false, status: answer.status, body };
  }

  return async (name, args = {}) => {
    const first = await once(name, args, await auth.accessToken());
    if (first.ok || !refusesToken(first.status, first.body)) {
      return first;
    }
    const fresh = await auth.refreshed();
    if (fresh === null) {
      auth.ended();
      return first;
    }
    const second = await once(name, args, fresh);
    if (!second.ok && refusesToken(second.status, second.body)) {
      auth.ended();
    }
    return second;
  };
}
