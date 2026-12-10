# Orbit 360

Orbit 360 is a demonstration edition of a 360-degree feedback product: people are
reviewed by themselves, their manager, their peers and their direct reports, and read
the results in a report that protects the anonymity of small groups.

Everything in this repository is for demonstration. Every person, organisation,
questionnaire and figure in it is invented. Nothing here is connected to a real
organisation or to a live system.

## What the demonstration is

The published site is static files and nothing else: **there is no server**. The web
application is the real one, and every call it makes to its API is answered inside
the browser by a demonstration backend (`apps/web/src/app/core/backend`). That backend
keeps its data in memory, with a copy in the browser's own storage so that a reload
keeps what was changed, and it runs the product's rules from `libs/engine`: validation,
the cycle's states, results under the anonymity thresholds and the building of reports.
The site is at <https://chuatzeyee.github.io/orbit-360/>.

What that means for a visitor:

- You sign in by choosing one of the invented people. There are no passwords and no
  accounts, so nothing is checked: anyone can be anybody
- What you change stays in your browser and reaches nobody else. "Reset the
  demonstration", at the foot of every page, puts the invented data back
- No request leaves the site. The page's content security policy allows connections
  to its own origin only
- Where the browser refuses storage, or it is full, the demonstration is kept for
  the tab instead (in its session storage, or failing that in the window's name),
  and the foot of the page says so: what you change then lasts until the tab is
  closed
- Two tabs of one browser share the demonstration and who is signed in: a tab
  loads afresh when another tab signs somebody else in

What works: answering forms alone or for several colleagues at once; creating a cycle,
choosing reviewees and reviewers, activating, closing and releasing it; reading reports
in three looks and two themes, with a group below the minimum withheld; people and the
organisation list; writing and publishing questionnaires and report templates; the
site settings (company name, logo, copyright line, privacy policy and terms of use).

Any report can also be read as **Neue**: the same report told as a full-screen reel, a
page to a field, in motion. Choose Neue under "Report view" on a report, or add
`?view=neue&page=overall` to a report's address. The pages are built from the report
itself (its sections, questions, rater groups and comments) and show only what the
report's template chose to show, so it works for any questionnaire and any template.
The arrow keys turn the page, Home and End go to either end, P plays from any page to
the last and pauses, Escape closes; printing while it is open gives a page a sheet. With
reduced motion set on the device it changes page by a single fade and does not play.

What a real installation does and this one does not:

- **Nothing is protected.** The rules about who may read what are applied, but they
  run in the visitor's own browser, over data the visitor already holds. The
  demonstration shows what each role sees; it secures nothing
- No passwords, lock-outs or password resets, and no single sign-on
- Exports are CSV only, made in the browser. There is no XLSX and no PDF
- Pictures added to a questionnaire last until the page is reloaded, and are not
  shown to reviewers
- No people import from a file, no e-mail, no scheduled work
- The audit entries it writes live in the same browser storage as everything else

## What is here

| Folder                        | What it holds                                                                                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`                    | The web application (Angular), in two themes and three looks, with the demonstration backend                                                                      |
| `apps/web-e2e`                | Playwright: the journeys through the built site, and the smoke test of a published one                                                                            |
| `libs/contract`               | The wire types and closed sets the web application and a backend share                                                                                            |
| `libs/engine`                 | The rules as pure functions, and the invented people, questionnaire and cycles the demonstration starts with. It imports the contract and `zod`, and nothing else |
| `tools/icons`                 | Compiles the icons the application uses from the Lucide set                                                                                                       |
| `tools/pages`                 | Finishes a build for a static host                                                                                                                                |
| `tools/checks`                | The check of what may be published                                                                                                                                |
| `.github/workflows/pages.yml` | Builds, tests, checks, publishes to GitHub Pages, then tests the published address                                                                                |

## Running it

Node.js 20.19 or later and npm are needed. Nothing else: no database, no account, no
configuration.

```sh
npm ci

# Serve the web application for development, at http://localhost:4200
npx nx serve web

# Lint, type-check and test the projects
npx nx run-many -t lint typecheck test

# Build it for a project site served under /orbit-360/, with 404.html and version.json
npm run build:pages
```

The build is in `dist/apps/web/browser`. Any static file server can serve it, under
the path given as the base address. A host that answers an unknown path with
`404.html` (as GitHub Pages does) opens deep links as well; the page then arrives
with status 404, which link previews may report as broken.

The web application's tests run under Vitest; the contract's and the engine's run
under Jest.

## End-to-end tests

```sh
npx playwright install chromium

# The journeys, against the build in dist/, served as static files on a free port
npm run build:pages
npm run e2e

# The smoke test, against a published address
BASE_URL=https://chuatzeyee.github.io/orbit-360/ npm run e2e:smoke
```

The journeys walk a cycle from creation to the reviewee reading the report (with a
group of two withheld), the site settings, people and the organisation, a
questionnaire from draft to use, reload, reset and deep links, and Neue walked by
keyboard for a full report and for one with a group withheld. Each fails if any
request leaves the site or the console reports an error.

## The public-safety check

```sh
node tools/checks/public-safety.mjs . dist/apps/web/browser
```

It fails when the source or the build holds the address of a hosting account, an
e-mail address outside the reserved example domains, or a font or a picture that is
not on its allow-list.

## Licences

The project's own code carries no open-source licence at this stage (`package.json`
says `UNLICENSED`). The fonts, icons and libraries it carries keep their own licences,
which are listed in [NOTICE.md](NOTICE.md).
