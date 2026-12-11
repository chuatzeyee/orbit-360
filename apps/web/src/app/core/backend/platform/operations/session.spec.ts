import { Refusal, forbidden, notFound } from '../../answers';
import type { Asked } from '../context';
import { me } from './session';

/** An organisation is chosen in the tab, and the database answers the call as given. */
const asked = (answer: () => Promise<unknown>): Asked =>
  ({ call: answer }) as unknown as Asked;

const refusalOf = async (thrown: Refusal): Promise<Refusal> => {
  try {
    await me(asked(() => Promise.reject(thrown)));
  } catch (caught) {
    return caught as Refusal;
  }
  throw new Error('It was answered.');
};

describe('who the caller is in the chosen organisation', () => {
  it('is the person the database answers with', async () => {
    const person = { id: 'p', role: 'STAFF' };
    expect(await me(asked(() => Promise.resolve(person)))).toBe(person);
  });

  // A tab can hold a choice the organisation no longer honours: the person
  // was removed, the organisation was deleted or suspended, or the choice was
  // never theirs. That is nobody here, and the sign-in page's guard then says
  // so; it is not a service that could not be reached.
  it('is nobody where the organisation does not know the account', async () => {
    expect((await refusalOf(notFound())).code).toBe('UNAUTHENTICATED');
  });

  it('is nobody where the organisation will not have the account', async () => {
    expect((await refusalOf(forbidden())).code).toBe('UNAUTHENTICATED');
  });

  it('leaves every other refusal as it is', async () => {
    const busy = new Refusal('SERVICE_UNAVAILABLE', 'Busy.');
    expect(await refusalOf(busy)).toBe(busy);
  });
});
