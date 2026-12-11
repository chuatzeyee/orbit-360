import type { PublicConfiguration, SignedInPerson } from '@orbit360/contract';
import { Refusal, unauthenticated } from '../../answers';
import type { Built } from '../context';

/** What a page shown before sign-in needs. Nothing is asked of the database for it. */
export const publicConfig: Built = () =>
  Promise.resolve({
    signInProvider: 'GOOGLE',
    environment: 'platform',
    supportContact: null,
  } satisfies PublicConfiguration);

/**
 * The caller as a person of the chosen organisation. A tab can hold a choice
 * the organisation does not honour: the person was removed from it, it was
 * deleted or suspended, or the choice was never theirs to make. The database
 * then knows of no such organisation for this account, and the caller is
 * nobody here, which is what the sign-in page's guard goes on to say. It is
 * not a service that could not be reached.
 */
export const me: Built = async (asked) => {
  try {
    return await asked.call<SignedInPerson>('me');
  } catch (thrown) {
    if (
      thrown instanceof Refusal &&
      (thrown.code === 'NOT_FOUND' || thrown.code === 'FORBIDDEN')
    ) {
      throw unauthenticated();
    }
    throw thrown;
  }
};

/** Ends the session on the Auth server and here; the page then loads the sign-in page afresh. */
export const signOut: Built = async (asked) => {
  await asked.auth.signOut();
  return null;
};
