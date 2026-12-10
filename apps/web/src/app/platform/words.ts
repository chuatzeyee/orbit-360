// The fixed words of the platform's own pages, written once.

/** Why an account cannot create a workspace, by the reason the platform gives. */
export const CANNOT_CREATE: Readonly<Record<string, string>> = {
  PREVIEW_ONLY: 'New workspaces are by arrangement while Orbit is in preview',
  PLATFORM_FULL: 'Orbit has no room for another workspace just now',
  QUOTA_EXCEEDED: 'You already have two workspaces',
  EMAIL_NOT_VERIFIED:
    'Google has not verified your address, so a workspace cannot be created with it',
  ACCOUNT_BLOCKED: 'This account cannot create a workspace',
};

/** The sentence for a reason, or a plain one for a reason nobody foresaw. */
export function cannotCreate(reason: string | null): string {
  return (
    (reason && CANNOT_CREATE[reason]) ||
    'A workspace cannot be created with this account just now'
  );
}

/** What a free workspace holds, said before one is made. */
export const WORKSPACE_HOLDS =
  'A workspace holds up to 50 people and 8 cycles, free of charge.';

export const PREVIEW_LINE =
  'Preview instance. It shares its web address with other sites and has no backups. Do not enter real appraisals.';

export const COULD_NOT_REACH = {
  title: 'Orbit could not be reached',
  next: 'Try again in a moment.',
} as const;

/** What deleting an account does, said before it is done. */
export function accountDeletionWords(
  memberships: readonly { readonly name: string; readonly role: string }[],
): { readonly what: string; readonly alsoDeleted: string | null } {
  const run = memberships
    .filter(({ role }) => role === 'SUPER_ADMIN')
    .map(({ name }) => name);
  const named =
    run.length > 1
      ? `${run.slice(0, -1).join(', ')} and ${run[run.length - 1]}`
      : run[0];
  return {
    what: 'Your sign-in is removed and you leave every workspace. Answers you have submitted stay in their results.',
    // Only somebody who runs a workspace can be alone in one.
    alsoDeleted:
      run.length > 0
        ? `A workspace with nobody else in it is deleted with everything it holds. You are a super administrator of ${named}: download a copy first if you want to keep anything.`
        : null,
  };
}

/** What a person was doing when the platform refused. */
export type AccountAct = 'copy' | 'delete' | 'leave' | 'deleteAccount';

const ONLY_SUPER_ADMIN: Readonly<Partial<Record<AccountAct, string>>> = {
  leave:
    'You are the only super administrator here. Make someone else one first, or delete the workspace',
  deleteAccount:
    'You are the only super administrator of a workspace that has other people. Make someone else one first, or delete that workspace',
};

/** A refusal in the page's words where it has some, else the sentence given. */
export function refusalWords(
  act: AccountAct,
  refusal: { readonly code: string; readonly message: string },
): string {
  const own =
    refusal.code === 'LAST_SUPER_ADMIN'
      ? ONLY_SUPER_ADMIN[act]
      : undefined;
  return own ?? (refusal.message || 'That could not be done. Try again in a moment');
}
