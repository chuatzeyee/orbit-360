import type { SitePolicy } from '@orbit360/contract';
import { h, list, orbitDocument, p } from './document';
import { PREVIEW_WORDS, type Hosting } from './hosting';

/**
 * Orbit's own privacy policy, for a service offered to organisations in
 * Singapore under the Personal Data Protection Act 2012. It goes through the
 * Act's obligations one by one and says, for each, what Orbit does and what
 * the reader's organisation does. Every sentence is held to what the product
 * does: a change of behaviour is a change here. The Data Protection Officer's
 * contact is not in this text: the page shows it under its title, from the
 * build's own configuration or the platform's setting.
 */
export const orbitPrivacy = (hosting: Hosting): SitePolicy => orbitDocument(
  '2026-12-11T00:00:00.000Z',
  p(
    'Orbit is a service for 360 peer reviews, offered to organisations in Singapore. Orbit handles personal data in accordance with the Personal Data Protection Act 2012 (PDPA). This policy sets out what Orbit holds, why, where and for how long, and how each obligation of the PDPA is met by Orbit and by your organisation.',
  ),
  h('Data Protection Officer'),
  p(
    'Orbit is operated by one person, the operator, who is also its Data Protection Officer. The name and e-mail address are under the title of this page. Write there with any question, request or complaint about how Orbit handles personal data.',
  ),
  h('Preview'),
  p(PREVIEW_WORDS(hosting)),
  h('Who is responsible'),
  list(
    'Your organisation decides to run a review, who is reviewed, by whom, and what the results are used for. It is the organisation under the PDPA for that data, and its own data protection officer is your first contact. Their name and address are on the Data protection page inside your organisation.',
    'Orbit processes that data on your organisation’s behalf, as its data intermediary, under the data processing agreement your organisation accepted when it registered.',
    'For your sign-in account, the records that keep the service within its limits and the record of registration, Orbit is the organisation responsible.',
  ),
  h('What Orbit holds'),
  list(
    'From Google when you sign in: your name, your e-mail address, whether Google has verified that address, and the identifier Google gives your account. Orbit asks Google for nothing else and never sees your password.',
    'What an administrator of your organisation enters about you: your name, work e-mail address, job title, role, manager and place in the organisation.',
    'What you write: your answers and comments in a review, when you saved and submitted them, and when you read a cycle’s notice.',
    'What an organisation holds: its questionnaires, cycles, report designs, settings, a small logo, its officer’s contact and the agreement it accepted.',
    'Requests you make for access or a correction, and how they were answered.',
    'When an organisation is registered: the account that registered it, the time, what was declared and accepted, and the country code of that request.',
    'A record of administrative actions in an organisation, counts of calls used to keep the service within its limits, and counts of the country codes of requests, with no account and no network address.',
  ),
  h('Consent'),
  list(
    'Orbit: collects your sign-in details from Google only when you choose to sign in. An administrator adds you by your e-mail address, and nothing happens with your account until you sign in with that Google address and accept the invitation yourself. If you decline, the organisation is not told.',
    'Your organisation: decides the basis on which it collects feedback, and obtains your consent where the PDPA requires it.',
    'Withdrawing: to withdraw consent for your account, leave the organisation or delete your account from Your organisations. To withdraw consent for a review, tell your organisation’s officer, who tells you what follows. Orbit has no button for that.',
  ),
  h('Purpose and notification'),
  list(
    'Orbit: uses personal data to run the reviews your organisation sets up and to show their results, and for nothing else. It sets no advertising or tracking cookies, sends no e-mail, and sends no personal data to an AI model.',
    'Orbit: each cycle states its purpose, fixed once the cycle starts. As a reviewer you are shown it, with who will read what, how long it is kept and whom to ask, before your first answer is kept. If a cycle is about you, you are shown it when you next open Orbit after the cycle starts.',
    'Your organisation: tells you about a review before the cycle starts. Orbit sends no e-mail, so it cannot reach you before you open it.',
  ),
  h('Access and correction'),
  list(
    'Orbit: Download my data, on the Data protection page, gives you what your organisation’s part of Orbit holds about you: your entry, your own submitted answers, the released report about you, your requests and what each cycle you are in is for.',
    'Orbit: you can ask your organisation for access or for a correction from the same page. Orbit records the request, shows it to the administrators with a date 30 days on, and keeps the data of the cycles you are in from deletion while the request is open and for 30 days after it is refused in whole or in part.',
    'Your organisation: answers as soon as reasonably possible. The date shown is the day by which it must at least tell you when it will. It also tells you, if you ask, who has read a report about you: the download does not list that. Orbit sends no e-mail, so write to the officer as well if it is urgent.',
    'An answer never names who gave an anonymous answer. An opinion somebody gave about you is not altered by a correction.',
    'For your sign-in account, write to Orbit’s Data Protection Officer.',
  ),
  h('Accuracy'),
  list(
    'Orbit: takes your name and verified e-mail address from Google when you sign in. Administrators can correct your entry in the organisation at any time. Results are computed from the submitted answers when a cycle closes.',
    'Your organisation: keeps the entries about its people correct.',
  ),
  h('Protection'),
  list(
    'Orbit: no table can be read from a browser. Every call is checked against the caller’s account and role. Sign-in is by Google, and your session is kept in this browser tab and ends when the tab is closed, or twelve hours after you signed in.',
    'Orbit: this browser also remembers, on this device only, the theme you chose and which first-time guides you have been shown, under the address of your organisation and your identifier in it. Nothing of it is sent anywhere, it stays after you sign out, and clearing the site’s data in the browser removes it.',
    'Orbit: answers given as a peer or a direct report are combined with the rest of that group and shown only when enough people respond: at least the minimum the cycle sets, never fewer than three. Results under that minimum are stored already withheld. A manager’s answers are shown with the manager’s name. Comments are shown word for word.',
    'Orbit: administrators see who has and has not submitted, never who gave which combined answer.',
    'The operator, and Supabase as the database host, can read the whole database, including answers before they are combined. Nothing is encrypted against them. The anonymity Orbit gives is towards the people of your organisation.',
    'Your organisation: gives the administrator role to few people and keeps their Google accounts safe.',
  ),
  h('Retention'),
  list(
    'Your organisation: chooses how long a closed cycle is kept: 6, 12, 24 or 36 months.',
    'Orbit: a cycle keeps the period it started with, which is the one its notice told you. If the organisation later chooses a shorter one, the shorter one applies. After that the cycle is due for deletion with its answers and results.',
    'Orbit: the deletion runs when the service is used, so it may happen some days after the date shown. It waits while anybody in the cycle has a request about their data open, and for 30 days after such a request was refused in whole or in part. A cycle nobody closes is not deleted.',
    'Orbit: answers you saved and did not submit are deleted when the cycle closes.',
    'Orbit: a person deactivated for longer than the organisation’s period, who is in no remaining cycle and has no request on record, has their name, addresses, title and place removed from their entry. The entries of the record of administrative actions that are about them, or that hold their name, username or address, are emptied of those details. That last part is a search over text and can miss an entry. An invitation not accepted in 180 days, and in no cycle, is treated the same way.',
    'Orbit: the record of administrative actions is otherwise kept for as long as the organisation exists.',
    'Orbit makes no backups of its own and cannot restore anything that is lost or deleted. Supabase keeps its own automated backups of the database for recovery, for a time it sets, so what is deleted in Orbit can remain in those until they expire. The operator cannot delete from them.',
    'Orbit: when an organisation is deleted, the operator keeps a record that it was registered and deleted: a one-way digest of the account that registered it, the times, the versions accepted, the country code of the request and counts. It holds no name and no address.',
    'Orbit: a sign-in account that joins no organisation is kept until its holder deletes it from Your organisations.',
  ),
  h('Transfer'),
  list(
    'The database and the sign-in records are held by Supabase in its Singapore region.',
    'Outside Singapore: technical logs of each request (network address, path, browser) are kept by Supabase in data centres in the European Union. Supabase’s support staff, who may be anywhere, can reach a project when the operator asks for help or when Supabase responds to a security incident.',
    'Requests pass through Cloudflare’s network on their way to Supabase.',
    'The pages themselves are static files served by GitHub. GitHub receives no review data. Like any web host it sees the network address of each visitor.',
    'Sign-in is by Google, under your own Google account and Google’s own terms.',
    'Orbit: relies on Supabase’s Data Processing Addendum for the handling above, and tells each organisation before another party is added.',
    'Your organisation: is told these locations in the data processing agreement and accepts them with that agreement.',
  ),
  h('Data breach notification'),
  list(
    'Orbit: if the operator learns of unauthorised access to data, or its loss, the operator tells the officer of each organisation affected without undue delay and aims to do so within 24 hours, with what is known.',
    'Your organisation: assesses the breach and, where it is notifiable, notifies the Personal Data Protection Commission within 3 calendar days of that assessment, and the people affected where the PDPA requires.',
    'Orbit: for sign-in accounts, the operator makes that assessment and those notifications itself.',
  ),
  h('Accountability'),
  list(
    'Orbit: names its Data Protection Officer on this page. This policy, the terms, the data processing agreement and the source code are public.',
    'Orbit: asks every organisation for a data protection officer when it registers, and shows that contact to every member.',
    'A complaint about how your organisation uses your data goes to its officer. A complaint about Orbit goes to Orbit’s Data Protection Officer. You may also complain to the Personal Data Protection Commission of Singapore.',
  ),
  h('Singapore only'),
  p(
    'Orbit is offered to organisations in Singapore. An organisation declares that it is in Singapore when it registers, and registration from elsewhere may be refused by the country of the request. That country is an estimate from the network address: a VPN or a proxy can defeat it in either direction. People who travel can normally still sign in from abroad.',
  ),
  h('Leaving and deleting'),
  list(
    'You can leave an organisation, or delete your account, from Your organisations. Download my data stays available to you until you do.',
    'A super administrator can export an organisation and delete it, with everything in it, from Your organisations.',
    'Answers you have already submitted stay in the results of that cycle after you leave or delete your account: they are feedback given to someone else. They go when the cycle is deleted.',
    'An organisation nobody but the person who registered it has entered, with no questionnaire and no cycle, may be removed after 30 days.',
  ),
  h('Changes'),
  p(
    'When this policy changes, the date at the top changes. The source code, and every earlier version of this text, is public.',
  ),
);
