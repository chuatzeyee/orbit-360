# Orbit

An open source cloud service for 360 peer reviews.

**Published at <https://chuatzeyee.github.io/orbit-360/>**

> **Early preview.** Orbit has been tested against a local copy of its database. It has
> not yet carried a real review from start to finish on the hosted service, and it
> cannot restore lost data. Do not plan real feedback around it yet.

## What Orbit does

- Runs feedback rounds (cycles): you choose who is reviewed and by whom
- Collects answers from each person, their manager, their peers and their direct
  reports, on a questionnaire you write
- Withholds any anonymous group smaller than the cycle's minimum
- Lets you design the report in a report template builder
- Shows each report as a summary, with **View Report** opening it as a full-screen reel

Sign-in is by Google only. There is one look, in light or dark, or following the device.

## How an organisation starts

1. **Register.** Name the organisation, which must be in Singapore, and choose its address,
   `https://chuatzeyee.github.io/orbit-360/o/<address>/`. You become its first super
   administrator. The address cannot be changed afterwards
2. **Add people.** One at a time, or several from a list pasted from a spreadsheet.
   Orbit sends no e-mail: tell each person to sign in at the organisation's address
   with the Google account you added
3. **Run a cycle.** Write a questionnaire, choose reviewees and reviewers, open the cycle
4. **Release.** Close the cycle and release its reports
5. **View Report.** Each reviewee reads a summary, and opens the whole report from it

An address is 3 to 32 lower-case letters, digits and single hyphens. Reserved words and
addresses that read like Orbit's name or another organisation's are refused. The address
of a deleted organisation is not given to anybody else.

## The anonymity promise, and its limits

The promise: in an anonymous group (peers and direct reports, as a cycle sets them up),
a report shows no figure, count or comment of that group unless at least the cycle's
minimum number of people answered, and it never says who gave a rating or wrote a
comment. The minimum is a whole number from 3 to 10. Every report, every template a
user designs and every page of the reel is built from the released cells of the report
only, never from raw answers, so a design cannot show what the rule withheld. Self and
manager are identified groups: their answers are shown as theirs.

The limits, stated plainly:

- **A minimum hides people in a group; it does not make an answer secret.** If
  everybody in a group gives the same rating, each of them is known to have given it.
  A comment can give its writer away by what it says or how it is written
- **An administrator chooses the reviewers.** Whoever sets up a cycle knows who was
  asked, and can see who has and has not submitted. An administrator who wished to
  could arrange groups, or compare two cycles that differ by one person, to narrow an
  answer down. The software cannot stop a determined administrator from doing that
- **Whoever controls accounts can act as someone else.** A person who administers the
  sign-in provider, or an organisation's Google accounts, could sign in as a reviewer
  and see what that reviewer may see
- **A database operator can read the stored answers.** Answers are stored against the
  person who gave them, so that they can be edited and counted. Anyone with direct
  access to the database, or its backups, is outside the report's rule. If you host
  Orbit, that is you, and your database provider

Orbit therefore protects reviewers from the people who read reports. It does not
protect them from the people who run the service or the organisation's accounts. Tell
your reviewers who those people are.

## Singapore only

This service is offered to organisations in Singapore. Orbit handles personal data in
accordance with the Personal Data Protection Act 2012 (PDPA).

**Data Protection Officer:** Chua Tze Yee, <chuatzeyee@outlook.com>

How "Singapore only" is held:

- Whoever registers an organisation declares that it is in Singapore and accepts the
  terms and a data processing agreement. The declaration is recorded
- The database may refuse a registration by the country of the request. That country is
  an estimate from the network address, and a VPN or a proxy defeats it in either
  direction
- The database and the sign-in records are in Supabase's Singapore region. Request logs
  are kept by Supabase in the European Union, requests pass through Cloudflare, the
  static pages are served by GitHub, and sign-in is by Google
- Registration stays closed until the operator has published a Data Protection Officer
- The source is open: a copy you host yourself is under your own rules

### Personal data under the PDPA

Your organisation is the organisation under the PDPA for the data it enters. Orbit is
its data intermediary, under the data processing agreement accepted at registration.
For sign-in accounts Orbit is the organisation responsible.

