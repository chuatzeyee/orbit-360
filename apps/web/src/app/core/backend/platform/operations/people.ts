import { invalid } from '../../demo/answers';
import { fieldsOf, filterOf, type Built } from '../context';

export const people: Built = (asked) =>
  asked.call('people', { filter: filterOf(asked.query) });

export const peopleOverview: Built = (asked) => asked.call('people_overview');

export const person: Built = (asked) =>
  asked.call('person', { person_id: asked.params['userId'] });

/**
 * Adds a person. On the platform the address is how the person is invited,
 * so a blank one is refused here, before any call.
 */
export const createPerson: Built = (asked) => {
  const email = fieldsOf(asked.body)['email'];
  if (typeof email !== 'string' || email.trim() === '') {
    throw invalid('email', 'Enter the Google address this person signs in with.');
  }
  return asked.call('create_person', { body: JSON.stringify(asked.body) });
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
