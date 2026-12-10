export type WorkspaceRole = 'SUPER_ADMIN' | 'HR_ADMIN' | 'MANAGER' | 'STAFF';

/** The workspace this tab is in. Two tabs may be in two workspaces. */
export interface ChosenWorkspace {
  readonly id: string;
  readonly name: string;
  readonly role: WorkspaceRole;
}

/** Where the choice is kept: an identifier, a name and a role, for this tab only. */
export const WORKSPACE_KEY = 'orbit.ws';

/**
 * The chosen workspace, or null where none is chosen or what is kept is not
 * one. This file is in the first download, so it holds the read alone:
 * choosing and forgetting are in `workspace.choose.ts`.
 */
export function chosenWorkspace(): ChosenWorkspace | null {
  try {
    const { id, name, role } = JSON.parse(
      globalThis.sessionStorage.getItem(WORKSPACE_KEY) ?? 'null',
    ) as Record<string, unknown>;
    return typeof id === 'string' &&
      typeof name === 'string' &&
      typeof role === 'string'
      ? { id, name, role: role as WorkspaceRole }
      : null;
  } catch {
    return null;
  }
}
