// A stand-in for the Supabase Auth server, for the LOCAL harness only. It
// answers the three calls and the one navigation Orbit's web client makes,
// writes the same three tables the real server writes for a Google sign-in,
// and signs tokens with the local key of the harness.
//
//   node tools/db/auth-stub.mjs        listens on 127.0.0.1:3312
//
// "Signing in" needs no Google: /auth/v1/authorize?test_persona=<name> returns
// at once with a code for an invented account <name>@personas.orbit.test,
// whose Google subject is derived from the name. Append "-unverified" to a
// name for an account whose address Google has not verified. The hosted
// project has no such thing and never will.
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { connect, localEnv } from './local.mjs';

const env = localEnv();
const db = await connect();
const codes = new Map();

const b64 = (value) => Buffer.from(value).toString('base64url');

function tokenFor(user, sessionId) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(
    JSON.stringify({
      iss: `http://127.0.0.1:${env.stubPort}/auth/v1`,
      sub: user.id,
      aud: 'authenticated',
      exp: now + 3600,
      iat: now,
      email: user.email,
      phone: '',
      app_metadata: { provider: 'google', providers: ['google'] },
      user_metadata: user.identity,
      role: 'authenticated',
      aal: 'aal1',
      amr: [{ method: 'oauth', timestamp: now }],
      session_id: sessionId,
      is_anonymous: false,
    }),
  );
  const signature = createHmac('sha256', env.jwtSecret)
    .update(`${head}.${body}`)
    .digest('base64url');
  return { access: `${head}.${body}.${signature}`, expiresAt: now + 3600 };
}

/** The account of a persona, created on its first sign-in as the Auth server would. */
async function userOf(persona) {
  const email = `${persona}@personas.orbit.test`;
  const sub = BigInt(`0x${createHash('sha256').update(persona).digest('hex').slice(0, 16)}`)
    .toString()
    .padStart(21, '1');
  const identity = {
    iss: 'https://accounts.google.com',
    sub,
    email,
    email_verified: !persona.endsWith('-unverified'),
    name: persona.replace(/[-_.]+/g, ' ').replace(/^./, (first) => first.toUpperCase()),
    picture: '',
  };
  const known = await db.query(
    `select user_id from auth.identities where provider = 'google' and provider_id = $1`,
    [sub],
  );
  let id = known.rows[0]?.user_id;
  if (!id) {
    id = randomUUID();
    await db.query(
      `insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
       values ($1, $2, now(), $3)`,
      [id, email, JSON.stringify(identity)],
    );
    await db.query(
      `insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at)
       values ($1, $2, $3, 'google', now())`,
      [sub, id, JSON.stringify(identity)],
    );
  }
  return { id, email, identity };
}

async function issue(user, sessionId) {
  const refresh = randomBytes(9).toString('base64url');
  await db.query(
    `insert into auth.refresh_tokens (token, session_id, user_id) values ($1, $2, $3)`,
    [refresh, sessionId, user.id],
  );
  const token = tokenFor(user, sessionId);
  return {
    access_token: token.access,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: token.expiresAt,
    refresh_token: refresh,
    user: {
      id: user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email,
      app_metadata: { provider: 'google', providers: ['google'] },
      user_metadata: user.identity,
    },
  };
}

function send(response, status, body, headers = {}) {
  response.writeHead(status, {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    ...headers,
  });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

const refuse = (response, status, code, message) =>
  send(response, status, { code: status, error_code: code, msg: message });

async function bodyOf(request) {
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 10000) {
      break;
    }
  }
  try {
    return JSON.parse(text || '{}');
  } catch {
    return {};
  }
}

// Where a sign-in may return to: this machine only. Names under .localhost
// are the loopback address by definition, and stand for the organisations'
// subdomains (acme.orbit.localhost) when the journeys walk the subdomain form.
const LOCAL_ADDRESS = /^http:\/\/(([a-z0-9-]{1,63}\.){0,3}localhost|127\.0\.0\.1)(:\d+)?\//;

async function handle(request, response) {
  const url = new URL(request.url, `http://127.0.0.1:${env.stubPort}`);
  if (request.method === 'OPTIONS') {
    return send(response, 204);
  }
  if (url.pathname === '/auth/v1/health') {
    return send(response, 200, { name: 'orbit auth stub' });
  }

  if (request.method === 'GET' && url.pathname === '/auth/v1/authorize') {
    const persona = url.searchParams.get('test_persona') ?? '';
    const back = url.searchParams.get('redirect_to') ?? '';
    if (!/^[a-z0-9][a-z0-9._-]{1,40}$/.test(persona) || !LOCAL_ADDRESS.test(back)) {
      return refuse(response, 400, 'validation_failed', 'test_persona and a local redirect_to are needed');
    }
    const code = randomUUID();
    codes.set(code, { persona, challenge: url.searchParams.get('code_challenge') ?? '' });
    const target = new URL(back);
    target.searchParams.set('code', code);
    return send(response, 302, undefined, { location: target.toString() });
  }

  if (request.method === 'POST' && url.pathname === '/auth/v1/token') {
    const body = await bodyOf(request);
    const grant = url.searchParams.get('grant_type');
    if (grant === 'pkce') {
      const held = codes.get(body.auth_code);
      const challenge = createHash('sha256')
        .update(String(body.code_verifier ?? ''))
        .digest('base64url');
      if (!held || held.challenge !== challenge) {
        return refuse(response, 400, 'flow_state_not_found', 'invalid flow state, no valid flow state found');
      }
      codes.delete(body.auth_code);
      const user = await userOf(held.persona);
      const sessionId = randomUUID();
      await db.query(`insert into auth.sessions (id, user_id) values ($1, $2)`, [sessionId, user.id]);
      return send(response, 200, await issue(user, sessionId));
    }
    if (grant === 'refresh_token') {
      const found = await db.query(
        `update auth.refresh_tokens t set revoked = true
         from auth.identities i
         where t.token = $1 and not t.revoked and i.user_id = t.user_id
         returning t.session_id, t.user_id, i.identity_data`,
        [String(body.refresh_token ?? '')],
      );
      const row = found.rows[0];
      if (!row) {
        return refuse(response, 400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      }
      const user = { id: row.user_id, email: row.identity_data.email, identity: row.identity_data };
      return send(response, 200, await issue(user, row.session_id));
    }
    return refuse(response, 400, 'invalid_request', 'unsupported grant_type');
  }

  if (request.method === 'POST' && url.pathname === '/auth/v1/logout') {
    const token = (request.headers.authorization ?? '').replace(/^Bearer /, '');
    const [head, body, signature] = token.split('.');
    const expected = createHmac('sha256', env.jwtSecret)
      .update(`${head}.${body}`)
      .digest('base64url');
    if (!signature || signature !== expected) {
      return refuse(response, 401, 'bad_jwt', 'invalid JWT');
    }
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString());
    // The session row goes (and its refresh tokens with it). The access token
    // still verifies until it expires, exactly as on the hosted project.
    await db.query(`delete from auth.sessions where id = $1`, [claims.session_id]);
    return send(response, 204);
  }

  return refuse(response, 404, 'not_found', 'the stub answers authorize, token and logout only');
}

createServer((request, response) => {
  handle(request, response).catch((error) => {
    refuse(response, 500, 'unexpected_failure', String(error.message));
  });
}).listen(env.stubPort, '127.0.0.1', () => {
  console.log(`Orbit's auth stub listens on http://127.0.0.1:${env.stubPort}/auth/v1`);
});
