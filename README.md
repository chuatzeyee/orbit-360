# Orbit

Orbit is an open source 360 peer review platform. With it you can:

- run feedback rounds (cycles), choosing who is reviewed and by whom
- collect answers from each person themselves, their manager, their peers and their
  direct reports, on a questionnaire you write
- read reports that protect anonymity by a minimum group size
- design the report yourself, in a report template builder
- present a report as a full-screen reel, called Neue

Try it at <https://chuatzeyee.github.io/orbit-360/>. Every person, organisation,
questionnaire and figure there is invented.

## Where the project stands

**What works today: the whole product in the browser, as a demonstration.** The web
application is the real one. Every call it makes to its API is answered inside the
browser by a demonstration backend (`apps/web/src/app/core/backend`), which runs the
product's rules from `libs/engine`: validation, the cycle's states, results under the
anonymity minimum and the building of reports. There is no server behind the live
link, and no request leaves the site.

In the demonstration you can answer forms alone or for several colleagues at once;
create a cycle, choose reviewees and reviewers, activate, close and release it; read
reports in three looks and two themes, with a group below the minimum withheld; manage
people and the organisation list; write and publish questionnaires and report
templates; and change the site settings (company name, logo, copyright line, privacy
policy and terms of use).

Any report can be read as **Neue**: the same report as a full-screen reel, a page to
a field, in motion. Choose Neue under "Report view" on a report, or add
`?view=neue&page=overall` to a report's address. The arrow keys turn the page, Home
and End go to either end, P plays and pauses, Escape closes. With reduced motion set
on the device it changes page by a single fade and does not play.

What the demonstration is not:

- **It protects nothing.** You sign in by choosing one of the invented people, with no
  password. The rules about who may read what are applied, but in the visitor's own
  browser, over data the visitor already holds
- What you change stays in your browser and reaches nobody else. "Reset the
  demonstration", at the foot of every page, puts the invented data back
- Exports are CSV only, made in the browser. There is no XLSX and no PDF
- Pictures added to a questionnaire last until the page is reloaded
- No import of people from a file, no e-mail, no scheduled work

**What is being built (in progress, not working yet): accounts and a real database.**
The aim is to sign in with Google, create your own workspace and your own runs, and
keep the data on Supabase (Postgres). That work is under `supabase/` and `tools/db`.
Until it is finished and says so here, treat Orbit as a demonstration and do not put
real feedback into it.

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
- **Whoever controls accounts can act as someone else.** Once accounts exist, a person
  who can reset a password, or who administers the sign-in provider, could sign in as
  a reviewer and see what that reviewer may see. In the demonstration anyone can be
  anybody
- **A database operator can read the stored answers.** Answers are stored against the
  person who gave them, so that they can be edited and counted. Anyone with direct
  access to the database, or its backups, is outside the report's rule. If you host
  Orbit, that is you, and your database provider

Orbit therefore protects reviewers from the people who read reports. It does not
protect them from the people who run the installation. Tell your reviewers who those
people are.

## Running it locally

Node.js 20.19 or later and npm are needed. The demonstration needs nothing else: no
database, no account, no configuration.

```sh
npm ci

# Serve the web application for development, at http://localhost:4200
npx nx serve web

# Build it as a static site served under /orbit-360/, with 404.html and version.json
npm run build:pages
```

The build is in `dist/apps/web/browser`. Any static file server can serve it under the
path given as the base address.

## Hosting your own copy on GitHub Pages

1. Fork the repository
2. In the fork, open Settings, then Pages, and set the source to "GitHub Actions"
3. Push to `main`, or run the `pages` workflow by hand from the Actions tab

The workflow (`.github/workflows/pages.yml`) lints, type-checks and tests, builds with
your repository's name as the base address, runs the public-safety check and the
journeys, publishes, and then smoke-tests the published address. Your copy is at
`https://<your account>.github.io/<your repository>/`. It is the same demonstration:
each visitor's changes stay in that visitor's browser.

GitHub Pages answers an unknown path with `404.html`, which is how deep links open;
the page then arrives with status 404, which link previews may report as broken. The
page asks search engines not to index it (`apps/web/src/index.html`); remove that line
if you want yours indexed.

## Project layout

| Folder | What it holds |
| --- | --- |
| `apps/web` | The web application (Angular), in two themes and three looks, with the demonstration backend |
| `apps/web/src/app/features/reports/neue-view` | Neue, the report as a full-screen reel |
| `apps/web/src/app/features/admin/report-templates` | The report template builder |
| `apps/web-e2e` | Playwright: the journeys through the built site, and the smoke test of a published one |
| `libs/contract` | The wire types and closed sets the web application and a backend share |
| `libs/engine` | The rules as pure functions, and the invented people, questionnaire and cycles the demonstration starts with. It imports the contract and `zod`, and nothing else |
| `supabase`, `tools/db` | The database side, in progress |
| `tools/icons` | Compiles the icons the application uses from the Lucide set |
| `tools/pages` | Finishes a build for a static host |
| `tools/checks` | The check of what may be published |

The packages are imported as `@orbit360/...`; that scope is only a name inside the
workspace.

## Tests

```sh
# Lint, type-check and unit-test every project
npx nx run-many -t lint typecheck test

# The journeys, against the build in dist/, served as static files on a free port
npx playwright install chromium
npm run build:pages
npm run e2e

# The smoke test, against a published address
BASE_URL=https://chuatzeyee.github.io/orbit-360/ npm run e2e:smoke

# The check of what may be published, over the source and the build
node tools/checks/public-safety.mjs . dist/apps/web/browser
```

The web application's tests run under Vitest; the contract's and the engine's run
under Jest. The journeys walk a cycle from creation to the reviewee reading the report
(with a group of two withheld), the site settings, people and the organisation, a
questionnaire from draft to use, reload, reset and deep links, and Neue by keyboard.
Each fails if any request leaves the site or the console reports an error. The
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
