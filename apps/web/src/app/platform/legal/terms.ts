import type { SitePolicy } from '@orbit360/contract';
import { h, list, orbitDocument, p } from './document';

/**
 * Orbit's terms, version sg-3. Accepted by the first super administrator of
 * an organisation at registration, with the data processing agreement. The
 * text is held to a hash by a test: a change of words needs a new version.
 */
export const ORBIT_TERMS: SitePolicy = orbitDocument(
  '2026-12-12T00:00:00.000Z',
  p(
    'These terms cover the use of Orbit, a service for 360 peer reviews operated by one person, the operator, free of charge. By registering an organisation you accept them and the data processing agreement on behalf of that organisation, and you confirm that you may do so. By accepting an invitation you accept the parts that concern your account.',
  ),
  h('Personal data'),
  list(
    'Orbit handles personal data in accordance with the Personal Data Protection Act 2012 (PDPA). The Orbit privacy policy sets out how, obligation by obligation, and names Orbit’s Data Protection Officer.',
    'Your organisation is the organisation under the PDPA for the personal data it enters. The operator processes that data on your organisation’s behalf, as its data intermediary, under the data processing agreement.',
  ),
  h('Singapore only'),
  list(
    'Orbit is offered to organisations in Singapore. When you register one you declare that it is in Singapore.',
    'Registration from outside Singapore may be refused by the country of the request. That country is an estimate, and a VPN or a proxy can defeat it.',
    'An organisation that is not in Singapore may be removed.',
    'The source code is open under its licence, and anybody may run a copy of their own anywhere. This restriction is on this service.',
  ),
  h('Your account'),
  list(
    'You sign in with a Google account. Keep that account safe: whoever holds it holds your reviews.',
    'Use the address your organisation added. Orbit matches an invitation to the verified address of the Google account, and to nothing else.',
  ),
  h('If you register an organisation'),
  list(
    'Accountability. You name a data protection officer for your organisation and keep the contact current. Orbit shows it to the members of your organisation. Making it available to the public is for your organisation to do: Orbit shows nothing of an organisation to a visitor who is not signed in.',
    'Consent. You must be entitled to enter the names and addresses of the people you add, and where the PDPA requires their consent you obtain it. Where you rely on a person’s consent and the person withdraws it, you tell them what follows and stop within a reasonable time. Orbit has no function for this: you take the person out of a draft cycle or deactivate them, and deal with a running cycle yourself.',
    'Purpose and notification. You state each cycle’s purpose, and use the results for nothing else. You tell people what a review is for and who will read the results before the cycle starts. Orbit shows each reviewer a notice before their first answer is kept, and each reviewee one when they next open Orbit after the cycle starts. Orbit sends no e-mail, so its notice does not replace your own.',
    'Access and correction. You answer a request for access or for a correction as soon as reasonably possible. Where you cannot within 30 days, you tell the person within those 30 days when you will. You never reveal who gave an anonymous answer.',
    'While a person has a request open, and for 30 days after you refuse one in whole or in part, you cannot delete the cycles that person is in, or the organisation. If a refusal is under review by the Commission, you keep the data for longer and tell the operator.',
    'Accuracy. You keep the entries about your people correct.',
    'Protection. You give the administrator role to few people, and they keep their Google accounts safe.',
    'Retention. You choose how long closed cycles are kept. A cycle keeps the period it started with unless you shorten it, and is due for deletion after that. Orbit cannot restore anything. Export what you must keep.',
    'Transfer. The data processing agreement lists where the data is and who else handles it. By accepting it you accept those locations for your organisation’s data.',
    'Data breach notification. The operator tells your officer of a breach. You assess it, and notify the Commission and the people affected where the PDPA requires.',
    'A free organisation, an account and the service as a whole are each held to the ceilings in the table on the sign-in page. They may change.',
    'The name and the address you choose must be your organisation’s own. Do not take one that could be mistaken for another organisation or for Orbit itself.',
    'An organisation nobody but you has entered, with no questionnaire and no cycle, may be removed after 30 days.',
    'Do not use Orbit to collect anything unlawful, or to find out who wrote an anonymous answer.',
  ),
  h('The AI coach'),
  list(
    'The AI coach is an optional aid for a person reading their own report. It is off unless the operator, a super administrator of your organisation and the cycle’s own setting have each turned it on.',
    'By switching it on you instruct the operator to send a reader’s own released report, without the reader’s name and their manager’s, and that reader’s messages to the provider of the model, which is named in the data processing agreement and is outside Singapore. A name typed inside a comment is sent as typed. Switching it off withdraws the instruction at once.',
    'You switch it on for a cycle only while the cycle is a draft, so that Orbit tells its reviewers in the cycle’s notice before their first answer is kept. You name a support contact for a reader in distress.',
    'You require nobody to use the coach, and you ask nobody for what was said. Orbit stores no conversation and shows you none.',
    'What the coach says is generated by a machine. It can be wrong, and it is neither advice nor an assessment of anyone.',
    'The coach is offered without charge and with no promise of availability. It has a small daily limit shared by every organisation, and the operator may withdraw it at any time.',
  ),
  h('What the operator may do'),
  list(
    'Suspend or remove an organisation or an account that harms the service or other people, that invites people who do not know it, or that is not in Singapore.',
    'Pause or stop the service. Where that can be said in advance, it will be said on the sign-in page.',
    'Change these terms. A change of words is a new version, and a super administrator of each organisation is asked to accept it before the organisation adds people or starts another cycle.',
  ),
  h('No warranty'),
  p(
    'Orbit is provided as it is, with no warranty of any kind and no promise that it will be available or that data will be kept. Orbit cannot restore lost data. As far as the law allows, the operator is not liable for loss that comes from using it. If you need more than that, host Orbit yourself: the source code is open under its licence.',
  ),
  h('Law'),
  p('These terms are governed by the law of Singapore.'),
);
