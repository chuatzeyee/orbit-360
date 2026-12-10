import type { Built } from '../context';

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
