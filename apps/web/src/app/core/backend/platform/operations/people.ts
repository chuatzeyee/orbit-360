import { PEOPLE_BULK_MAX } from '@orbit360/contract';
import { invalid } from '../../answers';
import { fieldsOf, filterOf, type Built } from '../context';

export const people: Built = (asked) =>
  asked.call('people', { filter: filterOf(asked.query) });

export const peopleOverview: Built = (asked) => asked.call('people_overview');

export const person: Built = (asked) =>
  asked.call('person', { person_id: asked.params['userId'] });

/**
 * A username made from an address, as the database makes one for a pasted
 * list (`app.username_from`): the part before the at sign, with what a
 * username cannot hold replaced, at least three characters.
 */
export function usernameFrom(email: string, attempt = 0): string {
  const tail = attempt === 0 ? '' : `-${attempt + 1}`;
  const base = email
    .trim()
    .split('@')[0]
    .replace(/[^A-Za-z0-9._-]/g, '-')
    .slice(0, 64 - tail.length)
    .padEnd(3, '-');
  return `${base}${tail}`;
}

/** The most usernames tried for one person before the refusal is passed on. */
const USERNAME_TRIES = 6;

/**
 * Adds a person. On the platform the address is how the person is invited,
 * so a blank one is refused here, before any call. People sign in with
 * Google, so nobody is asked for a username: where none is given one is
 * made from the address, with a number after it where somebody in the
 * organisation already has that one.
 */
export const createPerson: Built = async (asked) => {
  const fields = fieldsOf(asked.body);
  const email = fields['email'];
  if (typeof email !== 'string' || email.trim() === '') {
    throw invalid('email', 'Enter the Google address this person signs in with.');
  }
  const given = fields['username'];
  if (typeof given === 'string' && given.trim() !== '') {
    return asked.call('create_person', { body: JSON.stringify(asked.body) });
  }
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await asked.call('create_person', {
        body: JSON.stringify({ ...fields, username: usernameFrom(email, attempt) }),
      });
    } catch (refusal) {
      const taken =
        (refusal as { code?: unknown } | null)?.code === 'USERNAME_TAKEN' ||
        (refusal as { platformCode?: unknown } | null)?.platformCode ===
          'USERNAME_TAKEN';
      if (!taken || attempt + 1 >= USERNAME_TRIES) {
        throw refusal;
      }
    }
  }
};

export const updatePerson: Built = (asked) =>
  asked.call('update_person', {
    person_id: asked.params['userId'],
    body: JSON.stringify(asked.body),
  });

export const setRole: Built = (asked) =>
  asked.call('set_role', {
    person_id: asked.params['userId'],
    role: fieldsOf(asked.body)['role'],
  });

export const deactivatePerson: Built = (asked) =>
  asked.call('deactivate_person', { person_id: asked.params['userId'] });

export const reactivatePerson: Built = (asked) =>
  asked.call('reactivate_person', { person_id: asked.params['userId'] });

/**
 * Adds several people in one call: all of them, or none. The database checks
 * every row as it checks one person and answers with each row at fault; only
 * what cannot be a list at all is refused here, before any call.
 */
export const addPeople: Built = (asked) => {
  const listed = fieldsOf(asked.body)['people'];
  if (!Array.isArray(listed) || listed.length === 0) {
    throw invalid('people', 'Add at least one person.');
  }
  if (listed.length > PEOPLE_BULK_MAX) {
    throw invalid('people', `One list adds at most ${PEOPLE_BULK_MAX} people.`);
  }
  return asked.call('add_people', { body: JSON.stringify(asked.body) });
};
