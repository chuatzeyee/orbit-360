# Orbit

An open source cloud service for 360 peer reviews.

**Published at <https://chuatzeyee.github.io/orbit-360/>**

> **Early preview.** Orbit has been tested against a local copy of its database. It has
> not yet carried a real review from start to finish on the hosted service, and there
> are no backups. Do not plan real feedback around it yet.

## What Orbit does

- Runs feedback rounds (cycles): you choose who is reviewed and by whom
- Collects answers from each person, their manager, their peers and their direct
  reports, on a questionnaire you write
- Withholds any anonymous group smaller than the cycle's minimum
- Lets you design the report in a report template builder
- Shows each report as a summary, with **View Report** opening it as a full-screen reel

Sign-in is by Google only. There is one look, in light or dark, or following the device.

## How an organisation starts

1. **Register.** Name the organisation and choose its address,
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
may be removed after 30 days. There are no backups: export what you need to keep.

## Not built

- Exports other than CSV. Printing a report, or saving it as PDF, is the browser's
- E-mail and scheduled work
- Passwords
- Pictures in a questionnaire
- One form for several reviewees
- A demonstration or sample account: there is nothing to try without signing in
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
3. Put your own project's address and key in `apps/web/public/platform.config.json`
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
the reserved example domains, or a font or picture that is not on its allow-list.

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
