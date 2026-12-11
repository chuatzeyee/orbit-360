// What open registration needs: a name that is what it looks like, a day's
// ceiling that counts the organisations that exist, and the operator's watch.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, loosen, one, sql, withSettings } from './helpers/db.ts';
import { ok, refused } from './helpers/expect.ts';
import { account } from './helpers/personas.ts';
import { invite, slug, suite, workspace } from './helpers/world.ts';

suite();

const EMPTY = { type: 'doc', content: [] };
const watch = async () => (await one('select app.registration_watch() as w')).w;

describe('the name of an organisation', () => {
  const HIDDEN: [string, string][] = [
    ['a right-to-left override', 'Orbit Security Team‮'], ['a zero-width space', 'Acme​Holdings'],
    ['a zero-width joiner', 'Acme‍Holdings'], ['a left-to-right mark', '‎Acme'],
    ['an isolate', 'Acme⁦Holdings⁩'], ['a soft hyphen', 'Ac­me'], ['a byte order mark', 'Acme﻿'],
    ['a word joiner', 'Acme⁠'], ['a Hangul filler', 'Acmeㅤ'], ['a tag character', 'Acme\u{e0041}'],
    ['a line separator', 'Acme Holdings'],
  ];
  const SEEN = ['Åsgård & Søn', 'شركة المدار', '北風貿易', 'Fen & Dale (North) Ltd.', 'Café “Röste” №5'];

  test('is refused at registration with a character that cannot be seen or that turns the text', async () => {
    const who = await account();
    for (const [label, name] of HIDDEN) {
      const details = await refused(who, 'create_workspace', { name, slug: slug() }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, 'name', label);
    }
    assert.deepEqual((await ok(who, 'session')).memberships, []);
  });

  test('and when a super administrator renames it', async () => {
    const A = await workspace('renamer');
    for (const [label, name] of HIDDEN) {
      const details = await refused(A.owner, 'save_site_settings', {
        ws: A.id, edit_counter: 0,
        body: JSON.stringify({ companyName: name, logo: null, copyrightLine: '', privacyPolicy: EMPTY, termsOfUse: EMPTY }),
      }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, 'companyName', label);
    }
    assert.equal((await ok(A.owner, 'session')).memberships[0].name, A.name);
  });

  test('is taken in any writing that can be seen', async () => {
    for (const name of SEEN) {
      assert.equal((await one('select app.plain_name($1) as plain', [name])).plain, true, name);
    }
    const who = await account();
    assert.equal((await ok(who, 'create_workspace', { name: SEEN[1], slug: slug() })).name, SEEN[1]);
  });
});

describe('the day\'s ceiling', () => {
  test('counts the organisations that exist: one deleted today gives its place back', async () => {
    const first = await workspace('day-one');
    const other = await account();
    try {
      const today = (await one(`select count(*)::int as n from app.workspaces where created_at > now() - interval '1 day'`)).n;
      await sql('update app.platform_settings set max_workspaces_per_day = $1', [today]);
      await refused(other, 'create_workspace', { name: 'Late', slug: slug() }, 'PLATFORM_FULL');
      assert.equal((await ok(other, 'session')).cannotCreateReason, 'PLATFORM_FULL');
      await ok(first.owner, 'delete_workspace', { ws: first.id, confirm_name: first.name });
      assert.equal((await ok(other, 'session')).canCreateWorkspace, true);
      await ok(other, 'create_workspace', { name: 'In Its Place', slug: slug() });
      await refused(await account(), 'create_workspace', { name: 'Late Again', slug: slug() }, 'PLATFORM_FULL');
    } finally {
      await loosen();
    }
  });

  test('the account\'s own 30 days still count what it deleted', async () => {
    const who = await account();
    try {
      await sql(`update app.plans set max_workspaces_created_30d = 2 where code = 'free'`);
      for (const name of ['Churn One', 'Churn Two']) {
        const made = await ok(who, 'create_workspace', { name, slug: slug() });
        await ok(who, 'delete_workspace', { ws: made.id, confirm_name: name });
      }
      const details = await refused(who, 'create_workspace', { name: 'Churn Three', slug: slug() }, 'QUOTA_EXCEEDED');
      assert.equal(details.limit, 'workspacesCreated30Days');
    } finally {
      await loosen();
    }
  });
});

