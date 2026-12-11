import type { DataProtection } from '@orbit360/contract';
import { fieldsOf, filterOf, type Built } from '../context';

/**
 * Personal data on the platform: the organisation's officer and retention
 * period, the agreement, a person's own data and the requests people make.
 * Each is one function of the database, which checks and refuses.
 */

export const dataProtection: Built = (asked) =>
  asked.call<DataProtection>('data_protection');

export const saveDataProtection: Built = (asked) => {
  const { editCounter, ...body } = fieldsOf(asked.body);
  return asked.call<DataProtection>('save_data_protection', {
    body: JSON.stringify(body),
    edit_counter: editCounter,
  });
};

export const acceptAgreement: Built = (asked) =>
  asked.call<DataProtection>('accept_agreement', {
    body: JSON.stringify(asked.body),
  });

/** Everything Orbit holds about the caller here, as one document to save as a file. */
export const myData: Built = (asked) => asked.call('my_data');

export const myDataRequests: Built = (asked) => asked.call('my_data_requests');

/** The started runs whose notice the caller has yet to see. */
export const myNotices: Built = (asked) => asked.call('my_notices');

export const requestData: Built = (asked) =>
  asked.call('request_data', { body: JSON.stringify(asked.body) });

export const dataRequests: Built = (asked) =>
  asked.call('data_requests', { filter: filterOf(asked.query) });

export const closeDataRequest: Built = (asked) =>
  asked.call('close_data_request', {
    id: asked.params['requestId'],
    body: JSON.stringify(asked.body),
  });
