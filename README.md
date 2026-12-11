# Orbit

Orbit is an open source cloud service for 360 peer reviews. An organisation registers,
its first super administrator adds its people, and each of them signs in with Google.
With it an organisation can:

- run feedback rounds (cycles), choosing who is reviewed and by whom
- collect answers from each person themselves, their manager, their peers and their
  direct reports, on a questionnaire it writes
- read reports that protect anonymity by a minimum group size
- design the report itself, in a report template builder
- present a report as a full-screen reel, called Neue

## Where the project stands

**Orbit is open as an early preview.** Google sign-in and registration are on at the
published address, <https://chuatzeyee.github.io/orbit-360/>: anyone with a Google
account can register an organisation there and add its people. It has been tested
against a local copy of the database, and has not yet carried a real review from start
to finish on the hosted service, so do not plan real feedback around it yet. There are
no backups.

What is published holds no organisation and no person. There is no demonstration, no
sample account and nothing to try without an account: every name on a page comes from
the organisation whose page it is.

What is built, and tested against a local copy of the database:

- **Registering an organisation.** Whoever registers names it, chooses its address and
  becomes its first super administrator. The organisation's name, logo, copyright line
  and policies are its own and are shown to its signed-in members only; a signed-out
  page is Orbit's alone
- **Several super administrators.** A super administrator can make another, and the
  last one cannot be removed
- **Adding people.** A super administrator or HR administrator adds staff and managers
  one at a time, or several at once from a list pasted from a spreadsheet (name,
  address, role, manager, job title). Orbit sends no e-mail: each person is told to
  sign in at the organisation's address with the Google account that was added
- **The product itself**: cycles from creation to release, forms, reports in three
  looks and two themes with a group below the minimum withheld, questionnaires, report
  templates and Neue

### An organisation's address

Each organisation has an address of its own, in one of two forms. The application
reads which from the build, behind one function, so nothing else changes between them.

- **A folder of the site**, `https://<site>/o/<address>/`. This is what the published
  site uses now, because GitHub Pages gives a project one host
- **A subdomain**, `https://<address>.<your domain>/`. This needs a domain of your own
  with a wildcard record, on a static host that serves one site for every name under it
  (`tools/pages/cloudflare` holds a configuration for one such host; it has not been
  deployed). Set `"tenantForm": "subdomain"` and `"baseDomain"` in
  `platform.config.json` and the build is finished for it. Each subdomain is its own
  origin, so a person signs in once more on arriving at one

An address is 3 to 32 lower-case letters, digits and single hyphens, and cannot be
changed by its organisation afterwards. A list of words is kept for Orbit itself, and an
address that reads like one of them, like Orbit's own name or like another
organisation's address (a hyphen moved, a 0 for an o) is refused with it. The address of
a deleted organisation is not given to anybody else.

Names are not unique, so an invitation always shows the organisation's address beside
its name and asks once more, with the address, before anything is joined. Somebody who
leaves an organisation is deactivated there: only its administrators can ask them back.

### What the free service allows

For each organisation: 50 people, 60 organisation units, 6 questionnaires, 8 cycles of
which 2 open at once, 40 reviewees and 400 assignments in a cycle, and 8 MB of data.
One account may register 2 organisations, and 3 in any 30 days. The service as a whole
holds 80 organisations, takes 10 new ones a day, and takes none once its database
passes 350 MB. The front door shows these figures as the platform itself gives them.
An organisation nobody but its founder has entered, with no survey and no cycle, may be
removed by the operator after 30 days. There are no backups on the free database plan:
export what you need to keep.

### Not built

- Exports are CSV only, made in the browser. There is no XLSX and no PDF
- No e-mail and no scheduled work
- No pictures in a questionnaire, no passwords (sign-in is by Google only), and no form
  for several reviewees at once, on the platform
- A signed-out visitor to an organisation's address sees Orbit's front door, not the
  organisation's name or logo

Any report can be read as **Neue**: the same report as a full-screen reel, a page to
a field, in motion. Choose Neue under "Report view" on a report, or add
`?view=neue&page=overall` to a report's address. The arrow keys turn the page, Home
and End go to either end, P plays and pauses, Escape closes. With reduced motion set
on the device it changes page by a single fade and does not play.

## The anonymity promise, and its limits

The promise: in an anonymous group (peers and direct reports, as a cycle sets them up),
a report shows no figure, count or comment of that group unless at least the cycle's
minimum number of people answered, and it never says who gave a rating or wrote a
comment. The minimum is a whole number from 3 to 10. Every report, every template a
user designs and every Neue page is built from the released cells of the report only,
never from raw answers, so a design cannot show what the rule withheld. Self and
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
protect them from the people who run the service or the organisation's accounts. Tell your reviewers who those
people are.

## Running it locally

Node.js 20.19 or later and npm are needed.

```sh
npm ci

# Build what is published: a static site served under /orbit-360/, with 404.html and
# version.json, checked to hold nothing invented
npm run build:pages

# For development: the test-only build, at http://localhost:4200
npm run start:fixture
```

