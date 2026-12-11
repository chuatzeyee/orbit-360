// Singapore only: the declaration a registration carries, the operator's
// contact without which nobody registers, and the country the gateway gives
// for a request. In the harness nothing writes that header, so each test
// sends it: what is tested is the rule, not the gateway.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql, withSettings } from './helpers/db.ts';
import { ok, refused, stopped, trail } from './helpers/expect.ts';
import { account } from './helpers/personas.ts';
import { call } from './helpers/rest.ts';
import { AGREEMENTS, declaration, declared, from, OFFICER } from './helpers/singapore.ts';
import { member, slug, suite, workspace } from './helpers/world.ts';

suite();

const workspaces = async () => (await one('select count(*) as n from app.workspaces')).n;
const register = (who: any, extra: Record<string, unknown> = {}, options = {}) =>
  call(who, 'create_workspace', { name: 'Declared', slug: slug('declared'), ...extra }, options);

describe('the declaration of a registration', () => {
  test('is recorded: the officer, the period, the versions, who accepted, when and from where', async () => {
    const founder = await account({ label: 'declarer' });
    const made = await ok(founder, 'create_workspace', {
      name: 'Declared Whole', slug: slug('whole'),
      declaration: declaration({ officer: { name: '  Head of People ', email: ' DPO@Whole.Example ', phone: '+65 6123 4567' }, retentionMonths: 12 }),
    }, from('SG'));
    const row = await one('select * from app.workspace_data_protection where workspace_id = $1', [made.id]);
    const me = await ok(founder, 'me', { ws: made.id });
    assert.deepEqual(
      [row.officer_name, row.officer_email, row.officer_phone, row.retention_months, row.declared_singapore,
        row.terms_version, row.dpa_version, row.accepted_by, row.accepted_country, row.edit_counter],
      ['Head of People', 'dpo@whole.example', '+65 6123 4567', 12, true, 'sg-2', 'sg-2', me.id, 'SG', 0],
    );
    assert.ok(Date.now() - new Date(row.accepted_at).getTime() < 60000);
    // The organisation's own trail says what was accepted with its first row.
    const [first] = await trail(made.id);
    assert.deepEqual([first.action, first.facts], ['WORKSPACE_CREATED', { terms: 'sg-2', dpa: 'sg-2', declaredSingapore: true, retentionMonths: 12 }]);
    // The platform's record: versions, the declaration, the country, a digest of who. No officer, no name.
    const record = await one(`select facts from app.audit_logs where workspace_id is null and action = 'WORKSPACE_CREATED' and entity_id = $1`, [made.id]);
    assert.deepEqual(Object.keys(record.facts).sort(), ['country', 'declaredSingapore', 'dpa', 'subHash', 'terms']);
    assert.deepEqual([record.facts.country, record.facts.terms, record.facts.dpa, record.facts.declaredSingapore], ['SG', 'sg-2', 'sg-2', true]);
    const text = JSON.stringify(record);
    assert.ok(!text.includes('Head of People') && !text.includes('whole.example') && !text.includes(founder.email));
  });

  test('the period is 24 months where none is chosen, and a telephone number is optional', async () => {
    const { retentionMonths, ...rest } = declared();
    const made = await ok(await account(), 'create_workspace', { name: 'No Period', slug: slug('no-period'), declaration: JSON.stringify(rest) });
    const row = await one('select retention_months, officer_phone, accepted_country from app.workspace_data_protection where workspace_id = $1', [made.id]);
    assert.deepEqual(row, { retention_months: 24, officer_phone: null, accepted_country: null });
  });

  test('each missing or wrong part is refused by its path, and nothing is registered', async () => {
    const who = await account({ label: 'undeclared' });
    const before_ = await workspaces();
    const without = (key: string) => {
      const { [key]: _, ...rest } = declared();
      return JSON.stringify(rest);
    };
    const cases: [unknown, string][] = [
      [null, 'declaration'],
      ['', 'declaration'],
      ['not json', 'declaration'],
      ['[]', 'declaration'],
      ['"sg-2"', 'declaration'],
      [declaration({ country: 'SG' }), 'declaration'],
      [declaration({ padding: 'x'.repeat(2000) }), 'declaration'],
      [without('inSingapore'), 'declaration.inSingapore'],
      [declaration({ inSingapore: false }), 'declaration.inSingapore'],
      [declaration({ inSingapore: 'true' }), 'declaration.inSingapore'],
      [declaration({ inSingapore: 1 }), 'declaration.inSingapore'],
      [without('terms'), 'declaration.terms'],
      [declaration({ terms: 'sg-0' }), 'declaration.terms'],
      [declaration({ terms: true }), 'declaration.terms'],
      [without('dpa'), 'declaration.dpa'],
      [declaration({ dpa: 'SG-2' }), 'declaration.dpa'],
      [without('officer'), 'declaration.officer'],
      [declaration({ officer: 'the founder' }), 'declaration.officer'],
      [declaration({ officer: { ...OFFICER, role: 'SUPER_ADMIN' } }), 'declaration.officer'],
      [declaration({ officer: { email: OFFICER.email } }), 'declaration.officer.name'],
      [declaration({ officer: { ...OFFICER, name: '   ' } }), 'declaration.officer.name'],
      [declaration({ officer: { ...OFFICER, name: 'x'.repeat(101) } }), 'declaration.officer.name'],
      [declaration({ officer: { ...OFFICER, name: 'Hidden​Name' } }), 'declaration.officer.name'],
      [declaration({ officer: { ...OFFICER, name: 'Two\nLines' } }), 'declaration.officer.name'],
      [declaration({ officer: { name: OFFICER.name } }), 'declaration.officer.email'],
      [declaration({ officer: { ...OFFICER, email: 'not an address' } }), 'declaration.officer.email'],
      [declaration({ officer: { ...OFFICER, email: `${'x'.repeat(250)}@a.sg` } }), 'declaration.officer.email'],
      [declaration({ officer: { ...OFFICER, phone: 'call me' } }), 'declaration.officer.phone'],
      [declaration({ officer: { ...OFFICER, phone: 61234567 } }), 'declaration.officer.phone'],
      [declaration({ retentionMonths: 18 }), 'declaration.retentionMonths'],
      [declaration({ retentionMonths: '24' }), 'declaration.retentionMonths'],
      [declaration({ retentionMonths: 0 }), 'declaration.retentionMonths'],
    ];
    for (const [value, path] of cases) {
      const details = await refused(who, 'create_workspace', { name: 'Undeclared', slug: slug('undeclared'), declaration: value }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path, JSON.stringify(value)?.slice(0, 80));
      assert.ok(!JSON.stringify(details).includes('x'.repeat(50)), 'the refusal does not repeat what was sent');
    }
    assert.equal(await workspaces(), before_);
    assert.equal((await ok(who, 'session')).memberships.length, 0);
  });

  test('stands after the name and the shape of the address and before every other refusal', async () => {
    const unverified = await account({ verified: false });
    const bad = { declaration: declaration({ inSingapore: false }) };
    assert.equal((await refused(unverified, 'create_workspace', { name: '', slug: 'Bad Shape', ...bad }, 'VALIDATION_FAILED')).fields[0].path, 'name');
    assert.deepEqual(await refused(unverified, 'create_workspace', { name: 'Ordered', slug: 'Bad Shape', ...bad }, 'SLUG_NOT_ALLOWED'), { reason: 'SHAPE' });
    assert.equal((await refused(unverified, 'create_workspace', { name: 'Ordered', slug: 'www', ...bad }, 'VALIDATION_FAILED')).fields[0].path, 'declaration.inSingapore');
    await withSettings({ operator_name: null, operator_email: null }, async () => {
      assert.deepEqual(await refused(unverified, 'create_workspace', { name: 'Ordered', slug: 'www' }, 'SERVICE_UNAVAILABLE'), { reason: 'NO_OPERATOR_CONTACT' });
    });
    await refused(unverified, 'create_workspace', { name: 'Ordered', slug: 'www' }, 'EMAIL_NOT_VERIFIED');
    // The country comes after every ceiling and before the address is looked up.
    await withSettings({ geo_mode: 'registration' }, async () => {
      const verified = await account();
      await withSettings({ listed_only: true }, () => refused(verified, 'create_workspace', { name: 'Ordered', slug: 'www' }, 'LISTED_ONLY', from('MY')));
      await refused(verified, 'create_workspace', { name: 'Ordered', slug: 'www' }, 'OUTSIDE_SINGAPORE', from('MY'));
      assert.deepEqual(await refused(verified, 'create_workspace', { name: 'Ordered', slug: 'www' }, 'SLUG_NOT_ALLOWED', from('SG')), { reason: 'RESERVED' });
    });
  });

  test('the two-argument function is gone, and the versions are those the catalogue names', async () => {
    const rows = await sql(`select pg_get_function_identity_arguments(p.oid) as args from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'api' and p.proname = 'create_workspace'`);
    assert.deepEqual(rows, [{ args: 'name text, slug text, declaration text' }]);
    const current = await sql('select kind, version from app.agreement_versions where is_current order by kind');
    assert.deepEqual(current, [{ kind: 'dpa', version: AGREEMENTS.dpa }, { kind: 'terms', version: AGREEMENTS.terms }]);
    assert.equal((await failure(`insert into app.agreement_versions (kind, version) values ('terms', 'sg-2')`))?.code, '23505', 'one current version of each');
  });
});

