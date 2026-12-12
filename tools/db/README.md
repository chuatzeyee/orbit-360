# The local database of Orbit's tests

Orbit's platform backend is SQL: migrations under `supabase/migrations`, run on
a hosted Supabase project. Nothing here touches that project. This folder
starts a database on your own machine that behaves like it where the tests
need it to, so that every function can be tested, and attacked, through the
same door a browser has.

## What runs

| Container | Image | Address | What it stands for |
| --- | --- | --- | --- |
| `orbit-db-pg` | `postgres:17-alpine` | `127.0.0.1:54329` | the database (same major version as hosted) |
| `orbit-db-rest` | `postgrest/postgrest:v13.0.7` | `127.0.0.1:3311` | the Data API: schema `api` only, the pre-request hook, the role time limits |

The data lives in memory and is gone when the containers stop. The ports can
be moved with `ORBIT_DB_PORT`, `ORBIT_REST_PORT` and `ORBIT_AUTH_STUB_PORT`.

There is no Auth server. `auth-stub.sql` creates the roles (`anon`,
`authenticated`, `service_role`, `authenticator`) and the few tables and
columns of the `auth` schema that Orbit's functions read: `auth.users`,
`auth.identities`, `auth.sessions`. Tests write a Google sign-in into those
tables directly and sign a token for it themselves.

## Commands

From the root of the repository (Node 24, Docker):

```
npm run db:up      start both containers and apply every migration
npm run db:test    reset the database, apply every migration, run every test
npm run db:down    stop and remove the containers
```

The first `db:up` runs `npm ci` in this folder (one dependency, `pg`) and
generates three local credentials into `tools/db/.local/harness.env`, which git
ignores: the password of the database, the password of the Data API's role and
the key tokens are signed with. They are random, they are yours alone, and
they open nothing but the containers above.

The scripts on their own:

| Script | What it does |
| --- | --- |
| `node tools/db/up.mjs` | starts the containers, waits, migrates |
| `node tools/db/migrate.mjs` | applies the migrations not yet applied |
| `node tools/db/migrate.mjs --reset` | drops `api`, `app` and `gate`, empties `auth`, applies everything |
| `node tools/db/emit-rpc.mjs` | writes `supabase/rpc.json` from the catalogue (`--check` only compares) |
| `node tools/db/emit-cases.mjs` | runs the engine (`libs/engine`) over the named anonymity cases of `tools/db/engine-cases` and writes what it answers to `tools/db/cases/*.json`, with `designs.json`: report designs drawn by the engine and what it reads of each (`--check` only compares) |
| `node tools/db/emit-seed.mjs` | writes the two generated seeds of the report templates, `0024` and `0053`, from the engine's values, and refuses if a checksum is not the engine's (`--check` only compares) |
| `node tools/db/auth-stub.mjs` | a stand-in for Google sign-in on `127.0.0.1:3312`, for the web journeys |
| `node tools/db/down.mjs` | stops and removes the containers |
| `node tools/coach/serve.mjs` | the coach's Edge Function under Node on `127.0.0.1:3313` (`npm run coach:serve`), against this database, with a stand-in for the model unless `ORBIT_COACH_KEY` is set |
| `node --test tools/coach/eval/scripted.test.mjs` | the scripted part of the coach's evaluation; needs no database and no key, and `db:test` ends with it |

One test file: `node --test --test-concurrency=1 supabase/tests/people.test.ts`.
The files share one database, so they run one after another, never side by
side.

## Signing in without Google

In a test, `account()` of `supabase/tests/helpers/personas.ts` makes an invented
Google account and returns a persona with a token; `workspace()`, `invite()`,
`member()` and `world()` of `helpers/world.ts` build workspaces and people
through the real functions. `mint()` of `helpers/tokens.ts` signs a token with
any claims, which is how the attack suite forges what a user could forge.

`workspace()` registers with a declaration that passes (`declaration()` of
`helpers/singapore.ts`), and `call()` adds it to a `create_workspace` that
names none. `loosen()` of `helpers/db.ts` names an operator contact, leaves the
country rule observing and keeps the retention sweep a day away, so that no
test deletes another's rows; `from('MY')` sends the header a gateway would.

For the web application, `auth-stub.mjs` answers the three addresses the
Supabase client calls (`/auth/v1/authorize`, `/auth/v1/token`,
`/auth/v1/logout`). Opening
`/auth/v1/authorize?provider=google&redirect_to=...&test_persona=ada` signs in
an invented account called `ada`. The address to return to must be on this
machine: `localhost`, `127.0.0.1` or a name under `.localhost` such as
`acme.orbit.localhost`, which stands for an organisation's subdomain. It
exists here only: the hosted project has
no stub, no test persona and no provider but Google.

## What the harness is not

- Not Supabase. There is no Auth server, no Storage, no Realtime and no
  GraphQL. A check of the hosted project's own surface belongs to the hosted
  step, not to these tests.
- Not a copy of the hosted network path. The hosted Data API sits behind a
  gateway with limits of its own; here PostgREST is called directly.
- Not durable. `fsync` is off and the data directory is memory.
