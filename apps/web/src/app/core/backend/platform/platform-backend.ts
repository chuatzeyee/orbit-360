import { randomUuid } from '@orbit360/engine';
import {
  Refusal,
  failure,
  invalid,
  metaOf,
  notBuilt,
  success,
  unauthenticated,
  unforeseen,
  type DemoAnswer,
  type DemoRequest,
} from '../demo/answers';
import { isId } from '@orbit360/contract';
import { loadPlatformConfig, type PlatformConfig } from '../platform-config';
import type { PlatformAuth } from '../platform-seam';
import type { Asked, TabStore } from './context';
import { refusalFrom } from './error-codes';
import type { LogoDrawer } from './logo';
import { OPERATIONS } from './operations';
import { createPlatformApi, type PlatformApi } from './platform-api';
import { createRpcClient, type Rpc } from './rpc-client';
import { matchRoute } from './route-match';

export interface PlatformBackendOptions {
  readonly config: PlatformConfig;
  readonly auth: PlatformAuth;
  readonly fetch?: typeof fetch;
  readonly clock?: () => Date;
  readonly newId?: () => string;
  /** Where what lasts with the tab is kept. The tab's own storage, or memory where there is none. */
  readonly kept?: TabStore;
  /** Called once for every request sent to the Data API. */
  readonly onCall?: (name: string) => void;
  /** How a chosen logo is drawn small. The browser's canvas, unless given. */
  readonly drawLogo?: LogoDrawer;
}

/** The platform's backend: one function from a request to an answer, and the calls that have no route. */
export interface PlatformBackend {
  answer(request: DemoRequest): Promise<DemoAnswer>;
  readonly api: PlatformApi;
}

function memoryStore(): TabStore {
  const held = new Map<string, string>();
  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
  };
}

function tabStore(): TabStore {
  try {
    const storage = globalThis.sessionStorage;
    if (storage) {
      const fallback = memoryStore();
      return {
        getItem: (key) => {
          try {
            return storage.getItem(key);
          } catch {
            return fallback.getItem(key);
          }
        },
        setItem: (key, value) => {
          try {
            storage.setItem(key, value);
          } catch {
            fallback.setItem(key, value);
          }
        },
        removeItem: (key) => {
          try {
            storage.removeItem(key);
          } catch {
            fallback.removeItem(key);
          }
        },
      };
    }
  } catch {
    // A browser that blocks storage keeps what it can in memory.
  }
  return memoryStore();
}

/** What a function returned, or the refusal thrown as the application's own. */
async function returned<T>(
  rpc: Rpc,
  name: string,
  args: Readonly<Record<string, unknown>>,
  seen: { requestId: string | null },
): Promise<T> {
  const result = await rpc(name, args);
  if (!result.ok) {
    throw refusalFrom(result);
  }
  seen.requestId = result.requestId ?? seen.requestId;
  return result.data as T;
}

/**
 * Answers the web client's requests from the platform's database. Every
 * operation of the registry is either built on the functions of the Data API
 * or hidden; a hidden one answers 501, as an operation the demonstration has
 * not built does, and no page reaches it.
 */
export function createPlatformBackend(
  options: PlatformBackendOptions,
): PlatformBackend {
  const { config, auth } = options;
  const clock = options.clock ?? (() => new Date());
  const newId = options.newId ?? randomUuid;
  const kept = options.kept ?? tabStore();
  const memory = new Map<string, unknown>();
  const rpc = createRpcClient({
    config,
    auth,
    fetch: options.fetch,
    onCall: options.onCall,
  });

  async function answer(request: DemoRequest): Promise<DemoAnswer> {
    const now = clock();
    const seen: { requestId: string | null } = { requestId: null };
    const meta = () => metaOf(seen.requestId ?? newId(), now);
    try {
      const { key, params } = matchRoute(request.method, request.path);
      const operation = OPERATIONS[key];
      if (operation === 'hidden') {
        throw notBuilt(key);
      }
      for (const [name, value] of Object.entries(params)) {
        if (!isId(value)) {
          throw invalid(name, 'Must be a well-formed identifier.');
        }
      }
      const workspace = (): string => {
        const id = auth.workspaceId();
        if (id === null) {
          throw unauthenticated();
        }
        return id;
      };
      const asked: Asked = {
        params,
        query: request.query,
        body: request.body,
        now,
        workspace,
        call: (name, args = {}) =>
          returned(rpc, name, { ws: workspace(), ...args }, seen),
        callAccount: (name, args = {}) => returned(rpc, name, args, seen),
        auth,
        config,
        memory,
        kept,
        newId,
        drawLogo: options.drawLogo,
      };
      return success(await operation(asked), meta());
    } catch (thrown) {
      if (thrown instanceof Refusal) {
        return failure(thrown, meta());
      }
      console.error('The platform backend could not answer a request.', thrown);
      return unforeseen(meta());
    }
  }

  return { answer, api: createPlatformApi(rpc, auth) };
}

let shared: Promise<PlatformBackend> | undefined;

/** The one backend of the page, made at first need from the configuration served beside the application. */
function sharedBackend(auth: PlatformAuth): Promise<PlatformBackend> {
  shared ??= loadPlatformConfig().then((config) => {
    if (config === null) {
      throw new Error('This build has no platform configuration.');
    }
    return createPlatformBackend({ config, auth });
  });
  // A page that could not read the configuration tries again at its next request.
  shared.catch(() => (shared = undefined));
  return shared;
}

/** The function the interceptor calls. */
export function answer(
  request: DemoRequest,
  auth: PlatformAuth,
): Promise<DemoAnswer> {
  return sharedBackend(auth).then(
    (backend) => backend.answer(request),
    () =>
      failure(
        new Refusal(
          'SERVICE_UNAVAILABLE',
          'Orbit could not be reached. Try again in a moment.',
        ),
        metaOf(randomUuid(), new Date()),
      ),
  );
}

/**
 * The calls that have no route (the account, its workspaces, its
 * invitations), on the same backend the interceptor answers with. `null`
 * where this build has no platform configuration.
 */
export function platformApi(auth: PlatformAuth): Promise<PlatformApi | null> {
  return sharedBackend(auth).then(
    ({ api }) => api,
    () => null,
  );
}
