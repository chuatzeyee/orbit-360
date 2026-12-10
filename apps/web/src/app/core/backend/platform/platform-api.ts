import type { PlatformAuth } from '../platform-seam';
import { platformCodeOf, refusalFrom } from './error-codes';
import type { Rpc } from './rpc-client';

/** A call that went well, or the refusal in the application's words with the platform's own code where it has one. */
export type ApiResult<T> =
  | { readonly ok: true; readonly data: T }
  | {
      readonly ok: false;
      /** The contract's code, as every page already reads it. */
      readonly code: string;
      /** The platform's own code, where the refusal is one of its additions. */
      readonly platformCode: string | null;
      readonly message: string;
      readonly details: unknown;
    };

export type WorkspaceRole = 'SUPER_ADMIN' | 'HR_ADMIN' | 'MANAGER' | 'STAFF';

export interface PlatformStatus {
  readonly open: boolean;
  readonly readOnly: boolean;
  readonly preview: boolean;
  readonly full: boolean;
  readonly notice: string | null;
}

export interface Membership {
  readonly id: string;
  readonly name: string;
  readonly role: WorkspaceRole;
  readonly suspended: boolean;
}

/** An invitation as `session` and `invitations` return it: the workspace by name only, and who added the person. */
export interface Invitation {
  readonly id: string;
  readonly workspaceName: string;
  readonly role: WorkspaceRole;
  /** The verified address of the administrator who added the person. */
  readonly invitedByEmail: string | null;
  readonly addedAt: string;
  readonly declined: boolean;
}

export interface AccountSession {
  /** The verified Google address; null where Google has not verified it. */
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly displayName: string;
  readonly memberships: readonly Membership[];
  readonly invitations: readonly Invitation[];
  readonly declinedCount: number;
  readonly canCreateWorkspace: boolean;
  readonly cannotCreateReason: string | null;
}

export interface CreatedWorkspace {
  readonly id: string;
  readonly name: string;
  readonly role: WorkspaceRole;
}

/**
 * The functions that have no route of the web client's contract: the
 * account, its workspaces and its invitations. Each is one typed call. Where
 * a function takes a workspace, it is given: these are called from pages that
 * stand outside any one workspace.
 */
export interface PlatformApi {
  platformStatus(): Promise<ApiResult<PlatformStatus>>;
  session(): Promise<ApiResult<AccountSession>>;
  invitations(includeDeclined?: boolean): Promise<ApiResult<{ readonly items: readonly Invitation[] }>>;
  acceptInvitation(invitationId: string): Promise<ApiResult<unknown>>;
  declineInvitation(invitationId: string): Promise<ApiResult<unknown>>;
  createWorkspace(name: string): Promise<ApiResult<CreatedWorkspace>>;
  leaveWorkspace(workspaceId: string): Promise<ApiResult<unknown>>;
  deleteWorkspace(workspaceId: string, confirmName: string): Promise<ApiResult<unknown>>;
  /** Everything the workspace holds, as one document to save as a file. */
  exportWorkspace(workspaceId: string): Promise<ApiResult<unknown>>;
  deleteMyAccount(): Promise<ApiResult<unknown>>;
  unlinkPerson(workspaceId: string, personId: string): Promise<ApiResult<unknown>>;
  deleteCycle(workspaceId: string, cycleId: string, confirmName: string): Promise<ApiResult<unknown>>;
}

export function createPlatformApi(rpc: Rpc, auth: PlatformAuth): PlatformApi {
  void auth;
  async function call<T>(
    name: string,
    args: Readonly<Record<string, unknown>> = {},
  ): Promise<ApiResult<T>> {
    const result = await rpc(name, args);
    if (result.ok) {
      return { ok: true, data: result.data as T };
    }
    const refusal = refusalFrom(result);
    return {
      ok: false,
      code: refusal.code,
      platformCode: platformCodeOf(result.body),
      message: refusal.message,
      details: refusal.details ?? null,
    };
  }

  return {
    platformStatus: () => call('platform_status'),
    session: () => call('session'),
    invitations: (includeDeclined = false) =>
      call('invitations', { include_declined: includeDeclined }),
    acceptInvitation: (invitationId) =>
      call('accept_invitation', { invitation_id: invitationId }),
    declineInvitation: (invitationId) =>
      call('decline_invitation', { invitation_id: invitationId }),
    createWorkspace: (name) => call('create_workspace', { name }),
    leaveWorkspace: (ws) => call('leave_workspace', { ws }),
    deleteWorkspace: (ws, confirmName) =>
      call('delete_workspace', { ws, confirm_name: confirmName }),
    exportWorkspace: (ws) => call('export_workspace', { ws }),
    deleteMyAccount: () => call('delete_my_account'),
    unlinkPerson: (ws, personId) =>
      call('unlink_person', { ws, person_id: personId }),
    deleteCycle: (ws, cycleId, confirmName) =>
      call('delete_cycle', { ws, cycle_id: cycleId, confirm_name: confirmName }),
  };
}
