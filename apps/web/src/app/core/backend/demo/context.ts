import type {
  AuditAction,
  AuditEntityType,
  AuditValue,
  DateOnly,
  Id,
  UserRole,
} from '@orbit360/contract';
import type { BackendRequest } from '../answers';
import type { DemoState, ReadState, UserRow } from './state';

/** Who may call an operation: anyone, anyone signed in, or a person of at least this role. */
export type Access = 'PUBLIC' | 'SIGNED_IN' | UserRole;

/** One entry for the audit trail, as a handler states it. */
export interface AuditNote {
  readonly action: AuditAction;
  readonly entityType?: AuditEntityType;
  readonly entityId?: string;
  readonly entityLabel?: string;
  readonly facts?: Readonly<Record<string, AuditValue>>;
  /** Where the actor is not the signed-in person: a sign-in, which has nobody signed in before it. */
  readonly actorId?: UserRow['id'] | null;
}

/** What every handler is given. `Me` is the signed-in person, or `null` on a public operation. */
export interface ReadContext<Me extends UserRow | null = UserRow> {
  /** The records as they stand. */
  readonly state: ReadState;
  /** The identifiers in the address, by the names the route gives them. Each is well formed. */
  readonly params: Readonly<Record<string, string>>;
  readonly query: BackendRequest['query'];
  readonly body: unknown;
  /** The moment of the request, from the one clock. */
  readonly now: Date;
  /** The calendar date in product time at that moment. */
  readonly today: DateOnly;
  /** The signed-in person as the records have them now. */
  readonly me: Me;
  /** Values too large for the snapshot, by a key of the handler's choosing. */
  readonly memory: Map<string, unknown>;
}

/** What a handler that changes records is given as well. */
export interface WriteContext<Me extends UserRow | null = UserRow>
  extends ReadContext<Me> {
  /** A copy of the records whose lists may be replaced. It takes the state's place only if the handler returns. */
  readonly state: DemoState;
  /** A new identifier, as a server would generate one. */
  newId<T extends Id<string>>(): T;
  /** Adds an entry to the audit trail, in the same change. */
  audit(note: AuditNote): void;
  /** The state the demonstration begins with, dated from now. */
  freshSeed(): DemoState;
}

/** One operation: who may call it, whether it changes anything, and what it does. */
export type Route =
  | {
      readonly kind: 'read';
      readonly access: Access;
      readonly run: (context: ReadContext<never>) => unknown;
    }
  | {
      readonly kind: 'write';
      readonly access: Access;
      readonly run: (context: WriteContext<never>) => unknown;
    };

/** An operation that reads. A public one may have nobody signed in. */
export function read(
  access: 'PUBLIC',
  run: (context: ReadContext<UserRow | null>) => unknown,
): Route;
export function read(
  access: Exclude<Access, 'PUBLIC'>,
  run: (context: ReadContext) => unknown,
): Route;
export function read(
  access: Access,
  run: (context: ReadContext<never>) => unknown,
): Route {
  return { kind: 'read', access, run };
}

/** An operation that changes records: whole, or not at all. */
export function write(
  access: 'PUBLIC',
  run: (context: WriteContext<UserRow | null>) => unknown,
): Route;
export function write(
  access: Exclude<Access, 'PUBLIC'>,
  run: (context: WriteContext) => unknown,
): Route;
export function write(
  access: Access,
  run: (context: WriteContext<never>) => unknown,
): Route {
  return { kind: 'write', access, run };
}
