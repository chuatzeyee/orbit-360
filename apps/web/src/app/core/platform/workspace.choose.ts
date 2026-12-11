import { tabStorage } from './keys';
import {
  WORKSPACE_KEY,
  type ChosenWorkspace,
  type WorkspaceRole,
} from './workspace.store';

/** Notes the organisation chosen. Whoever calls this then loads its address afresh, so no page keeps another organisation's data. */
export function chooseWorkspace({ id, name, role, slug }: ChosenWorkspace): void {
  tabStorage().setItem(WORKSPACE_KEY, JSON.stringify({ id, name, role, slug }));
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
