// Before the platform tests: checks that the local harness answers, and
// lifts the limits that would get in the way of tests that are not about
// them (the rates, the preview list), exactly as the database's own tests do.
const rest = process.env.ORBIT_REST_URL ?? `http://127.0.0.1:${process.env.ORBIT_REST_PORT ?? 3311}`;
const auth = process.env.ORBIT_AUTH_URL ?? `http://127.0.0.1:${process.env.ORBIT_AUTH_STUB_PORT ?? 3312}`;

async function answers(address, init) {
  try {
    return (await fetch(address, init)).status === 200;
  } catch {
    return false;
  }
}

export default async function setup() {
  const up =
    (await answers(`${rest}/rpc/platform_status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })) && (await answers(`${auth}/auth/v1/health`));
  if (!up) {
    throw new Error(
      `The local harness does not answer at ${rest} and ${auth}. ` +
        'Start it with "npm run db:up" and "node tools/db/auth-stub.mjs".',
    );
  }
  const db = await import('../../supabase/tests/helpers/db.ts');
  await db.loosen();
  await db.closeDb();
}