describe('the operator\'s contact', () => {
  test('until it is set nobody registers, and everyone is told why', async () => {
    const who = await account({ label: 'early' });
    const before_ = await workspaces();
    await withSettings({ operator_name: null, operator_email: null }, async () => {
      assert.deepEqual(await refused(who, 'create_workspace', { name: 'Too Early', slug: slug() }, 'SERVICE_UNAVAILABLE'), { reason: 'NO_OPERATOR_CONTACT' });
      const session = await ok(who, 'session');
      assert.deepEqual([session.canCreateWorkspace, session.cannotCreateReason], [false, 'NO_OPERATOR_CONTACT']);
      assert.equal((await call(null, 'platform_status', {}, { method: 'GET' })).body.operatorContact, null);
    });
    assert.equal(await workspaces(), before_);
    const session = await ok(who, 'session');
    assert.deepEqual([session.canCreateWorkspace, session.cannotCreateReason], [true, null]);
    assert.deepEqual((await call(null, 'platform_status', {}, { method: 'GET' })).body.operatorContact, { name: 'Orbit operator', email: 'operator@orbit.test' });
  });

  test('the migrations leave it unset, the country rule observing and use from abroad allowed', async () => {
    const settings = await one('select operator_name, operator_email, geo_mode, abroad_use, retention_swept_at from harness.pristine_settings');
    assert.deepEqual(settings, { operator_name: null, operator_email: null, geo_mode: 'observe', abroad_use: 'any', retention_swept_at: null });
  });

  test('set_operator_contact takes a name and an address together, tidies them, and records that it was set and not to what', async () => {
    const before_ = await one('select operator_name, operator_email from app.platform_settings');
    try {
      assert.match((await failure(`select app.set_operator_contact('Only a name', null)`))!.message, /or neither/);
      assert.equal((await failure(`select app.set_operator_contact('Name', 'not an address')`))?.code, '23514');
      await sql(`select app.set_operator_contact('  Privacy desk ', ' Privacy@Operator.Example ')`);
      assert.deepEqual(await one('select operator_name, operator_email from app.platform_settings'), { operator_name: 'Privacy desk', operator_email: 'privacy@operator.example' });
      const row = await one(`select facts from app.audit_logs where workspace_id is null and action = 'PLATFORM_OPERATOR_CONTACT_SET' order by at desc limit 1`);
      assert.deepEqual(row.facts, { set: true });
      await sql('select app.set_operator_contact(null, null)');
      assert.deepEqual(await one('select operator_name, operator_email from app.platform_settings'), { operator_name: null, operator_email: null });
    } finally {
      await sql('update app.platform_settings set operator_name = $1, operator_email = $2', [before_.operator_name, before_.operator_email]);
    }
  });
});