There are two builds. **What is published** (`npm run build:pages`, in
`dist/apps/web/browser`) talks to the platform and holds no data of its own; without a
Google sign-in configured it shows the front door and nothing else.
`tools/pages/check-shipped.mjs` fails it if it holds the word "demonstration", an
invented name or a route of the test backend.

**The test-only build** (`npm run build:fixture`, in `dist/apps/web-fixture/browser`)
answers every call inside the browser, from invented people and an invented
organisation, with no password. It exists so that the application can be developed and
walked by the journeys without a database. It protects nothing and is never published.

The platform itself (Postgres, the Data API and a stand-in for Google, in Docker) is
described in `supabase/README.md` and `tools/db/README.md`.

## Hosting your own copy on GitHub Pages

1. Fork the repository
2. In the fork, open Settings, then Pages, and set the source to "GitHub Actions"
3. Put your own project's address and key in `apps/web/public/platform.config.json`
4. Push to `main`, or run the `pages` workflow by hand from the Actions tab

The workflow (`.github/workflows/pages.yml`) lints, type-checks and tests, builds with
your repository's name as the base address, checks that the build holds nothing
invented, runs the public-safety check and the journeys, publishes, and then
smoke-tests the published address. Your copy is at
`https://<your account>.github.io/<your repository>/`, with each organisation at
`o/<address>/` under it.

A project site shares its origin with every other site of the same account, and any
page of an origin can read what a tab keeps. The build therefore refuses to offer
Google sign-in under a folder unless you say the origin is yours alone
(`ORBIT_ORIGIN_IS_OURS=yes`). A domain of your own is the better answer.

GitHub Pages answers an unknown path with `404.html`, which is how deep links open, an
organisation's address included; the page then arrives with status 404, which link
previews may report as broken. The page asks search engines not to index it
(`apps/web/src/index.html`); remove that line if you want yours indexed.

## Project layout

| Folder | What it holds |
| --- | --- |
| `apps/web` | The web application (Angular), in two themes and three looks |
| `apps/web/src/app/core/backend/demo` | The backend of the test-only build, which is not in what is published |
| `apps/web/src/app/features/reports/neue-view` | Neue, the report as a full-screen reel |
| `apps/web/src/app/features/admin/report-templates` | The report template builder |
| `apps/web-e2e` | Playwright: the journeys through the test-only build, the published build as it ships, and the smoke test of a published address |
| `libs/contract` | The wire types and closed sets the web application and a backend share |
| `libs/engine` | The rules as pure functions, and (as `@orbit360/engine/sample`, for tests only) invented people, a questionnaire and cycles. It imports the contract and `zod`, and nothing else |
| `supabase`, `tools/db` | The platform: migrations, its tests and the local harness |
| `tools/icons` | Compiles the icons the application uses from the Lucide set |
| `tools/pages` | Finishes a build for a static host, and checks that it holds nothing invented |
| `tools/checks` | The check of what may be published |

The packages are imported as `@orbit360/...`; that scope is only a name inside the
workspace.

## Tests

```sh
# Lint, type-check and unit-test every project
npx nx run-many -t lint typecheck test

# The journeys, against the test-only build, served as static files on a free port
npx playwright install chromium
npm run build:fixture
npm run e2e

# What is published, as it ships: the front door and the addresses that lead to it
npm run build:pages
npm run e2e:shipped

# The smoke test, against a published address
BASE_URL=https://chuatzeyee.github.io/orbit-360/ npm run e2e:smoke

# The check of what may be published, over the source and the build
node tools/checks/public-safety.mjs . dist/apps/web/browser
```

The web application's tests run under Vitest; the contract's and the engine's run
under Jest. The journeys walk a cycle from creation to the reviewee reading the report
(with a group of two withheld), the site settings, people and the organisation, a
questionnaire from draft to use, reload, reset and deep links, and Neue by keyboard.
The smoke test passes only against a site with nobody listed and nothing to try. Each
fails if any request leaves the site or the console reports an error. The
public-safety check fails when the source or the build holds the address of a hosting
account, an e-mail address outside the reserved example domains, or a font or a
picture that is not on its allow-list.

## Contributing

Issues are welcome: a fault, a question, or something you would like Orbit to do. For
a fault, say what you did, what you expected and what happened.

Changes are proposed as pull requests against `main`, from a fork. For anything larger
than a small fix, open an issue first so the approach can be agreed before you write
it. A pull request should:

- come with tests, written first for models and rules
- pass `npx nx run-many -t lint typecheck test` and the public-safety check
- keep the anonymity promise: calculate from the released cells of a report, never
  from raw answers
- use only invented people and organisations in examples and test data
- add no runtime dependency without saying why it is needed

## Security

Please do not report a vulnerability in a public issue. Use GitHub's private
vulnerability reporting: on the repository's Security tab, choose "Report a
vulnerability". Anything that lets a report show what the anonymity rule should have
withheld counts as a vulnerability.

## Licence

Orbit is released under the [MIT licence](LICENSE), copyright 2026 Orbit contributors.
The fonts, icons and libraries it carries keep their own licences, which are listed in
[NOTICE.md](NOTICE.md).
