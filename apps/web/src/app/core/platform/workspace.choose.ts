import { tabStorage } from './keys';
import {
  WORKSPACE_KEY,
  type ChosenWorkspace,
  type WorkspaceRole,
} from './workspace.store';

/** Chooses a workspace. Whoever calls this loads the page afresh, so no page keeps another workspace's data. */
export function chooseWorkspace({ id, name, role }: ChosenWorkspace): void {
  tabStorage().setItem(WORKSPACE_KEY, JSON.stringify({ id, name, role }));
}

export function forgetWorkspace(): void {
  tabStorage().removeItem(WORKSPACE_KEY);
}

/** The words for each role, as a person reads them. */
export const ROLE_WORDS: Readonly<Record<WorkspaceRole, string>> = {
  SUPER_ADMIN: 'Super administrator',
  HR_ADMIN: 'HR administrator',
  MANAGER: 'Manager',
  STAFF: 'Staff',
};