describe('the country of a request', () => {
  test('observing: nobody is refused, and each attempt to register is noted by country with no account', async () => {
    await sql('delete from app.geo_seen');
    for (const options of [from('MY'), from('us'), from('XX'), from('not a country'), {}]) {
      const answer = await register(await account(), {}, options);
      assert.equal(answer.status, 200, JSON.stringify(answer.body));
    }
    const seen = await sql('select country, calls, registrations from app.geo_seen order by country');
    assert.deepEqual(seen, [
      { country: '--', calls: 3, registrations: 3 },
      { country: 'MY', calls: 1, registrations: 1 },
      { country: 'US', calls: 1, registrations: 1 },
    ]);
    const columns = (await sql(`select column_name from information_schema.columns where table_schema = 'app' and table_name = 'geo_seen' order by 1`)).map((row) => row.column_name);
    assert.deepEqual(columns, ['calls', 'country', 'day', 'registrations'], 'a day, a country and two counts: nothing of anybody');
    const watch = (await one('select app.geo_watch() as w')).w;
    assert.deepEqual([watch.geoMode, watch.abroadUse, watch.days.length], ['observe', 'any', 3]);
  });

  test('set_geo and set_abroad_use take their two words each and nothing else', async () => {
    try {
      assert.match((await failure(`select app.set_geo('everywhere')`))!.message, /observe or registration/);
      assert.match((await failure(`select app.set_geo(null)`))!.message, /observe or registration/);
      assert.match((await failure(`select app.set_abroad_use('my')`))!.message, /any or sg/);
      await sql(`select app.set_geo('registration')`);
      // The stricter setting needs proof that the gate names Singapore at all (review-holds.test.ts).
      await sql(`insert into app.geo_seen (day, country, calls) values (app.today(), 'SG', 1) on conflict (day, country) do update set calls = app.geo_seen.calls + 1`);
      await sql(`select app.set_abroad_use('sg')`);
      assert.deepEqual(await one('select geo_mode, abroad_use from app.platform_settings'), { geo_mode: 'registration', abroad_use: 'sg' });
      assert.equal((await failure(`update app.platform_settings set geo_mode = 'off'`))?.code, '23514');
    } finally {
      await sql(`select app.set_geo('observe')`);
      await sql(`select app.set_abroad_use('any')`);
    }
  });

  test('registration mode: Singapore registers; another country, none, XX and T1 do not; a listed address abroad does', async () => {
    await withSettings({ geo_mode: 'registration' }, async () => {
      const before_ = await workspaces();
      for (const [country, code] of [['MY', 'OUTSIDE_SINGAPORE'], ['GB', 'OUTSIDE_SINGAPORE'], ['XX', 'COUNTRY_UNKNOWN'], ['T1', 'COUNTRY_UNKNOWN'], ['SGP', 'COUNTRY_UNKNOWN'], ['S', 'COUNTRY_UNKNOWN'], ['S1', 'COUNTRY_UNKNOWN'], ['SG, SG', 'COUNTRY_UNKNOWN'], ['SG;MY', 'COUNTRY_UNKNOWN']]) {
        const who = await account();
        const answer = await register(who, {}, from(country));
        assert.deepEqual([answer.status, answer.body.code], [403, code], country);
        const session = await ok(who, 'session', {}, from(country));
        assert.deepEqual([session.canCreateWorkspace, session.cannotCreateReason], [false, code]);
      }
      const none = await account();
      assert.equal((await register(none)).body.code, 'COUNTRY_UNKNOWN');
      assert.equal((await ok(none, 'session')).cannotCreateReason, 'COUNTRY_UNKNOWN');
      assert.equal(await workspaces(), before_, 'nothing was registered');

      for (const country of ['SG', 'sg', 'Sg']) {
        const who = await account();
        assert.equal((await ok(who, 'session', {}, from(country))).canCreateWorkspace, true);
        const answer = await register(who, {}, from(country));
        assert.equal(answer.status, 200, `${country}: ${JSON.stringify(answer.body)}`);
        assert.equal((await one('select accepted_country from app.workspace_data_protection where workspace_id = $1', [answer.body.id])).accepted_country, 'SG');
      }

      // An organisation in Singapore whose network leaves through another country: the operator lists its address.
      const listed = await account({ label: 'abroad-listed' });
      await sql('select app.allow_preview_address($1)', [listed.email]);
      const made = await register(listed, {}, from('MY'));
      assert.equal(made.status, 200, JSON.stringify(made.body));
      assert.equal((await one('select accepted_country from app.workspace_data_protection where workspace_id = $1', [made.body.id])).accepted_country, 'MY', 'and the country seen is recorded as it was');
    });
  });

  test('registration mode refuses registering only: a member abroad works as before', async () => {
    const A = await workspace('travels');
    const staff = await member(A, 'STAFF');
    await withSettings({ geo_mode: 'registration' }, async () => {
      for (const options of [from('MY'), from('XX'), {}]) {
        assert.equal((await ok(staff, 'me', { ws: A.id }, options)).id, staff.personId);
        await ok(A.owner, 'people', { ws: A.id }, options);
      }
    });
  });

  test('abroad_use sg: signed-in calls from outside stop at the gate, except those with which a person sees to their own data and leaves', async () => {
    const A = await workspace('home-only');
    const staff = await member(A, 'STAFF');
    const leaver = await member(A, 'STAFF');
    const goer = await member(A, 'STAFF');
    await withSettings({ abroad_use: 'sg' }, async () => {
      assert.equal((await ok(staff, 'me', { ws: A.id }, from('SG'))).id, staff.personId);
      assert.equal((await ok(staff, 'me', { ws: A.id }, from('sg'))).id, staff.personId);
      for (const [options, message] of [[from('MY'), 'OUTSIDE_SINGAPORE'], [from('XX'), 'COUNTRY_UNKNOWN'], [{}, 'COUNTRY_UNKNOWN']] as const) {
        for (const [who, name, args] of [
          [staff, 'me', { ws: A.id }], [staff, 'my_assignments', { ws: A.id }],
          [A.owner, 'people', { ws: A.id }], [A.owner, 'export_workspace', { ws: A.id }],
          [A.owner, 'data_requests', { ws: A.id }], [A.owner, 'save_data_protection', { ws: A.id, body: '{}', edit_counter: 0 }],
        ] as const) {
          const answer = await stopped(who, name, args, 403, options);
          assert.equal(answer.body.message, message, name);
          assert.equal(typeof answer.body.hint, 'string');
        }
      }

      // What stays open, from anywhere.
      const abroad = from('MY');
      assert.equal((await call(null, 'platform_status', {}, { method: 'GET', ...abroad })).status, 200);
      assert.equal((await call(staff, 'platform_status', {}, abroad)).status, 200);
      assert.equal((await ok(staff, 'session', {}, abroad)).memberships[0].id, A.id);
      assert.equal((await ok(staff, 'my_data', { ws: A.id }, abroad)).person.id, staff.personId);
      assert.deepEqual(await ok(leaver, 'leave_workspace', { ws: A.id }, abroad), { left: true });
      assert.deepEqual(await ok(goer, 'delete_my_account', {}, abroad), { deleted: true });
      // Registering is not among them.
      assert.equal((await stopped(await account(), 'create_workspace', { name: 'Abroad', slug: slug() }, 403, abroad)).body.message, 'OUTSIDE_SINGAPORE');
    });
    assert.equal((await ok(staff, 'me', { ws: A.id }, from('MY'))).id, staff.personId, 'and with the setting back, abroad works again');
  });

  test('request_country reads the one header and never raises', async () => {
    const read = async (headers: string | null) => {
      const client = await (await import('./helpers/db.ts')).pool.connect();
      try {
        await client.query('begin');
        if (headers !== null) {
          await client.query(`select set_config('request.headers', $1, true)`, [headers]);
        }
        const { rows } = await client.query('select app.request_country() as c');
        await client.query('rollback');
        return rows[0].c;
      } finally {
        client.release();
      }
    };
    assert.equal(await read(null), null);
    assert.equal(await read(''), null);
    assert.equal(await read('not json'), null);
    assert.equal(await read('[]'), null);
    assert.equal(await read('{"cf-ipcountry": "sg"}'), 'SG');
    assert.equal(await read('{"cf-ipcountry": ["SG"]}'), null);
    assert.equal(await read('{"cf-ipcountry": 65}'), null);
    assert.equal(await read('{"cf-ipcountry": " SG"}'), null);
    assert.equal(await read('{"CF-IPCountry": "SG"}'), null, 'the Data API lower-cases names; anything else is not the header');
    assert.equal(await read('{"x-forwarded-for": "8.8.8.8", "x-country": "SG", "x-vercel-ip-country": "SG"}'), null);
  });
});