| Obligation | What Orbit does | What your organisation does |
| --- | --- | --- |
| Consent | Adds nobody by itself: an invited person joins only by signing in with Google and accepting. A person can leave an organisation or delete their account themselves | Decide your basis, obtain consent where the PDPA requires it, and act on a withdrawal: take the person out of a draft cycle or deactivate them. Orbit has no function for withdrawal from a running cycle |
| Purpose and notification | Uses the data to run the reviews you set up, and for nothing else. Each cycle states a purpose, fixed once it starts. Each reviewer sees a notice before the first answer is kept; each reviewee sees it when they next open Orbit after the cycle starts. The time each person saw it is recorded. Orbit sends no e-mail | State each cycle's purpose and use the results for nothing else. Tell your people before the cycle starts: the To reviewees message is written for that |
| Access and correction | A member downloads their own data as a JSON file and asks for access or a correction; administrators see each request with a date 30 days on. While a request is open, and for 30 days after one is refused in whole or in part, the cycles that person is in cannot be deleted, by the sweep or by hand, nor the organisation | Answer as soon as reasonably possible; where you cannot within 30 days, say within those 30 days when you will. Say who read a report if asked: the download does not list that. Tell the operator if a refusal goes to the Commission for review, so the data is kept longer. Never reveal who gave an anonymous answer |
| Accuracy | Administrators can correct a person's entry at any time. Results are computed from the submitted answers when a cycle closes | Keep the entries correct |
| Protection | No table can be read from a browser; every call is checked against the caller's account; a group under its minimum is stored already withheld. The operator and the database host can read stored answers | Keep administrator accounts safe, and give the role to few people |
| Retention | A closed cycle is deleted after the period it started with (6, 12, 24 or 36 months; a shorter period chosen later applies, a longer one does not). Deletion runs when somebody uses the service, not on a schedule. A person long deactivated and in no cycle is emptied from their entry and from the audit entries that name them. Orbit makes no backups and cannot restore anything; Supabase keeps automated backups of its own for a time it sets. A record that an organisation was registered and deleted stays, with no name | Choose the period, close your cycles (a cycle never closed is never deleted), and export what you must keep |
| Transfer | Keeps the database and the sign-in records in Singapore. Outside Singapore: Supabase keeps request logs (network address, path, browser) in the European Union, and its support staff elsewhere can reach the project. The agreement lists every party and place | Accept those locations with the agreement |
| Data breach notification | The operator tells your officer without undue delay, aiming to do so within 24 hours. Orbit itself sends no e-mail. For sign-in accounts the operator assesses and notifies the Commission itself | Assess the breach, and notify the Commission within 3 calendar days of that assessment, and the people affected, where the PDPA requires |
| Accountability | Names its Data Protection Officer on the privacy page, from the build and from the database. Publishes its privacy policy, terms, agreement and source. Asks for your data protection officer at registration and shows the contact to every member | Appoint the officer, keep the contact current, and make it available to the public yourself |

More, with the two breach procedures: [docs/data-protection.md](docs/data-protection.md).

### Assist, without an AI model

Orbit helps with wording and setup by rules that run in the browser: a guided reading of
your own report with a plan to copy or print, a check of a comment as it is written, a
check of a questionnaire's wording and of a cycle's setup, three starter questionnaires,
and message templates to copy into your own e-mail. For a questionnaire or a report
design you may copy a prompt, use it with a model of your own choosing, and paste the
result, which goes through the same checks as anything typed. Orbit calls no model and
sends no personal data to one. A free hosted model such as Gemini's free tier was
considered and left out: its terms allow what is sent to be used to improve the
provider's products, which is no place for review data.

## What the free service allows

| For each organisation | Most |
| --- | --- |
| People | 50 |
| Organisation units | 60 |
| Questionnaires | 6 |
| Cycles | 8, of which 2 open at once |
| Reviewees in a cycle | 40 |
| Assignments in a cycle | 400 |
| Data | 8 MB |

| For the service | Most |
| --- | --- |
| Organisations one account may register | 2, and 3 in any 30 days |
| Organisations in all | 80 |
| New organisations a day | 10 |
| Database size, after which none are taken | 350 MB |

An organisation nobody but its founder has entered, with no questionnaire and no cycle,
may be removed after 30 days. Orbit cannot restore anything: export what you need to keep.

## Not built

- Exports other than CSV. Printing a report, or saving it as PDF, is the browser's
- E-mail and scheduled work
- Passwords
- Pictures in a questionnaire
- One form for several reviewees
- A demonstration or sample account: there is nothing to try without signing in
- A chat coach, or any call to an AI model
- An organisation's name or logo for a signed-out visitor, who sees Orbit's own page

## Running it locally

Node.js 20.19 or later.

```sh
npm ci
npm run start:fixture     # the test-only build, at http://localhost:4200
```

There are two builds.

| Build | Command | Output | What it is |
| --- | --- | --- | --- |
| Published | `npm run build:pages` | `dist/apps/web/browser` | Talks to the platform and holds no data of its own. Checked to hold nothing invented |
| Test-only | `npm run build:fixture` | `dist/apps/web-fixture/browser` | Answers every call in the browser, from invented people. Protects nothing and is never published |

Both commands stop if Google sign-in is on and the site is built for a folder, which is
how the committed configuration stands: see the shared-origin note below. To build
anyway, put `ORBIT_ORIGIN_IS_OURS=yes` before the command.

The platform (Postgres, the Data API and a stand-in for Google, in Docker) is described
in `supabase/README.md` and `tools/db/README.md`.

## Hosting your own copy

On GitHub Pages:

