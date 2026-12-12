# Orbit's database

Orbit's platform backend is SQL. Everything a browser can do is a function of
the schema `api`; the tables live in the schema `app`, which no browser role
can reach. This folder holds the migrations, the tests and the generated list
of functions the web client is built on.

```
supabase/
  migrations/   the schema, in order: 0001 to 0015 the foundations,
                0020 to 0031 the domain, 0040 to 0045 the results,
                0050 to 0054 the report designs, 0060 to 0064 registration,
                0070 to 0075 Singapore and personal data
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

- `api.create_workspace(name, slug, declaration)` makes the organisation and
  its first super administrator, the caller. The declaration is described
  under "Singapore and personal data" below. The slug is its address: 3 to 32 lower-case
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

## Singapore and personal data

Orbit is offered to organisations in Singapore, and the hosted database is in
Singapore. Orbit handles personal data in accordance with the Personal Data
Protection Act 2012 (PDPA), and migrations 0070 to 0075 are how the database
does it. An organisation that runs reviews here is the organisation under the
PDPA for its data; the operator is its data intermediary. Each part below says
what the database does and what is the organisation's or the operator's to do.
The Data Protection Officer of the hosted service is Chua Tze Yee,
<chuatzeyee@outlook.com>.

**Registering.** `create_workspace` takes a declaration, the text of
`{inSingapore: true, terms, dpa, officer: {name, email, phone?},
retentionMonths?}`. It is refused unless it says the organisation is in
Singapore, names the current versions of the terms and of the data processing
agreement (`app.agreement_versions`, read from `platform_status().agreements`)
and names a data protection officer. What is recorded
(`app.workspace_data_protection`): the officer, the period, the two versions,
who accepted, when, and the country the request came from. The moment, the
person and the country are the server's; a declaration that states them is
refused. Nobody registers until the operator has named a Data Protection
Officer (`app.set_operator_contact`), which `platform_status` then shows.

**The country of a request.** `app.request_country()` reads the header
`cf-ipcountry` and nothing else. The migrations leave the rule observing
(`geo_mode = 'observe'`): every attempt to register and one other signed-in
call in fifty is counted by country and day in `app.geo_seen`, with no
account and no address, kept 90 days. `select app.set_geo('registration')`
makes registration refuse `OUTSIDE_SINGAPORE` or `COUNTRY_UNKNOWN`; an address
on the operator's list still passes. `select app.set_abroad_use('sg')` makes
the gate stop every signed-in call from outside, except those with which a
person reads the status, signs in, sees to their own data and leaves
(`platform_status`, `session`, `data_protection`, `my_notices`, `cycle_notice`,
`acknowledge_notice`, `request_data`, `my_data_requests`, `my_data`,
`leave_workspace`, `delete_my_account`), and except an account on the
operator's list. The setting is refused until `app.geo_seen` holds a request
from `SG` in the last seven days: with no country on a request it would stop
everybody.

What this is worth: locally nothing stands in front of the Data API, so the
header is whatever the client wrote, and a test says so. On the hosted project
a gateway is in front and is expected to write the header itself; that has not
been observed from inside the database. Until `select app.geo_watch()` shows
countries that look like the truth, leave the rule observing. The declaration
is the rule that holds everywhere; the country is a second check, and a
person in Singapore on a network that leaves elsewhere is what it gets wrong.

**An organisation from before.** One registered before these migrations keeps
what it has and reads as before. It adds no person and creates no run
(`AGREEMENT_REQUIRED`) until a super administrator accepts
(`api.accept_agreement`), and starts no run until an officer is named
(`api.save_data_protection`). The same happens to every organisation when the
operator makes a new version of either text current.

**Telling people.** A run has a purpose, `DEVELOPMENT`, `APPRAISAL` or `BOTH`,
said before it starts and fixed once it has. `api.cycle_notice` gives each
reviewer and reviewee the organisation, the purpose, which groups are
anonymous and at what minimum, the officer and the period.
`api.acknowledge_notice` records once that the caller saw it, and until then
none of their answers is stored: the functions refuse `NOTICE_NOT_SEEN` and so
does the table. Orbit records that the notice was shown and acknowledged.
The organisation chooses its basis, obtains consent where the PDPA requires
it, and tells its people itself before a run starts: Orbit sends no e-mail.

**Access and correction.** `api.my_data` gives a member a copy of what Orbit
holds about them in an organisation: their entry, the reviews their own Google
account wrote, the released reports about them exactly as they read them,
their requests and the purposes of their runs. It gives no word another
person wrote that the member could not already read; the anonymity wall is
not opened by a request. `api.request_data` records a request for access or
correction that the organisation answers outside Orbit; administrators see it
with the day an answer is due, 30 days on (`api.data_requests`), and close it
as done, partly done or refused with a reason (`api.close_data_request`).
Orbit keeps the record and counts the days. It does not answer the request,
judge a refusal or correct anything by itself.

**Retention.** Each organisation chooses 6, 12, 24 or 36 months (24 where it
says nothing). `app.retire_due(most)` deletes closed runs older than that with
their assignments, answers and results, deletes requests answered longer ago
than that, and empties the name and address of people deactivated for longer
than that, or invited 180 days ago and never joined, who are in no run and
have no request. A request that is open, or was refused or partly refused in
the last 30 days, holds the deletions of its organisation. Each deletion is a
row of the audit trail with no actor. The trail itself keeps the names it
recorded, and a run nobody closes is never deleted: `select
app.retention_watch()` lists those, what is due and what is held.

Nothing is scheduled. The sweep runs when anybody signs in or an
administrator opens the dashboard, at most once an hour, three runs at a time
(`app.sweep_if_due`), and not while Orbit is read-only. So a service nobody
uses deletes nothing until somebody comes or the operator runs `select
app.retire_due(50)`. `pg_cron` could call the same function on a schedule; it
is not used. The database makes no backups of its own. The host keeps
automated backups for a time it sets, and what is deleted here can remain in
those until they expire.

**Transfer.** The database and the sign-in records are in the host's
Singapore region. The host keeps the logs of each request (network address,
path, browser) in the European Union, and its support staff elsewhere can
reach the project. The data processing agreement lists every party and place,
and each organisation accepts them with it.

**The operator.** In the SQL editor: `app.set_operator_contact(name, email)`
before anything else (for the hosted service, `select
app.set_operator_contact('Chua Tze Yee', 'chuatzeyee@outlook.com');`); `app.geo_watch()`, then `app.set_geo` and
`app.set_abroad_use`; `app.retention_watch()` and `app.retire_due(most)`;
`app.breach_contacts(ws)` for the officer and super administrators of one
organisation or, with null, of all; `app.notify_workspace(ws, notice)` to put
a line before an organisation's administrators. Assessing an incident, and
telling the Commission and the people affected, is done by people: Orbit
gives the addresses and nothing more.

No function here calls a model or sends anything out of the database.

## The AI coach

A person reading their own released report may talk it through with an AI
model. It is the one place where Orbit sends anything to another company, so
it is off until five things are all true:

1. the operator has named a provider, stored the digest of the function's
   proof, recorded an evaluation that matches the provider, the model and the
   prompt, and switched the coach on (`app.coach_set_provider`,
   `app.coach_set_proof`, `app.coach_set_evaluated`, `app.coach_enable`);
2. the operator has allowed the organisation (`app.coach_allow`, or
   `app.coach_open_to_all`);
3. a super administrator of the organisation has switched it on and given a
   support contact (`api.save_coach_settings`);
4. a super administrator chose the coach for the run while it was a draft
   (`api.set_cycle_coach`, or `coach` in the body of `api.create_cycle`);
   once a run has started a trigger refuses any change, because its
   reviewers were told where their answers may be sent (`api.cycle_notice`,
   `api.my_assignment`). What they were told is written on the run
   (`app.cycles.coach_told`): if the operator later names another provider,
   other places or another sentence on what is kept, the coach is not
   offered for that run. A run that starts while the organisation's switch
   is off starts without the coach;
5. the caller is the reviewee of that run and the results are released.

The Edge Function is `supabase/functions/coach`. It holds no key of the
database: it reads the report with the caller's own token through
`api.my_report_cells`, which answers the reviewee and nobody else. Names are
replaced before anything is sent. The model answers in a fixed shape and
names comments and figures by a short code; the function draws the words and
the numbers from the report itself, checks the model's own sentences
(`check-reply.ts`) and throws away a reply that fails, asking once more.
Questions about who wrote what, about a withheld group and about working
back from counts are answered with fixed words and never reach the model
(`refusals.ts`). Those patterns and the checks on a reply read English, so
a question that is not English in Latin letters is answered with fixed
words too, and a reply that is not is thrown away (`english.ts`). Nothing of a conversation is stored or logged.

What is stored is counters, in unlogged tables no role of the Data API can
read: tokens and requests for the day, tokens for each organisation for the
day, and turns for each person under a digest salted for the day and deleted
with it. `api.coach_reserve` takes the worst case of a call out of every
ceiling in one transaction before the provider is called, and
`api.coach_settle` sets it once to what the provider counted, down or up;
both need the proof only the function holds. Groq says an account's limit
with every answer: one that is not the free plan's, or none, makes the
function settle with `not_free`, which switches the coach off for the whole
service. `app.coach_sweep` deletes the salts and per-person rows of earlier
days and old reservations; every call of the coach runs it, and so do
`session` and `admin_home`. `api.coach_meter` shows a super
administrator yesterday's use as a quarter of the ceiling, and nothing where
fewer than three people had a report released to them in the last 30 days.

Its settings on the hosted project are secrets named `ORBIT_COACH_PROVIDER`,
`ORBIT_COACH_MODEL`, `ORBIT_COACH_KEY`, `ORBIT_COACH_SIGNING`,
`ORBIT_COACH_PROOF` (and `ORBIT_COACH_ACCOUNT` for Cloudflare). With any of
them missing the function answers that the coach is off and calls nobody.

Tests: `supabase/tests/coach*.test.ts` and `attack/coach.attack.test.ts`
run the function's handler under Node against the local database with a
stand-in for the provider (`tools/coach/fake-provider.mjs`).
`tools/coach/eval` is the evaluation on invented reports: `npm run
coach:eval` runs the scripted part always and the live part only when
`ORBIT_COACH_KEY` is set. `npm run coach:serve` serves the function on
`127.0.0.1:3313` for the web app in development.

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
