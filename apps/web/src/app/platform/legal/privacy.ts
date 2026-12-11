import type { SitePolicy } from '@orbit360/contract';
import { h, list, orbitDocument, p } from './document';
import { PREVIEW_WORDS, type Hosting } from './hosting';

/**
 * Orbit's own privacy text: what this instance keeps about the people who
 * sign in to it, apart from anything an organisation says of itself. Written for
 * whoever runs the instance to read and edit before real use: it names
 * nobody, and says "the operator of this instance" throughout.
 */
export const orbitPrivacy = (hosting: Hosting): SitePolicy => orbitDocument(
  '2026-12-11T00:00:00.000Z',
  p(
    'Orbit is open source software for 360 peer reviews. This instance of it is run by one person, the operator of this instance, and not by a company. This page says what the instance keeps, where, and what you can do about it. Each organisation may have a privacy policy of its own for the reviews it runs.',
  ),
  h('Preview'),
  p(PREVIEW_WORDS(hosting)),
  h('What is stored'),
  list(
    'From Google when you sign in: your name, your e-mail address, whether Google has verified that address, and the identifier Google gives your account. Orbit asks Google for nothing else and never sees your password.',
    'What an administrator of your organisation enters about you: your name, e-mail address, job title, role, manager and place in it.',
    'What you write: your answers and comments in a review, and when you saved and submitted them.',
    'What an organisation holds: its questionnaires, runs, report designs, settings and a small logo.',
    'A record of administrative actions in an organisation, and counts of calls used to keep the service within its limits.',
  ),
  p(
    'Orbit sets no advertising or tracking cookies and sends no e-mail. Your session is kept in this browser tab and ends when the tab is closed, or twelve hours after you signed in.',
  ),
  h('Where it is stored'),
  p(
    'In a database hosted by Supabase in South-East Asia, on its free plan. The pages themselves are static files, served from a separate host. Both hosts keep their own technical logs.',
  ),
  h('Who can read it'),
  list(
    'People in your organisation see what the product shows them. Answers given as a peer or a direct report are combined with the rest of that group and shown only when enough people respond: at least the minimum the cycle sets, never fewer than three. A manager’s answers are shown with the manager’s name. Comments are shown word for word.',
    'The administrators of an organisation see who has and has not submitted, never who gave which combined answer.',
    'The operator of this instance can read the whole database, including answers before they are combined. The anonymity Orbit gives is towards the people of your organisation, not towards the operator.',
  ),
  h('Invitations'),
  p(
    'An administrator adds you by your e-mail address. Nothing happens with your account until you sign in with that Google address and accept the invitation yourself. If you decline, the organisation is not told.',
  ),
  h('No backups, and the service may stop'),
  p(
    'The free plan has no backups. The database may be paused when it is not used, and the operator may stop the instance. Export what you need to keep.',
  ),
  h('Deleting'),
  list(
    'You can leave an organisation, or delete your account, from Your organisations.',
    'A super administrator can export an organisation and delete it, with everything in it, from Your organisations. Its address is not given to anybody else afterwards.',
    'When you leave an organisation you are deactivated there. Only its administrators can ask you back.',
    'An organisation nobody but the person who registered it has entered, with no survey and no cycle, may be removed after 30 days.',
    'Answers you have already submitted stay in the results of that run after you leave or delete your account: they are feedback given to someone else. Answers you saved and did not submit are deleted with your account.',
  ),
  h('Questions'),
  p(
    'Ask the person who invited you first: they know who operates the instance you are using. The source code and its issue list are public.',
  ),
);
