# Third-party notices

Orbit carries the work of others, listed here with the licence each is used under.
The full licence texts are in the files named, or in the package of each library.

## Fonts

Served from `apps/web/public/assets/fonts`.

| Font | Files | Licence | Licence text |
| --- | --- | --- | --- |
| Google Sans, copyright 2025 The Google Sans Project Authors | `google-sans-*.woff2` | SIL Open Font License 1.1 | `apps/web/public/assets/fonts/GoogleSans-LICENSE.txt` |
| Fraunces (variable, Latin), copyright 2020 The Fraunces Project Authors, from `@fontsource-variable/fraunces` 5.3.1 | `fraunces-latin-wght-normal.woff2` | SIL Open Font License 1.1 | `apps/web/public/assets/fonts/Fraunces-LICENSE.txt` |
| IBM Plex Sans, copyright 2017 IBM Corp., with Reserved Font Name "Plex" | `ibm-plex-sans-*.woff2` | SIL Open Font License 1.1 | `apps/web/public/assets/fonts/IBMPlexSans-LICENSE.txt` |
| Material Icons Outlined, Google | `compat/MaterialIconsOutlined.woff2` | Apache License 2.0 | `apps/web/public/assets/fonts/compat/MaterialIconsOutlined-LICENSE.txt` |

A published build may also carry Canela, a licensed display face, where whoever builds
it holds a licence and supplies the files (`ORBIT_FONTS_DIR`, see the README). Those
files are not part of this repository and are not covered by its licence.

## Icons

| Icons | Where | Licence | Licence text |
| --- | --- | --- | --- |
| Lucide (`lucide-static` 1.81.0), copyright Lucide Icons and Contributors; the icons named in `tools/icons/icons.manifest.json` are compiled into the application's icon sprite | `apps/web/src/app/shared/ui/icon` | ISC License | `apps/web/public/assets/icons/Lucide-LICENSE.txt` |

## Libraries in the built application

The build writes the licence text of each of these to `3rdpartylicenses.txt`.

| Library | Licence |
| --- | --- |
| Angular (`@angular/core`, `@angular/common`, `@angular/platform-browser`, `@angular/router`), Google LLC | MIT |
| Angular CDK (`@angular/cdk`), Google LLC | MIT |
| RxJS (`rxjs`) | Apache License 2.0 |
| tslib, Microsoft Corporation | 0BSD |

## Libraries of the engine

| Library | Licence |
| --- | --- |
| Zod (`zod`), Colin McDonnell | MIT |

## Tools

The libraries used only to build, lint and test (Nx, the Angular build tools,
TypeScript, ESLint, Jest, Vitest, jsdom, Playwright, Prettier and what they depend on)
are not part of what is served. Each keeps its own licence, in its package.
