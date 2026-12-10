import { h, list, orbitDocument, p } from './document';

/**
 * Orbit's own privacy text: what this instance keeps about the people who
 * sign in to it, apart from anything a workspace says of itself. Written for
 * whoever runs the instance to read and edit before real use: it names
 * nobody, and says "the operator of this instance" throughout.
 */
export const ORBIT_PRIVACY = orbitDocument(
  '2026-12-11T00:00:00.000Z',
  p(
    'Orbit is open source software for 360 peer reviews. This instance of it is run by one person, the operator of this instance, and not by a company. This page says what the instance keeps, where, and what you can do about it. Each workspace may have a privacy policy of its own for the reviews it runs.',
  ),
  h('Preview'),
  p(
    'This is a preview instance. It shares its web address with other sites and has no backups. Do not enter real appraisals.',
  ),
  h('What is stored'),
  list(
    'From Google when you sign in: your name, your e-mail address, whether Google has verified that address, and the identifier Google gives your account. Orbit asks Google for nothing else and never sees your password.',
    'What a workspace administrator enters about you: your name, e-mail address, job title, role, manager and place in the organisation.',
    'What you write: your answers and comments in a review, and when you saved and submitted them.',
    'What a workspace holds: its questionnaires, runs, report designs, settings and a small logo.',
    'A record of administrative actions in a workspace, and counts of calls used to keep the service within its limits.',
  ),
  p(
    'Orbit sets no advertising or tracking cookies and sends no e-mail. Your session is kept in this browser tab and ends when the tab is closed, or twelve hours after you signed in.',
  ),
  h('Where it is stored'),
  p(
    'In a database hosted by Supabase in South-East Asia, on its free plan. The pages themselves are static files served by GitHub Pages. Both providers keep their own technical logs.',
  ),
  h('Who can read it'),
  list(
    'People in your workspace see what the product shows them. Answers given as a peer or a direct report are combined with the rest of that group and shown only when three or more people respond. A manager’s answers are shown with the manager’s name. Comments are shown word for word.',
    'The administrators of a workspace see who has and has not submitted, never who gave which combined answer.',
    'The operator of this instance can read the whole database, including answers before they are combined. The anonymity Orbit gives is towards the people of your workspace, not towards the operator.',
  ),
  h('Invitations'),
  p(
    'An administrator adds you by your e-mail address. Nothing happens with your account until you sign in with that Google address and accept the invitation yourself. If you decline, the workspace is not told.',
  ),
  h('No backups, and the service may stop'),
  p(
    'The free plan has no backups. The database may be paused when it is not used, and the operator may stop the instance. Export what you need to keep.',
  ),
  h('Deleting'),
  list(
    'You can leave a workspace, or delete your account, from Your workspaces.',
    'A super administrator can export a workspace and delete it, with everything in it, from Your workspaces.',
    'Answers you have already submitted stay in the results of that run after you leave or delete your account: they are feedback given to someone else. Answers you saved and did not submit are deleted with your account.',
  ),
  h('Questions'),
  p(
    'Ask the person who invited you first: they know who operates the instance you are using. The source code and its issue list are public.',
  ),
);
