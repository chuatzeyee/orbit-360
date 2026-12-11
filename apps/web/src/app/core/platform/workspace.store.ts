import { isSlug } from '@orbit360/contract';
import { here } from '../tenant/here';

export type WorkspaceRole = 'SUPER_ADMIN' | 'HR_ADMIN' | 'MANAGER' | 'STAFF';

/** The organisation this tab is in. Two tabs may be in two organisations. */
export interface ChosenWorkspace {
  readonly id: string;
  readonly name: string;
  readonly role: WorkspaceRole;
  /** The word of its address. */
  readonly slug: string;
}

/** Where the choice is kept: an identifier, a name, a role and the slug, for this tab only. */
export const WORKSPACE_KEY = 'orbit.ws';

/**
 * The organisation last chosen in this tab, or null where none is chosen or
 * what is kept is not one. It is only a note of where the tab was: which
 * organisation a page belongs to is decided by its address
 * (`workspaceHere`). This file is in the first download, so it holds the
 * reads alone: choosing and forgetting are in `workspace.choose.ts`.
 */
export function chosenWorkspace(): ChosenWorkspace | null {
  try {
    const { id, name, role, slug } = JSON.parse(
      globalThis.sessionStorage.getItem(WORKSPACE_KEY) ?? 'null',
    ) as Record<string, unknown>;
    return typeof id === 'string' &&
      typeof name === 'string' &&
      typeof role === 'string' &&
      isSlug(slug)
      ? { id, name, role: role as WorkspaceRole, slug }
      : null;
  } catch {
    return null;
  }
}

/**
 * The organisation this page is in: the one chosen, where its slug is the
 * slug of the page's address. In the root place, and at the address of any
 * other organisation, there is none, whatever the tab was in before.
 */
export function workspaceHere(): ChosenWorkspace | null {
  const chosen = chosenWorkspace();
  return chosen && chosen.slug === here().place.slug ? chosen : null;
}
