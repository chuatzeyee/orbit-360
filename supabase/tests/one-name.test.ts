// One name: what the site settings call the organisation is what the session,
// the invitations and the deletion's confirmation call it.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { one, sql } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused } from './helpers/expect.ts';
import { account } from './helpers/personas.ts';
import { invite, member, suite, workspace, type Workspace } from './helpers/world.ts';

suite();

const EMPTY = { type: 'doc', content: [] };
const save = (ws: Workspace, counter: number, change: Record<string, unknown> = {}) => ({
  ws: ws.id,
  body: JSON.stringify({
    companyName: ws.name, logo: null, copyrightLine: '', privacyPolicy: EMPTY, termsOfUse: EMPTY, ...change,
  }),
  edit_counter: counter,
});
const nameOf = async (ws: string) => (await one('select name from app.workspaces where id = $1', [ws])).name;

describe('the company name of the site settings is the name of the workspace', () => {
  test('a changed name changes everywhere at once, and the address stays', async () => {
    const A = await workspace('renamed');
    const pending = await invite(A);
    const invited = await account({ email: pending.email });
    const saved = await ok(A.owner, 'save_site_settings', save(A, 0, { companyName: '  Renamed Once  ' }));
    assert.equal(saved.companyName, 'Renamed Once');

    assert.equal(await nameOf(A.id), 'Renamed Once');
    assert.deepEqual((await ok(A.owner, 'session')).memberships, [
      { id: A.id, name: 'Renamed Once', slug: A.slug, role: 'SUPER_ADMIN', suspended: false, needsAgreement: false, notice: null },
    ]);
    const invitation = (await ok(invited, 'session')).invitations[0];
    assert.equal(invitation.workspaceName, 'Renamed Once');
    assert.equal(invitation.workspaceSlug, A.slug);
    assert.equal((await ok(invited, 'accept_invitation', { invitation_id: pending.id })).name, 'Renamed Once');
    assert.equal((await one('select slug from app.workspaces where id = $1', [A.id])).slug, A.slug);

    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'MEMBERSHIP_ACCEPTED');
    await assertCounted(A.id);
  });

  test('the name typed to delete the organisation is the new one', async () => {
    const A = await workspace('renamed-then-deleted');
    await ok(A.owner, 'save_site_settings', save(A, 0, { companyName: 'Second Name' }));
    await refused(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name }, 'VALIDATION_FAILED');
    assert.deepEqual(await ok(A.owner, 'delete_workspace', { ws: A.id, confirm_name: 'Second Name' }), { deleted: true });
  });

  test('a save that changes something else leaves the name; a refused save changes nothing', async () => {
    const A = await workspace('kept-name');
    const hr = await member(A, 'HR_ADMIN');
    await ok(A.owner, 'save_site_settings', save(A, 0, { copyrightLine: 'All rights reserved' }));
    assert.equal(await nameOf(A.id), A.name);
    for (const companyName of ['', 'x'.repeat(81), 'two\nlines']) {
      await refused(A.owner, 'save_site_settings', save(A, 1, { companyName }), 'VALIDATION_FAILED');
    }
    await refused(A.owner, 'save_site_settings', save(A, 0, { companyName: 'Stale' }), 'SITE_SETTINGS_STALE');
    await refused(hr, 'save_site_settings', save(A, 1, { companyName: 'Not Theirs' }), 'FORBIDDEN');
    assert.equal(await nameOf(A.id), A.name);
    // 80 characters is the bound of both.
    await ok(A.owner, 'save_site_settings', save(A, 1, { companyName: 'n'.repeat(80) }));
    assert.equal(await nameOf(A.id), 'n'.repeat(80));
  });

  test('two organisations may have one name; the address tells them apart', async () => {
    const A = await workspace('same-name-a');
    const B = await workspace('same-name-b');
    await ok(A.owner, 'save_site_settings', save(A, 0, { companyName: 'Common Name' }));
    await ok(B.owner, 'save_site_settings', save(B, 0, { companyName: 'Common Name' }));
    assert.equal(await nameOf(A.id), 'Common Name');
    assert.equal(await nameOf(B.id), 'Common Name');
    assert.notEqual(A.slug, B.slug);
  });

  test('a name cannot be used to change the address, nor a body to carry one', async () => {
    const A = await workspace('fixed-address');
    await ok(A.owner, 'save_site_settings', save(A, 0, { companyName: 'www' }));
    assert.equal((await one('select slug from app.workspaces where id = $1', [A.id])).slug, A.slug);
    const details = await refused(A.owner, 'save_site_settings', save(A, 1, { slug: 'another-address' }), 'VALIDATION_FAILED');
    assert.equal(details.fields[0].path, 'slug');
  });
});

describe('names that had drifted apart before the migration', () => {
  test('are made one: the name the people of the organisation see wins', async () => {
    const A = await workspace('drifted');
    const B = await workspace('not-drifted');
    // As it could be before: the settings renamed, the workspace not.
    await sql(
      `update app.workspace_settings set site = jsonb_set(site, '{companyName}', '"Drifted Apart"') where workspace_id = $1`,
      [A.id],
    );
    assert.equal(await nameOf(A.id), A.name);
    const migration = readFileSync(new URL('../migrations/0062_one_name.sql', import.meta.url), 'utf8');
    const statement = migration.slice(migration.indexOf('update app.workspaces w'), migration.indexOf('create or replace function'));
    assert.match(statement, /^update app\.workspaces w[^;]+;\s*$/);
    await sql(statement);
    assert.equal(await nameOf(A.id), 'Drifted Apart');
    assert.equal(await nameOf(B.id), B.name);
    // Left as it was for the tests that count bytes: the settings are what changed.
    await sql('select app.recount($1)', [A.id]);
  });
});
