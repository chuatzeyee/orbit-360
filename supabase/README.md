# Orbit's database

Orbit's platform backend is SQL. Everything a browser can do is a function of
the schema `api`; the tables live in the schema `app`, which no browser role
can reach. This folder holds the migrations, the tests and the generated list
of functions the web client is built on.

```
supabase/
  migrations/   the schema, in order: 0001 to 0015 the foundations,
                0020 to 0031 the domain, 0040 to 0045 the results,
                0050 to 0054 the report designs, 0060 to 0063 registration
  tests/        node:test files that call the functions through the Data API
    attack/     the same, written as attacks: tenancy, identity, the gate,
                the tables, the budget, the answers, the anonymity wall, and
                the findings of an attack on the finished database
    load/       timings at the plan's ceilings and past them
    helpers/    people, workspaces, runs and the shared cases
  rpc.json      every function of api with its arguments (generated)
  config.jsonc  the settings of the hosted project
```

## Running the tests

Node 24 and Docker. From the root of the repository:

```
npm run db:up      start a local database and Data API, apply every migration
npm run db:test    reset, apply every migration, run every test
npm run db:down    stop and remove the containers
```

One file: `node --test --test-concurrency=1 supabase/tests/release.test.ts`.
The files share one database and run one after another. Nothing here touches
a hosted project. `tools/db/README.md` describes the local harness.

After changing a function: `node tools/db/emit-rpc.mjs` rewrites `rpc.json`.
After changing the engine's rule, a named case or how the engine reads a
design: `node tools/db/emit-cases.mjs` rewrites `tools/db/cases`. After
changing one of the two report templates the engine ships:
`node tools/db/emit-seed.mjs` rewrites the two generated seeds (`0024` and
`0053`). A test fails when any of the three is stale.

## Registering an organisation

Orbit is one service that many organisations use. Anyone whose address Google
has verified can register one (migrations 0060 to 0064), once the operator
has opened registration: the migrations leave it for listed addresses only
(`select app.set_listed_only(false)` opens it).

- `api.create_workspace(name, slug)` makes the organisation and its first
  super administrator, the caller. The slug is its address: 3 to 32 lower-case
  letters, digits and hyphens, a letter or digit at each end, never two hyphens
  together. A reserved word (`www`, `admin`, `api` and the like) is refused,
  and so is a slug another organisation has. So is a look-alike of either
  (`app.slug_skeleton`: hyphens dropped, `rn` for `m`, `vv` for `w`, `0` for
  `o`, `1` and `i` for `l`), a reserved word with a digit or two after it, and
  anything that reads as holding the name Orbit. The web client carries the
  same list and the same rule (`libs/contract`), and a test compares them. A
  slug is fixed at registration; a deleted organisation's slug is held until
  the operator frees it (`app.release_slug`), so that its old links cannot be
  taken over.
- The name of an organisation may hold no invisible character and none that
  turns the direction of the text (`app.plain_name`): it is shown on
  invitations to people who have never heard of it.
- `api.slug_available(slug)` tells a signed-in account whether an address is
  free. It says `SHAPE`, `RESERVED` or `TAKEN` and nothing of whoever holds it.
- The name of the organisation is the company name of its site settings. A
  super administrator changes it there and it changes everywhere; the address
  does not follow.
- `api.add_people(ws, body)` adds up to 50 people in one call, each with a
  role and, by address, a manager from the list or from the organisation. All
  of the list is added or none of it, and what is wrong is said row by row.
  Each person joins by signing in with the Google account of the address
  entered. An organisation may have several super administrators and is never
  left without one.

Nobody who is signed out can read anything of an organisation, its name
included: `anon` executes `platform_status` and nothing else.

What the free service allows is read from `platform_status().limits`: an
organisation has 50 people, 60 organisation units, 6 questionnaires, 8 runs
with 2 open at once, 40 reviewees and 400 assignments a run, and 8 MB of
counted data; an account registers 2 organisations, 3 in 30 days. The service
as a whole takes 80 organisations and 10 new ones a day, and stops taking new
ones when the database passes 350 MB. The day's ceiling counts the
organisations that still exist; an account's 30 days count every registration.
Registration is for listed addresses only (`app.set_listed_only`) until the
operator opens it.

What the operator watches once it is open: `select app.registration_watch()`
says how near the two ceilings are (`near` from 80%), which organisations only
their founder ever entered (`app.drop_idle_workspaces()` removes those older
than 30 days), which names several organisations share, and which
organisations three or more invited people declined. Nothing is suspended by
itself. Somebody who leaves an organisation (`api.leave_workspace`) is
deactivated there, so no invitation back is left.

## The anonymity wall

A 360 review asks people to say what they think of a colleague. Peers and
direct reports are promised that what they say is shown only together with
what others said. The wall is the part of the database that keeps that
promise. It has five parts.

### 1. The results are computed once, when a run closes

