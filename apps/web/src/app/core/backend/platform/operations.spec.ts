import { REGISTRY } from '../registry';
import { NOBODY_SIGNED_IN } from '../platform-seam';
import { OPERATIONS } from './operations';
import { createPlatformBackend } from './platform-backend';
import { matchRoute } from './route-match';

const HIDDEN = [
  // Signing in is a navigation.
  'POST /auth/sign-in',
  // Several reviewees in one form.
  'GET /review-sessions/:reviewSessionId',
  'PATCH /review-sessions/:reviewSessionId/answers',
  'POST /review-sessions/:reviewSessionId/submit',
  'POST /review-sessions/:reviewSessionId/members/:assignmentId/submit',
  // Passwords.
  'POST /users/:userId/reset-password',
  'POST /users/:userId/unlock',
  // Pictures of a questionnaire.
  'GET /surveys/:surveyId/images',
  'POST /surveys/:surveyId/images',
  'PUT /surveys/:surveyId/images/order',
  'PUT /surveys/:surveyId/images/:imageId',
  'DELETE /surveys/:surveyId/images/:imageId',
  'GET /survey-images/:imageId/content',
].sort();

const never = (() => {
  throw new Error('Nothing may be sent.');
}) as unknown as typeof fetch;

const backend = () =>
  createPlatformBackend({
    config: { supabaseUrl: 'https://project.example.test', publishableKey: 'key', googleEnabled: true },
    auth: NOBODY_SIGNED_IN,
    fetch: never,
  });

const request = (method: string, path: string) => ({
  method,
  path,
  query: new Map<string, string[]>(),
  body: null,
});

describe('the operations of the platform', () => {
  it('names every route of the registry and no other: 63 built, 13 hidden', () => {
    const keys = Object.keys(OPERATIONS);
    expect(keys.sort()).toEqual(REGISTRY.map(({ route }) => route).sort());
    expect(keys).toHaveLength(76);
    const hidden = keys.filter((key) => OPERATIONS[key as keyof typeof OPERATIONS] === 'hidden');
    expect(hidden.sort()).toEqual(HIDDEN);
    expect(keys.length - hidden.length).toBe(63);
  });

  it('matches an address to its route, fixed text before an identifier', () => {
    expect(matchRoute('GET', '/users/overview').key).toBe('GET /users/overview');
    expect(matchRoute('GET', '/users/abc')).toEqual({
      key: 'GET /users/:userId',
      params: { userId: 'abc' },
    });
    expect(matchRoute('GET', '/survey-versions/on-offer').key).toBe(
      'GET /survey-versions/on-offer',
    );
    expect(() => matchRoute('GET', '/nowhere')).toThrow();
    expect(() => matchRoute('DELETE', '/users/abc')).toThrow();
  });

  it('answers a hidden route as not built, an unknown one as not found, a bad identifier as not valid, each without a call', async () => {
    const answered = async (method: string, path: string) =>
      (await backend().answer(request(method, path))).status;
    expect(await answered('POST', '/auth/sign-in')).toBe(501);
    // Nothing of a demonstration is a route here at all.
    expect(await answered('POST', '/demo/reset')).toBe(404);
    expect(await answered('GET', '/nowhere')).toBe(404);
    expect(await answered('GET', '/users/not-an-identifier')).toBe(400);
  });

  it('answers as nobody signed in where no workspace is chosen, without a call', async () => {
    const answered = await backend().answer(request('GET', '/users/me'));
    expect(answered.status).toBe(401);
    expect((answered.body as { error: { code: string } }).error.code).toBe('UNAUTHENTICATED');
  });

  it('answers the public configuration with no call: sign-in is by Google', async () => {
    const answered = await backend().answer(request('GET', '/public-config'));
    expect(answered.status).toBe(200);
    expect((answered.body as { data: unknown }).data).toMatchObject({ signInProvider: 'GOOGLE' });
  });
});
