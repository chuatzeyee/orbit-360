import type { SitePolicy } from '@orbit360/contract';
import { h, list, orbitDocument, p } from './document';

/**
 * The data processing agreement, version sg-2, between each organisation
 * and the operator. Accepted with the terms at registration and recorded
 * with the account, the time and the version. The text is held to a hash by
 * a test: a change of words needs a new version.
 */
export const ORBIT_DPA: SitePolicy = orbitDocument(
  '2026-12-11T00:00:00.000Z',
  p(
    'This agreement is between the organisation that registers on Orbit (the organisation) and the person who operates Orbit (the operator). It is part of the Orbit terms. It records, in writing, that the operator processes personal data on behalf of the organisation and for the organisation’s purposes, in accordance with the Personal Data Protection Act 2012 (PDPA). The operator and its Data Protection Officer are named on the Orbit privacy page.',
  ),
  h('Roles'),
  list(
    'The organisation decides what personal data is entered into its part of Orbit and what it is used for. It is the organisation under the PDPA for that data.',
    'The operator is the organisation’s data intermediary for that data.',
    'For sign-in accounts, the records that keep the service within its limits and the record of registration, the operator acts for itself and not under this agreement.',
  ),
  h('What is processed'),
  list(
    'About the people the organisation adds: name, work e-mail address, job title, role, manager and place in the organisation.',
    'About reviews: who reviews whom, answers and comments, when they were saved and submitted, the results computed from them, and who read a report.',
    'About requests: what a person asked for and how it was answered.',
  ),
  h('Consent'),
  list(
    'The operator: adds nobody. A person the organisation invites joins only by signing in and accepting the invitation.',
    'The organisation: decides the basis on which it collects feedback, obtains consent where the PDPA requires it, and acts on a withdrawal.',
  ),
  h('Purpose and notification'),
  list(
    'The operator: processes the data only to provide Orbit to the organisation, as the product’s own functions do, and on the organisation’s documented instructions given through the product. Uses no personal data of the organisation for any purpose of the operator’s own, and sends none of it to any AI model.',
    'The operator: shows each reviewer the cycle’s notice before the first answer is kept, and each reviewee when they next open Orbit after the cycle starts, and records when each person saw it.',
    'The organisation: states each cycle’s purpose, uses the results for nothing else, and tells its people before the cycle starts. Orbit sends no e-mail.',
  ),
  h('Access and correction'),
  list(
    'The operator: gives each member a download of their own data, records each request for access or correction, and shows it to the organisation’s administrators with a date 30 days on.',
    'The operator: while a person has a request open, and for 30 days after the organisation refuses one in whole or in part, deletes nothing of the cycles that person is in, neither automatically nor at an administrator’s instruction, and does not let the organisation itself be deleted.',
    'The organisation: answers each request as soon as reasonably possible, and never reveals who gave an anonymous answer. Where a refusal is under review by the Commission the organisation tells the operator, so that the data is kept until the review ends.',
  ),
  h('Accuracy'),
  list(
    'The operator: lets administrators correct a person’s entry at any time, and computes results from the submitted answers when a cycle closes.',
    'The organisation: keeps the entries about its people correct.',
  ),
  h('Protection'),
  list(
    'The operator: keeps the access rules of the product in force. No table can be read from a browser, every call is checked against the caller’s account, and results are stored already withheld where a group is under its minimum.',
    'The operator: reads stored answers only where that is needed to keep the service running or to investigate a fault or a breach, and says so to the organisation where it has done so.',
    'The operator, and Supabase as host, can read stored answers. Nothing is encrypted against them.',
    'The organisation: gives the administrator role to few people, and they keep their Google accounts safe.',
  ),
  h('Retention'),
  list(
    'The organisation: chooses the period for which a closed cycle is kept (6, 12, 24 or 36 months), closes its cycles, and exports what it must keep.',
    'The operator: deletes a closed cycle, with its answers and results, once the period it started with has passed, or a shorter period the organisation chose later. Deletion runs when the service is used and may fall some days after the date shown. A cycle the organisation never closes is not deleted.',
    'The operator: makes no backups of its own and cannot restore lost data. Supabase keeps automated backups of the database for its own recovery purposes, for a time it sets. The operator cannot delete from them.',
    'The operator: on the organisation’s deletion of its part of Orbit, deletes everything in it from the database.',
  ),
  h('Transfer'),
  list(
    'Supabase Pte. Ltd., Singapore: the database and the sign-in records, in its Singapore region. Supabase, Inc., United States, and its support staff elsewhere may reach the project when the operator asks for help or when Supabase responds to a security incident.',
    'Outside Singapore: Supabase keeps technical logs of each request (network address, path, browser) in data centres in the European Union.',
    'Cloudflare, Inc., United States: the network that requests pass through on their way to Supabase.',
    'GitHub, Inc., United States: serves the static pages. It receives no data of a review.',
    'Google: a person signs in with their own Google account, under Google’s terms with that person.',
    'The operator: relies on Supabase’s Data Processing Addendum for the handling above, and tells the organisation, by a notice in the product, before adding another party that handles the organisation’s data.',
    'The organisation: accepts these locations for its data by accepting this agreement.',
  ),
  h('Data breach notification'),
  list(
    'The operator: tells the organisation’s data protection officer, at the contact the organisation gave, without undue delay after learning of unauthorised access to, or loss of, the organisation’s data, and aims to do so within 24 hours, with what is known then and more as it is learnt. The notice comes from the operator’s own e-mail: Orbit itself sends none.',
    'The organisation: assesses the breach, normally within 30 days, and where it is notifiable tells the Commission within 3 calendar days of that assessment, and the people affected where the PDPA requires.',
  ),
  h('Accountability'),
  list(
    'The operator: publishes its Data Protection Officer’s contact, its privacy policy, its terms, this agreement and the source code.',
    'The organisation: names a data protection officer at registration and keeps the contact current. Orbit shows it to the organisation’s members.',
  ),
  h('Service'),
  list(
    'The service is run by one person, free of charge, with no promise of availability.',
    'Where the pages are served from an address shared with other sites of the same host, the browser does not separate them from those sites.',
  ),
  h('End'),
  p(
    'This agreement lasts for as long as the organisation exists on Orbit. Either side may end it by deleting the organisation. After that the database holds none of its data. The operator keeps a record that the organisation was registered and deleted (a one-way digest of the account that registered it, the times, the versions accepted, the country code and counts, with no name), and Supabase’s backups hold the data until they expire.',
  ),
);
