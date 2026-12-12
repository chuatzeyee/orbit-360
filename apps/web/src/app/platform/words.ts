// The fixed words of the account's own pages, written once.

/** Why an account cannot register an organisation, by the reason the platform gives. */
export const CANNOT_CREATE: Readonly<Record<string, string>> = {
  LISTED_ONLY: 'Registration is by arrangement just now',
  PREVIEW_ONLY: 'Registration is by arrangement just now',
  PLATFORM_FULL: 'Orbit has no room for another organisation just now',
  QUOTA_EXCEEDED: 'You have already registered as many organisations as one account may',
  EMAIL_NOT_VERIFIED:
    'Google has not verified your address, so an organisation cannot be registered with it',
  ACCOUNT_BLOCKED: 'This account cannot register an organisation',
  OUTSIDE_SINGAPORE: 'Orbit is offered in Singapore only',
  COUNTRY_UNKNOWN:
    'Orbit is offered in Singapore only, and the country of this connection could not be told',
  NO_OPERATOR_CONTACT:
    'Registration is closed until the operator of Orbit publishes a contact',
};

/** The sentence for a reason, or a plain one for a reason nobody foresaw. */
export function cannotCreate(reason: string | null): string {
  return (
    (reason && CANNOT_CREATE[reason]) ||
    'An organisation cannot be registered with this account just now'
  );
}

/** What is said of an address, by why it cannot be had. */
export const SLUG_WORDS = {
  SHAPE:
    'Use 3 to 32 lower-case letters, digits and single hyphens, beginning and ending with a letter or a digit',
  RESERVED: 'This address is kept for Orbit itself, or reads too much like one that is. Choose another',
  TAKEN: 'Another organisation has this address, or one that reads the same. Choose another',
  free: 'This address is free',
  checking: 'Checking the address',
  unchecked: 'The address could not be checked just now. You can still try it',
} as const;

/** What is said of a picture chosen as a logo, and of a logo that was not kept. */
export const LOGO_WORDS = {
  KIND: 'Choose a PNG, JPEG, WebP or SVG picture',
  TOO_LARGE: 'The picture is larger than 10 MB. Choose a smaller one',
  UNREADABLE: 'The picture could not be read. Choose another file',
  NOT_MADE: 'The picture could not be made into a logo. Choose another',
  UNSAVED: 'The logo was not saved. Choose it again',
} as const;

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
    what: 'Your sign-in is removed and you leave every organisation. Answers you have submitted stay in their results.',
    // Only somebody who runs an organisation can be alone in one.
    alsoDeleted:
      run.length > 0
        ? `An organisation with nobody else in it is deleted with everything it holds. You are a super administrator of ${named}: download a copy first if you want to keep anything.`
        : null,
  };
}

/** What a person was doing when the platform refused. */
export type AccountAct = 'copy' | 'delete' | 'leave' | 'deleteAccount';

const ONLY_SUPER_ADMIN: Readonly<Partial<Record<AccountAct, string>>> = {
  leave:
    'You are the only super administrator here. Make someone else one first, or delete the organisation',
  deleteAccount:
    'You are the only super administrator of an organisation that has other people. Make someone else one first, or delete that organisation',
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
