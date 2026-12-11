import {
  type AuditEntryId,
  type Id,
  type IsoDateTime,
} from '@orbit360/contract';
import { cycleDates, randomUuid } from '@orbit360/engine';
import {
  Refusal,
  failure,
  forbidden,
  metaOf,
  success,
  unauthenticated,
  unforeseen,
  type BackendAnswer,
  type BackendRequest,
} from '../answers';
import { FOLLOWED_EVENT, type Lasting } from '../demo-events';
import type { Access, AuditNote, ReadContext, WriteContext } from './context';
import { HANDLERS } from './handlers';
import { roleAtLeast } from './logic/people';
import type { Handlers } from './registry';
import { checkParams, createRouter } from './router';
import { seedState } from './seed';
import {
  STATE_VERSION,
  type DemoState,
  type ReadState,
  type UserRow,
} from './state';
import {
  browserStorage,
  memoryStorage,
  snapshotKey,
  tieredStorage,
  windowNameStorage,
  type DemoStorage,
} from './storage';
import { DemoStore, type Seed } from './store';

/** The most entries the audit trail keeps; the oldest go first. */
export const AUDIT_ENTRIES_KEPT = 500;

/** The demonstration's backend: one function from a request to an answer. */
export interface DemoBackend {
  answer(request: BackendRequest): BackendAnswer;
  readonly store: DemoStore;
}

export interface DemoBackendOptions {
  /** Where the snapshot is kept. Memory, unless given. */
  readonly storage?: DemoStorage;
  /** The one clock: the moment of every request, and of the seed. */
  readonly clock?: () => Date;
  /** A new identifier. The platform's random source, unless given. */
  readonly newId?: () => string;
  readonly seed?: Seed;
  readonly handlers?: Handlers;
}

/** The signed-in person as the records have them now; nobody once their account is deactivated or gone. */
export function signedInPerson(state: ReadState): UserRow | null {
  const person =
    state.session &&
    state.users.find((user) => user.id === state.session?.userId);
  return person?.isActive ? person : null;
}

/** Refuses a caller the operation is not open to: nobody signed in, or a role below the one it asks for. */
function checkAccess(access: Access, me: UserRow | null): void {
  if (access === 'PUBLIC') {
    return;
  }
  if (me === null) {
    throw unauthenticated();
  }
  if (access !== 'SIGNED_IN' && !roleAtLeast(me.role, access)) {
    throw forbidden();
  }
}

export function createDemoBackend(
  options: DemoBackendOptions = {},
): DemoBackend {
  const clock = options.clock ?? (() => new Date());
  const newId = options.newId ?? randomUuid;
  const seed = options.seed ?? seedState;
  const store = new DemoStore(options.storage ?? memoryStorage(), seed, clock);
  const router = createRouter(options.handlers ?? HANDLERS);

  function answer(request: BackendRequest): BackendAnswer {
    const now = clock();
    const requestId = newId();
    const meta = metaOf(requestId, now);
    try {
      const { route, params } = router.match(request.method, request.path);
      const me = signedInPerson(store.read());
      checkAccess(route.access, me);
      checkParams(params);
      const reading = (state: ReadState): ReadContext<UserRow | null> => ({
        state,
        params,
        query: request.query,
        body: request.body,
        now,
        today: cycleDates.todayInProductTime(now),
        me,
        memory: store.memory,
      });
      if (route.kind === 'read') {
        return success(route.run(reading(store.read()) as never), meta);
      }
      const data = store.apply((draft) => {
        const context: WriteContext<UserRow | null> = {
          ...reading(draft),
          state: draft,
          newId: <T extends Id<string>>() => newId() as T,
          audit: (note) => addAudit(draft, note, me, now, requestId, newId),
          freshSeed: () => seed(now),
        };
        return route.run(context as never);
      });
      return success(data, meta);
    } catch (thrown) {
      if (thrown instanceof Refusal) {
        return failure(thrown, meta);
      }
      console.error('The demonstration could not answer a request.', thrown);
      return unforeseen(meta);
    }
  }

  return { answer, store };
}

function addAudit(
  draft: DemoState,
  note: AuditNote,
  me: UserRow | null,
  now: Date,
  requestId: string,
  newId: () => string,
): void {
  const entry = {
    id: newId() as AuditEntryId,
    createdAt: now.toISOString() as IsoDateTime,
    actorId: note.actorId === undefined ? (me?.id ?? null) : note.actorId,
    action: note.action,
    entityType: note.entityType ?? null,
    entityId: note.entityId ?? null,
    entityLabel: note.entityLabel ?? null,
    facts: note.facts ?? {},
    requestId,
  };
  draft.auditEntries = [...draft.auditEntries, entry].slice(
    -AUDIT_ENTRIES_KEPT,
  );
}

let shared: DemoBackend | undefined;
let howLong: () => Lasting = () => 'NONE';

/**
 * The one backend of the page. The snapshot is kept in the browser's storage;
 * where that refuses or is full, in the storage of this tab, and failing that
 * in the name of the window, so that signing out or resetting (each loads the
 * page afresh) does not undo what the visitor did. Another tab of the same
 * browser that changes the snapshot is followed, so two tabs do not drift
 * apart, and the page is told, because who is signed in may have changed.
 */
export function demoBackend(): DemoBackend {
  if (!shared) {
    const key = snapshotKey(STATE_VERSION);
    const storage = tieredStorage([
      {
        storage: browserStorage(
          safely(() => globalThis.localStorage),
          key,
        ),
        lasting: 'BROWSER',
      },
      {
        storage: browserStorage(
          safely(() => globalThis.sessionStorage),
          key,
        ),
        lasting: 'TAB',
      },
      {
        storage: windowNameStorage(
          safely(() => globalThis.window),
          key,
        ),
        lasting: 'TAB',
      },
    ]);
    const backend = createDemoBackend({ storage });
    howLong = storage.lasting;
    safely(() =>
      globalThis.addEventListener('storage', (event) => {
        if (event.key === key || event.key === null) {
          backend.store.reload();
          globalThis.document?.dispatchEvent(new CustomEvent(FOLLOWED_EVENT));
        }
      }),
    );
    shared = backend;
  }
  return shared;
}

/** How long what the page's backend keeps will last, as of its last change. */
export function lasting(): Lasting {
  demoBackend();
  return howLong();
}

/** Reading `localStorage` itself can throw where the browser blocks storage. */
function safely<T>(action: () => T): T | undefined {
  try {
    return action();
  } catch {
    return undefined;
  }
}

/** The function the interceptor calls. */
export function answer(request: BackendRequest): BackendAnswer {
  return demoBackend().answer(request);
}
