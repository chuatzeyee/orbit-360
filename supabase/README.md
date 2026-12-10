# Orbit's database

Orbit's platform backend is SQL. Everything a browser can do is a function of
the schema `api`; the tables live in the schema `app`, which no browser role
can reach. This folder holds the migrations, the tests and the generated list
of functions the web client is built on.

```
supabase/
  migrations/   the schema, in order: 0001 to 0015 the foundations,
                0020 to 0031 the domain, 0040 to 0045 the results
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
After changing the engine's rule or a named case:
`node tools/db/emit-cases.mjs` rewrites `tools/db/cases`. A test fails when
either is stale.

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
