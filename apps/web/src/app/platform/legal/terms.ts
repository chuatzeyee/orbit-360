import type { SitePolicy } from '@orbit360/contract';
import { h, list, orbitDocument, p } from './document';
import { PREVIEW_WORDS, type Hosting } from './hosting';

/**
 * Orbit's own terms for this instance. Written for whoever runs the instance
 * to read and edit before real use.
 */
export const orbitTerms = (hosting: Hosting): SitePolicy => orbitDocument(
  '2026-12-11T00:00:00.000Z',
  p(
    'These terms cover the use of this instance of Orbit. It is run by one person, the operator of this instance, free of charge and in their own time. By registering an organisation or accepting an invitation you agree to them.',
  ),
  h('Preview'),
  p(PREVIEW_WORDS(hosting)),
  h('Your account'),
  list(
    'You sign in with a Google account. Keep that account safe: whoever holds it holds your reviews.',
    'Use the address your organisation added. Orbit matches an invitation to the verified address of the Google account, and to nothing else.',
  ),
  h('If you register an organisation'),
  list(
    'You answer for the people you add: you must be entitled to enter their names and addresses, and you must tell them what the review is for and who will read the results.',
    'A free organisation, an account and the service as a whole are each held to the ceilings in the table on the sign-in page. They may change.',
    'The name and the address you choose must be your organisation’s own. Do not take one that could be mistaken for another organisation or for Orbit itself.',
    'An organisation nobody but you has entered, with no survey and no cycle, may be removed after 30 days.',
    'Do not use Orbit to collect anything unlawful, or to find out who wrote an anonymous answer.',
  ),
  h('What the operator may do'),
  list(
    'Suspend an organisation or an account that harms the service or other people, or that invites people who do not know it.',
    'Pause or stop the instance. Where that can be said in advance, it will be said on the sign-in page.',
    'Change these terms. The date at the top of this page then changes.',
  ),
  h('No warranty'),
  p(
    'Orbit is provided as it is, with no warranty of any kind and no promise that it will be available or that data will be kept. There are no backups. As far as the law allows, the operator is not liable for loss that comes from using it. If you need more than that, host Orbit yourself: the source code is open under its licence.',
  ),
);
