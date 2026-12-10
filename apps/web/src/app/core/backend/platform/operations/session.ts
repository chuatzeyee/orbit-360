import type { PublicConfiguration, SignedInPerson } from '@orbit360/contract';
import type { Built } from '../context';

/** What a page shown before sign-in needs. Nothing is asked of the database for it. */
export const publicConfig: Built = () =>
  Promise.resolve({
    signInProvider: 'GOOGLE',
    environment: 'platform',
    supportContact: null,
  } satisfies PublicConfiguration);

/** The caller as a person of the chosen workspace. */
export const me: Built = (asked) => asked.call<SignedInPerson>('me');

/** Ends the session on the Auth server and here; the page then loads the sign-in page afresh. */
export const signOut: Built = async (asked) => {
  await asked.auth.signOut();
  return null;
};