`api.close_cycle` ends a run and calls `app.compute_results`, the only code
that reads answers across reviewers (migration 0042). It reads submitted
reviews only: what was saved and never submitted is deleted at close. For each
reviewee and each reviewer group it decides, in SQL:

- **Self and manager** are identified groups. With a response they are shown
  and attributed to the person; with none they have no response. Two responses
  in one of them end the computation: they are never averaged.
- **Peers and direct reports** are anonymous groups. A group with fewer
  responses than its minimum is withheld whole. The minimum is the larger of
  the run's own (never under three) and that of the report template bound to
  the run.
- Inside a shown anonymous group, a question that fewer than the minimum
  answered is withheld by itself.
- Each group is worked out alone. No figure is ever made of two groups'
  answers, and numbers are never added across groups or across questions to
  reach the minimum.
- A response is a submitted review with at least one valid answer. A stored
  row that is not an answer to its question (a rating off the scale, a choice
  not on offer, a comment of white space) is counted as excluded and ignored.

### 2. What is withheld is never written

The outcome goes into two tables. `app.result_groups` has one row for each
reviewee and group: shown with its count, withheld, or without a response. A
withheld group's row holds no count, and the group has no cell. In
`app.result_cells` a withheld question is a marker: no count, no figure, no
comment. There is nothing to filter out later, because the number was not
stored.

Comments of an anonymous group are kept as one list for each question, in an
order that depends on the words alone (a hash of the run, the question and the
comment). It does not follow who was assigned first or who submitted first,
and computing again gives the same order, so two reads cannot be compared.

### 3. The tables refuse a wrong computation

The result tables carry CHECK constraints and triggers (migration 0040) that
hold whatever function writes to them. Among them: a shown anonymous group has
at least three responses and at least its recorded minimum; a withheld group
has no count; a withheld cell holds nothing; a released cell of an anonymous
group has at least three answers, at least its group's minimum and no more
than its group's count; an anonymous group never records a reviewer; a cell
needs a shown group; results exist only for a closed run and are never
updated, only replaced whole; the minimum of a run cannot change once it has
left draft. If the computation ever tried to store less than the rule demands,
the insert fails, the run is marked FAILED with a reason from a closed list,
and nothing is stored. `tests/results-checks.test.ts` writes each bad row past
every function and expects each refusal.

### 4. One door

Released cells leave through `api.report_cells(ws, cycle_id, ratee_id)` and,
for administrators, `api.cycle_export_rows` and `api.export_workspace`, which
return the same stored rows. `report_cells` decides access itself, from the
caller's token and membership, never from an argument:

- the reviewee, after an administrator has released the results;
- the manager recorded for the reviewee when the run closed, after release;
- HR and super administrators, once the results are computed.

Everyone else, including the reviewee before release, a later manager and
every reviewer, gets `REPORT_NOT_FOUND`, word for word what a run that does
not exist gets.

The reviewee and the manager are held to their **Google account**, not to the
person row alone. A person row can be unlinked, given another address and
accepted by a different account; a report holds what the earlier holder wrote
about themselves and what was said about them, so it does not pass on. Each
report records two Google subjects (`app.cycle_ratees`): the account that held
the reviewee when the run started, and the account that held the manager when
it closed. Where nobody held the person at that moment, the first account to
accept the person since is recorded. Once recorded, neither changes. The cost:
someone who loses their Google account loses the reports of earlier runs with
it, and an administrator must export them for that person.

### 5. The same answers as the engine

The rule was first written in TypeScript (`libs/engine`), where it has its own
tests. `tools/db/emit-cases.mjs` runs that engine over 69 named runs and 67
lists of ratings and writes what it answers to `tools/db/cases`. Then
`tests/results.cases.test.ts` loads each run into the database, closes it,
reads the door and compares cell for cell: groups of two, three and four at a
minimum of three, four, five and six at five, partial answers, self only, no
manager, a template that raises the minimum and one that does not. The SQL is
held to the engine by these cases, not by a proof.

## Report designs

A report template is a name, a draft and its published versions (migrations
0050 to 0054). Its definition is kept as the text the browser sent, byte for
byte, with the SHA-256 of those bytes beside it, in one of two schema
versions: 1, the earlier template definition, and 2, a design (data, theme,
motion, pages). Two templates are seeded from the engine's own values and
belong to no workspace: the standard report and the Reel. They are read by
every workspace and refuse every writer; a new run is bound to the Reel.

The rules of a design live in the engine, which checks a design in the
browser before it is saved and again whenever a stored one is read. SQL holds
the bounds only (`app.check_design`): at most 204,800 bytes, checked before
anything parses the text; at most 32 levels of nesting; schema version 1 or
2; for a design at most 40
pages and 300 blocks in all, every block of a known kind, every colour a hash
and six lower-case hexadecimal digits. A published version cannot be updated
or deleted, whoever tries.

**A design does not move the wall.** What `api.report_cells` returns for a
run is the stored, already withheld rows, whichever design is bound; the
design is delivered beside them as text, to be laid over the released report
in the browser. Two things only pass from a design into SQL, both lifted into
columns when it is published:

- its minimum (`data.minimums.figures`, none or 3 to 20), which can raise the
  minimum of a run and never lower it;
- whether it shows every released comment, which must be true. The results
  are computed and read without any filter a design could ask for, so a
  design that leaves a group's or a question's comments out, or sets a
  minimum of its own for comments, cannot be published: the database could
  not keep that promise, and a report must not make it. The table refuses
  such a row even if the function were wrong.

`tools/db/cases/designs.json` holds designs drawn by the engine's own
generator with what the engine reads of each; `tests/report-design-cases`
holds SQL to the same answers, and `tests/attack/designs.attack.test.ts`
tries to publish a design that hides comments, to lower a minimum, to change
what the door returns and to reach another workspace's templates.

A stored design is untrusted when it is read: it was written by an
administrator of the workspace and is shown to everyone who reads a report.
The browser checks it again and falls back to the standard report.

## What an operator of the database can and cannot see

This matters more than anything above, so plainly:

**The wall protects reviewers from the other users of a workspace. It does not
protect them from whoever runs the database.**

- **The raw answers stay stored.** `app.responses` keeps every submitted
  answer beside its assignment, and the assignment names the reviewer. Anyone
  with the database password, the service role key, the hosting provider's
  dashboard or a backup can read who said what. So can the hosting provider.
  Nothing is encrypted against the operator. Deleting a run deletes its
  answers; backups keep them for as long as backups are kept.
- **No function gives them out.** No function of `api` returns another
  person's answer, a withheld count or a withheld comment to anyone, whatever
  their role; the tests in `tests/attack/wall.attack.test.ts` try every
  reading function as every kind of person. The browser roles have no
  privilege on any table.
- **Administrators see who has submitted.** The completion pages, the list of
  assignments and the export of a workspace show an HR or super administrator
  which reviews are done, withheld groups included. So an administrator can
  count how many of a withheld group submitted, and knows who they are; the
  report itself stores no such count, and a reviewee, a manager and a reviewer
  cannot learn it. With a group of exactly the minimum, an administrator knows
  which three people the three comments came from, though not which of them
  wrote which.
- **Two runs can be compared.** Each result is under the minimum; the
  difference of two results is not. If the same person is reviewed in two runs
  whose anonymous groups differ by one reviewer, and the reviewers the runs
  share answer alike both times, the figures and comments of the larger group
  less those of the smaller are that one person's. Nothing can undo this once
  both results exist. `api.cycle_readiness` therefore warns before a run
  starts (`warnings.overlappingGroups`) when a reviewee is also in another
  run that has started and whose dates overlap, with a group that differs by
  at least one reviewer and by fewer than the minimum. It warns; it does not
  refuse. Runs whose dates do not overlap are not compared.
- **The storage figure does not follow what a withheld group wrote.**
  Administrators read how many bytes the workspace uses. The answers of a
  group count at their real size only where the report shows everything the
  group stored; otherwise each submitted review counts as a flat rate fixed by
  the questionnaire and the plan (`app.review_bytes`), so the figure before
  and after a close says who submitted, which administrators know, and
  nothing of how much they wrote. The same holds for the count of excluded
  answers, which is taken over shown groups only.
- **A member of a shown group knows their own answer.** In a group of three,
  one of the three can work out something about the other two from the
  average. A higher minimum is the remedy, and a template or a run can set
  one.
- **Words can identify their writer.** A comment is shown as it was written.
  The order says nothing; the style or the content may.
- **Self and manager are not anonymous** and are shown under the person's
  name.
- **A failed computation is recorded for the operator.** The message of an
  unexpected error goes to `app.faults`, which only the operator can read; the
  workspace sees a reference number only.

If you host Orbit for other people, you are that operator. Say so to them.

## What the gate cannot count

`gate.check` runs before every function, refuses a body over the function's
bound by its declared length, refuses a body sent in chunks (a declared length
beside chunks says nothing), and counts the call. Three kinds of request
escape the count, and the tests pin each
(`tests/attack/findings.attack.test.ts`):

- a call with an argument of the wrong type fails after the gate ran: its body
  was held to the bound, its count is undone with the failed transaction;
- a call the Data API turns away by itself (a body that is not JSON, an
  argument no function has) never reaches the database: nothing of Orbit
  bounds its size or counts it, and only what stands in front of the Data API
  does;
- a call cancelled by the time limit.

None of them enters a function. Against a determined sender the Data API is
not metered; the operator's tools are the ban, the block and the switches.

## Time

A close computes everything in one statement. Measured on a developer's
machine through the Data API, with the eight-second limit of the hosted role
in force: a run at the free plan's ceilings (40 reviewees, 8 reviewers each,
60 questions, 19,200 answers) closes in about half a second; a run of 300
reviewees with 8 reviewers each and 60 questions (144,000 answers) in three
and a half seconds on an idle machine and up to seven on a busy one. The
hosted database has not been timed. `tests/load/close-at-ceilings.test.ts`
repeats the measurement.