describe('the operator\'s watch', () => {
  test('says how near the ceilings are, from 80%', async () => {
    await workspace('watched');
    try {
      const held = (await one('select count(*)::int as n from app.workspaces')).n;
      await sql('update app.platform_settings set max_workspaces = $1, max_workspaces_per_day = 1000000', [held * 2]);
      let seen = await watch();
      assert.deepEqual(seen.organisations, { held, most: held * 2, near: false });
      assert.equal(seen.registeredToday.near, false);
      await sql('update app.platform_settings set max_workspaces = $1', [Math.floor(held * 1.25)]);
      seen = await watch();
      assert.equal(seen.organisations.near, true);
      assert.equal(seen.full, false);
      assert.equal(seen.listedOnly, false);
      await sql('update app.platform_settings set max_workspaces_per_day = $1', [seen.registeredToday.held]);
      assert.equal((await watch()).registeredToday.near, true);
    } finally {
      await loosen();
    }
  });

  test('lists the names several organisations share, by address', async () => {
    const first = await account();
    const second = await account();
    const name = `Shared Name ${slug('n')}`;
    const a = await ok(first, 'create_workspace', { name, slug: slug('shared') });
    const b = await ok(second, 'create_workspace', { name: `  ${name.toUpperCase()}`.trim(), slug: slug('shared') });
    const groups: string[][] = (await watch()).sharedNames;
    assert.ok(groups.some((group) => group.includes(a.slug) && group.includes(b.slug)), JSON.stringify(groups));
    assert.ok(!JSON.stringify(groups).includes(name), 'addresses only');
  });

  test('lists an organisation three people have declined, and suspends nobody', async () => {
    const A = await workspace('unwanted');
    for (let n = 0; n < 3; n += 1) {
      const person = await invite(A);
      await ok(await account({ email: person.email }), 'decline_invitation', { invitation_id: person.id });
    }
    await invite(A);
    const row = (await watch()).declined.find((each: any) => each.slug === A.slug);
    assert.deepEqual(row, { slug: A.slug, declined: 3, waiting: 4 });
    await ok(A.owner, 'me', { ws: A.id });
    const B = await workspace('wanted');
    assert.equal((await watch()).declined.some((each: any) => each.slug === B.slug), false);
  });

  test('lists the organisations only their founder entered, and removes them when told to', async () => {
    const idle = await workspace('idle');
    const alive = await workspace('alive');
    const young = await workspace('young');
    await invite(alive);
    await sql(`update app.workspaces set created_at = now() - interval '31 days' where id = any($1)`, [[idle.id, alive.id]]);
    const listed = (await sql('select slug from app.idle_workspaces()')).map((row) => row.slug);
    assert.ok(listed.includes(idle.slug));
    assert.ok(!listed.includes(alive.slug) && !listed.includes(young.slug));
    assert.ok((await watch()).idle.includes(idle.slug));

    assert.match((await failure(`select app.drop_idle_workspaces(interval '1 day')`))!.message, /7 days or more/);
    const dropped = (await one('select app.drop_idle_workspaces() as n')).n;
    assert.ok(dropped >= 1);
    await refused(idle.owner, 'me', { ws: idle.id }, 'NOT_FOUND');
    await ok(alive.owner, 'me', { ws: alive.id });
    await ok(young.owner, 'me', { ws: young.id });
    assert.equal((await ok(await account(), 'slug_available', { slug: idle.slug })).reason, 'TAKEN');
    const row = await one(
      `select facts from app.audit_logs where workspace_id is null and action = 'WORKSPACE_DELETED' and entity_id = $1`, [idle.id],
    );
    assert.equal(row.facts.reason, 'IDLE');
  });
});

describe('as the migrations leave it', () => {
  test('registration is for listed addresses until the operator opens it', async () => {
    await withSettings({ listed_only: true }, async () => {
      const who = await account();
      await refused(who, 'create_workspace', { name: 'Too Early', slug: slug() }, 'LISTED_ONLY');
      assert.equal((await ok(who, 'session')).canCreateWorkspace, false);
    });
    assert.equal((await one(
      `select column_default from information_schema.columns
       where table_schema = 'app' and table_name = 'platform_settings' and column_name = 'listed_only'`,
    )).column_default, 'true');
  });
});
