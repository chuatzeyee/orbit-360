# Orbit 360

Orbit 360 is a demonstration edition of a 360-degree feedback product: people are
reviewed by themselves, their manager, their peers and their direct reports, and read
the results in a report that protects the anonymity of small groups.

Everything in this repository is for demonstration. Every person, organisation,
questionnaire and figure in it is invented. Nothing here is connected to a real
organisation or to a live system.

## Stage

This is the first stage: the web application, the contract it shares with a backend,
and the rules of the product as a pure library. **There is no backend yet.** A build
served as static files loads and shows the sign-in page, and nobody can sign in: every
call to the API fails, as it must. The next stage adds a demonstration backend that
runs in the browser on invented data.

## What is here

| Folder | What it holds |
| --- | --- |
| `apps/web` | The web application (Angular), in two themes and three looks |
| `libs/contract` | The wire types and closed sets the web application and a backend share |
| `libs/engine` | The rules as pure functions: definitions, assignment and cycle rules, results under the anonymity thresholds, report scoring and layout. It imports the contract and `zod`, and nothing else |
| `tools/icons` | Compiles the icons the application uses from the Lucide set |
| `tools/pages` | Finishes a build for a static host |
| `tools/checks` | The check of what may be published |

## Running it

Node.js 20.19 or later and npm are needed.

```sh
npm ci

# Lint, type-check and test the three projects
npx nx run-many -t lint typecheck test

# Serve the web application for development, at http://localhost:4200
npx nx serve web

# Build it for a project site served under /orbit-360/, then add 404.html and version.json
npx nx build web --base-href /orbit-360/
node tools/pages/finish-build.mjs
```

The build is in `dist/apps/web/browser`. Any static file server can serve it, under
the path given as the base address. A host that answers an unknown path with
`404.html` (as GitHub Pages does) opens deep links as well.

The web application's tests run under Vitest; the contract's and the engine's run
under Jest.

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