1. Fork the repository
2. In Settings, then Pages, set the source to "GitHub Actions"
3. Put your own project's address and key, and your own Data Protection Officer as
   `operatorContact`, in `apps/web/public/platform.config.json`
4. Push to `main`, or run the `pages` workflow by hand

Your copy is at `https://<your account>.github.io/<your repository>/`, with each
organisation at `o/<address>/` under it. The workflow lints, type-checks, tests, builds,
checks the build, runs the journeys, publishes and smoke-tests the published address.

**Shared origin.** A project site shares its origin with every other site of the same
account, and any page of an origin can read what a tab keeps, the session included. The
build therefore refuses to offer Google sign-in under a folder unless
`ORBIT_ORIGIN_IS_OURS=yes` is set. The workflow sets it: before you publish, be sure
every page of that origin is yours. A domain of your own is the better answer.

**Subdomains.** With a domain of your own, a wildcard record and a static host that
serves one site for every name under it, each organisation can live at
`https://<address>.<your domain>/`. Set `"tenantForm": "subdomain"` and `"baseDomain"`
in `platform.config.json`. `tools/pages/cloudflare` holds a configuration for one such
host; it has not been deployed.

**The display face.** Every title, name and big figure of the product, the report and
its designs included, is set in one serif. That serif is Canela, a licensed face whose
files are not in this repository and must never be committed to it; without them it is
Fraunces, which the repository carries, fitted to take the same room. Supply the files
from outside:

- Locally, set `ORBIT_FONTS_DIR` to a folder holding `canela-thin.woff2`,
  `canela-regular.woff2`, `canela-medium.woff2` and `canela-bold.woff2`
- In the workflow, set the repository secrets `ORBIT_FONT_CANELA_THIN`, `_REGULAR`,
  `_MEDIUM` and `_BOLD` (base64)

Without them the build asks for no such file and draws Fraunces.

The Canela files hold the letters A to Z, the figures, the comma, hyphen, full stop and
curly quotation marks. Orbit's own titles use only those. For words an organisation
writes there is one rule (`apps/web/src/app/core/type`): straight quotation marks are
drawn curly, and a title that needs any other character is set whole in the body face,
with the same title of every other entry of its list or table.

**Deep links and indexing.** GitHub Pages answers an unknown path with `404.html`, so a
deep link opens but arrives with status 404. The page asks search engines not to index
it (`apps/web/src/index.html`); remove that line if you want yours indexed.

## Project layout

| Folder | What it holds |
| --- | --- |
| `apps/web` | The web application (Angular) |
| `apps/web/src/app/features/landing` | The front page |
| `apps/web/src/app/features/reports/report-view` | The report summary |
| `apps/web/src/app/features/reports/neue-view` | The full-screen reel |
| `apps/web/src/app/features/admin/report-templates` | The report template builder |
| `apps/web/src/app/core/backend/demo` | The backend of the test-only build |
| `apps/web-e2e` | Playwright: journeys, the published build as it ships, the smoke test |
| `libs/contract` | The wire types the web application and a backend share |
| `libs/engine` | The rules as pure functions, and invented sample data for tests |
| `supabase`, `tools/db` | The platform: migrations, their tests and the local harness |
| `tools/icons` | Compiles the icon sprite from the Lucide set |
| `tools/pages` | Finishes a build for a static host and checks it |
| `tools/checks` | The check of what may be published |

Packages are imported as `@orbit360/...`, a name inside the workspace only.

## Tests

```sh
# Lint, type-check and unit-test every project
npx nx run-many -t lint typecheck test

# The journeys, against the test-only build
npx playwright install chromium
ORBIT_ORIGIN_IS_OURS=yes npm run build:fixture
npm run e2e

# The published build, as it ships
ORBIT_ORIGIN_IS_OURS=yes npm run build:pages
npm run e2e:shipped

# The smoke test, against a published address
BASE_URL=https://chuatzeyee.github.io/orbit-360/ npm run e2e:smoke

# What may be published, over the source and the build
node tools/checks/public-safety.mjs . dist/apps/web/browser
```

The web application is tested with Vitest, the contract and the engine with Jest. The
public-safety check fails on the address of a hosting account, an e-mail address outside
the reserved example domains (the Data Protection Officer's is the one exception), or a
font or picture that is not on its allow-list.

## Contributing

Issues are welcome: a fault, a question, or something you would like Orbit to do. For a
fault, say what you did, what you expected and what happened.

Changes are made by the maintainer, so pull requests are not merged. If you have a fix
in mind, please describe it in an issue. You are free to fork Orbit and change your own
copy.

## Security

Please do not report a vulnerability in a public issue. Use GitHub's private
vulnerability reporting: on the repository's Security tab, choose "Report a
vulnerability". Anything that lets a report show what the anonymity rule should have
withheld counts as a vulnerability.

## Licence

Orbit is released under the [MIT licence](LICENSE), copyright 2026 Chua Tze Yee. The
fonts, icons and libraries it carries keep their own licences, listed in
[NOTICE.md](NOTICE.md).
