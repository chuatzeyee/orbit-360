import {
  USER_ROLES,
  isId,
  orgUnitShort,
  type DemoPeople,
  type DemoPerson,
  type DemoSignInRequest,
  type IsoDateTime,
  type NoContent,
  type PublicConfiguration,
  type SignedInPerson,
  type UserId,
} from '@orbit360/contract';
import { invalid, refuse } from '../../answers';
import { read, write } from '../context';
import { orgUnitOf, signedInOf } from '../logic/people';
import { byName, byText } from '../../query';
import type { ModuleRoutes } from '../registry';
import type { ReadState, UserRow } from '../state';

/**
 * The session of the demonstration. There is no credential: a visitor chooses
 * one of the invented people, and the record of that choice is the session.
 */

/** A person as the list to choose from shows them. No address: nobody is signed in when it is read. */
function choiceOf(state: ReadState, user: UserRow): DemoPerson {
  const division = orgUnitOf(state, user.divisionId);
  return {
    id: user.id,
    displayName: user.displayName,
    role: user.role,
    jobTitle: user.jobTitle,
    division: division && orgUnitShort(division),
  };
}

/** The person a sign-in names, from a body that may be anything. */
function chosenIn(body: unknown): UserId {
  const userId = (body as Partial<DemoSignInRequest> | null)?.userId;
  if (!isId<UserId>(userId)) {
    throw invalid('userId', 'Choose a person to sign in as.');
  }
  return userId;
}

export const sessionRoutes: ModuleRoutes = {
  'GET /public-config': read(
    'PUBLIC',
    ({ state }): PublicConfiguration => ({
      signInProvider: 'DEMO',
      environment: 'demonstration',
      supportContact: state.settings.supportContact,
    }),
  ),

  'GET /users/me': read(
    'SIGNED_IN',
    ({ me }): SignedInPerson => signedInOf(me),
  ),

  'GET /demo/people': read(
    'PUBLIC',
    ({ state }): DemoPeople => ({
      items: state.users
        .filter((user) => user.isActive)
        .sort(
          (a, b) =>
            USER_ROLES.indexOf(a.role) - USER_ROLES.indexOf(b.role) ||
            byName(a.displayName, b.displayName) ||
            byText(a.id, b.id),
        )
        .map((user) => choiceOf(state, user)),
    }),
  ),

  'POST /auth/sign-in': write('PUBLIC', (context): SignedInPerson => {
    const userId = chosenIn(context.body);
    const person = context.state.users.find((user) => user.id === userId);
    // Nobody of that identifier, or an account that is deactivated: refused alike.
    if (!person?.isActive) {
      throw refuse('SIGN_IN_FAILED', 'That person cannot be signed in.');
    }
    context.state.session = {
      userId: person.id,
      signedInAt: context.now.toISOString() as IsoDateTime,
    };
    context.audit({
      action: 'SIGN_IN_SUCCEEDED',
      actorId: person.id,
      entityType: 'USER',
      entityId: person.id,
      entityLabel: person.displayName,
    });
    return signedInOf(person);
  }),

  'POST /auth/sign-out': write('SIGNED_IN', ({ state }): NoContent => {
    state.session = null;
    return null;
  }),

  'POST /demo/reset': write('PUBLIC', (context): NoContent => {
    Object.assign(context.state, context.freshSeed());
    context.memory.clear();
    return null;
  }),
};
