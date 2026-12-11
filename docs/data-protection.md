# Data protection

Orbit is offered to organisations in Singapore. Orbit handles personal data in
accordance with the Personal Data Protection Act 2012 (PDPA). This guide sets out, for
each obligation of the PDPA, what Orbit does and what your organisation does.

**Data Protection Officer:** Chua Tze Yee, <chuatzeyee@outlook.com>

## Who is who

- **Your organisation** decides to run a review, who is reviewed and by whom, and what
  the results are used for. It is the organisation under the PDPA for that personal data
- **The operator** of Orbit processes the data on your behalf, as your data
  intermediary, under the data processing agreement accepted at registration. For
  sign-in accounts the operator is the organisation responsible
- **Supabase** hosts the database in its Singapore region, and keeps request logs in
  the European Union. Requests pass through Cloudflare. GitHub serves the static pages
  and receives no review data. Sign-in is by Google

## Consent

- **Orbit** adds nobody by itself. A person you invite joins only by signing in with
  Google and accepting the invitation, and can leave or delete their account themselves
- **Your organisation** decides the basis on which it collects feedback and obtains
  consent where the PDPA requires it, in particular for anyone who is not your employee
- **If somebody withdraws consent**, tell them what follows and stop, unless the PDPA
  lets you go on without consent. Take the person out of a draft cycle or deactivate
  them. Orbit has no function for a cycle that is running: that decision is yours

## Purpose and notification

- **Orbit** uses the data to run the reviews you set up, and for nothing else. It sends
  no personal data to an AI model
- **Orbit** shows a notice with the cycle's purpose, who reads what, how long it is
  kept and whom to ask. A reviewer sees it before the first answer is kept. A reviewee
  sees it when they next open Orbit after the cycle starts, which can be after
  colleagues have begun to answer, because Orbit sends no e-mail. The time each person
  saw it is recorded
- **Your organisation** states each cycle's purpose: development, appraisal, or both.
  It is fixed once the cycle starts, and the results are used for nothing else
- **Your organisation** tells its people before the cycle starts. Send the To reviewees
  message, or your own words

## Access and correction

- **Orbit** gives every member Download my data on the Data protection page: their
  entry, their own submitted answers, the released report about them, their requests
  and what each cycle is for, as a JSON file
- **Orbit** records each request for access or for a correction and shows it under
  Requests with a date 30 days on. Orbit sends no e-mail: look at Requests
- **Your organisation** answers as soon as reasonably possible. Where you cannot
  within 30 days, tell the person within those 30 days when you will. Say who read a
  report if asked: the download does not list that. Never reveal who gave an anonymous
  answer. An opinion given about a person is not altered by a correction
- **A refusal keeps the data.** While a request is open, and for 30 days after you
  refuse one in whole or in part, Orbit will not delete the cycles that person is in,
  at the end of the period or by hand, and will not delete the organisation. If the
  person takes the refusal to the Commission, the data must be kept until the review
  ends: tell the operator, because Orbit's hold ends by itself after 30 days

## Accuracy

- **Orbit** lets administrators correct a person's entry at any time, and computes
  results from the submitted answers when a cycle closes
- **Your organisation** keeps the entries about its people correct

## Protection

- **Orbit** lets no table be read from a browser, checks every call against the
  caller's account, and stores a group under its minimum already withheld
- **The operator and the database host can read stored answers.** The anonymity Orbit
  gives is towards the people of your organisation. Tell your reviewers so
- **Your organisation** keeps the administrator role to few people, and they keep
  their Google accounts safe

## Retention

- **Your organisation** chooses how long closed cycles are kept: 6, 12, 24 or 36 months
- **Orbit** deletes a closed cycle, with its answers and results, after the period it
  started with, which is what its notice told people. Choosing a shorter period later
  shortens it; choosing a longer one does not lengthen it
- **Orbit** deletes when the service is used, not on a schedule, so a deletion can fall
  some days after its date
- **Close your cycles.** One that is never closed is never deleted
- **Orbit makes no backups and cannot restore anything.** The database host keeps
  automated backups of its own, for a time it sets, which are not yours to call on.
  Export what you must keep

## Transfer

- **In Singapore:** the database and the sign-in records, in Supabase's Singapore region
- **Outside Singapore:** Supabase keeps technical logs of each request (network
  address, path, browser) in the European Union, and its support staff elsewhere can
  reach the project when the operator asks for help or during a security incident.
  Requests pass through Cloudflare's network. GitHub serves the static pages and sees
  each visitor's network address
- **Orbit** relies on Supabase's Data Processing Addendum for that handling, and tells
  you by a notice in the product before another party is added
- **Your organisation** accepts these locations with the data processing agreement

## Data breach notification

Your organisation:

1. The operator tells your officer, at the contact you gave, without undue delay and
   aims to do so within 24 hours of learning of it
2. Assess whether the breach is notifiable: whether it is likely to cause significant
   harm to the people affected, or is of a significant scale. Do this promptly, and
   normally within 30 days
3. Where it is notifiable, notify the Personal Data Protection Commission within 3
   calendar days of that assessment, and the people affected where the PDPA requires
4. Keep a record of what happened, what you assessed and what you did

The operator:

1. Stop the access: suspend the organisation or pause the service, and rotate any key
   that may have been exposed
2. Find which organisations are affected and what was reached
3. Read the officers' contacts of those organisations from the database, and write to
   each from your own e-mail, with what is known, within 24 hours. Orbit itself sends
   no e-mail
4. Put a notice on each affected organisation, which its administrators see when they
   next sign in
5. For sign-in accounts, assess the breach yourself and, where it is notifiable, notify
   the Commission within 3 calendar days of that assessment, and the people affected
6. Write again as more is learnt, and keep a record

## Accountability

- **Orbit** names its Data Protection Officer on the privacy page, and publishes its
  privacy policy, terms, data processing agreement and source code
- **Your organisation** appoints a data protection officer. Enter the name and the
  e-mail address at registration and keep them current in Organisation settings. Orbit
  shows the contact to your members. Making it available to the public is yours to do

## Operating a copy

- Publish your Data Protection Officer before anybody registers, in two places. In the
  database, in the SQL editor: `select app.set_operator_contact('<name>', '<e-mail>');`
  registration stays closed until it is set. And in `apps/web/public/platform.config.json`,
  as `"operatorContact": { "name": "...", "email": "..." }`, so that the privacy page
  names the officer even while the database cannot be reached (a free project pauses
  when nobody uses it). That file is public. This service runs
  `select app.set_operator_contact('Chua Tze Yee', 'chuatzeyee@outlook.com');`
- The country check is set the same way with `app.set_geo(...)`. It reads a header the
  network in front of the database adds, and is an estimate
- Make the privacy policy, the terms and the agreement in
  `apps/web/src/app/platform/legal/` your own. Each accepted text is held to a hash by
  a test, so a change of words needs a new version name, in
  `libs/contract/src/contract/agreements.ts` and in `app.agreement_versions`
- Deletion after the retention period runs when the service is used. Nothing is
  scheduled. `select app.retention_watch();` lists what is due, what a request holds,
  and the cycles nobody closed
- `select app.set_abroad_use('sg');` stops signed-in use from outside Singapore. It
  is refused until the gate has seen a request from `SG` in the last seven days, and
  it never stops an account on the operator's list or the calls a person uses for
  their own data
- Confirm with the host how long its backups are kept on your plan, and say so in the
  privacy policy
- Sign-in accounts that never join an organisation are kept until their holders delete
  them: you answer for them, and can remove them in the host's own console
