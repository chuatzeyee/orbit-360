import { fieldsOf, type Built } from '../context';

export const orgUnits: Built = (asked) => asked.call('org_units');

export const addOrgUnit: Built = (asked) =>
  asked.call('save_org_unit', { body: JSON.stringify(asked.body) });

export const changeOrgUnit: Built = (asked) =>
  asked.call('update_org_unit', {
    unit_id: asked.params['id'],
    body: JSON.stringify(asked.body),
  });

export const removeOrgUnit: Built = (asked) =>
  asked.call('delete_org_unit', { unit_id: asked.params['id'] });

export const orgStructure: Built = (asked) => asked.call('org_structure');

/** Saves the whole ordered list of levels. The counter travels beside the body, as the function takes it. */
export const saveOrgLevels: Built = (asked) => {
  const { editCounter, ...body } = fieldsOf(asked.body);
  return asked.call('save_org_levels', {
    body: JSON.stringify(body),
    edit_counter: editCounter,
  });
};

export const removeOrgLevel: Built = (asked) =>
  asked.call('remove_org_level', {
    level_id: asked.params['id'],
    edit_counter: fieldsOf(asked.body)['editCounter'],
  });
