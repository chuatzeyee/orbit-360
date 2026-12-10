import type {
  DemoPeople,
  PublicConfiguration,
  SignedInPerson,
} from '@orbit360/contract';
import { createDemoBackend } from '../demo-backend';
import { memoryStorage } from '../storage';
import { NOW, PEOPLE, harness } from '../testing/harness';

describe('the session, in the demonstration', () => {
  it('says that sign-in is the demonstration’s own, to anyone', () => {
    const { status, data } =
      harness().get<PublicConfiguration>('/public-config');
    expect(status).toBe(200);
    expect(data).toEqual({
      signInProvider: 'DEMO',
      environment: 'demonstration',
      supportContact: null,
    });
  });

  it('refuses “who am I” as unauthenticated while nobody is signed in', () => {
    const { status, error } = harness().get('/users/me');
    expect(status).toBe(401);
    expect(error?.code).toBe('UNAUTHENTICATED');
  });

  it('lists the invented people to choose from, most privileged first and then by name, with no address', () => {
    const { data } = harness().get<DemoPeople>('/demo/people');
    expect(data.items).toHaveLength(14);
    expect(data.items.slice(0, 3).map((person) => person.role)).toEqual([
      'SUPER_ADMIN',
      'HR_ADMIN',
      'MANAGER',
    ]);
    const staff = data.items.filter((person) => person.role === 'STAFF');
    expect(staff.map((person) => person.displayName)).toEqual(
      [...staff.map((person) => person.displayName)].sort(),
    );
    expect(data.items[0]).toEqual({
      id: PEOPLE.morgan.id,
      displayName: 'Morgan Ellery',
      role: 'SUPER_ADMIN',
      jobTitle: 'Systems Administrator',
      division: 'PO',
    });
    expect(JSON.stringify(data)).not.toContain('@');
  });

  it('signs a chosen person in, and then answers “who am I” with them', () => {
    const demo = harness();
    const signedIn = demo.post<SignedInPerson>('/auth/sign-in', {
      userId: PEOPLE.kofi.id,
    });
    expect(signedIn.status).toBe(200);
    expect(signedIn.data).toEqual({
      id: PEOPLE.kofi.id,
      displayName: 'Kofi Mensah-Reid',
      username: 'kofi.mensah-reid',
      email: 'kofi.mensah-reid@orbit360.example',
      jobTitle: 'Senior Engineer',
      role: 'STAFF',
      passwordIsTemporary: false,
    });
    expect(demo.get('/users/me').data).toEqual(signedIn.data);
  });

  it('records a sign-in in the audit trail, with the person as its actor', () => {
    const demo = harness().as('priya');
    const [entry] = demo.backend.store.read().auditEntries.slice(-1);
    expect(entry).toMatchObject({
      action: 'SIGN_IN_SUCCEEDED',
      actorId: PEOPLE.priya.id,
      entityType: 'USER',
      entityId: PEOPLE.priya.id,
      createdAt: NOW.toISOString(),
    });
  });

  it('refuses a sign-in that names nobody, in the one way a sign-in is refused', () => {
    const demo = harness();
    const unknown = demo.post('/auth/sign-in', {
      userId: '99999999-0000-4000-8000-000000000001',
    });
    expect(unknown.status).toBe(401);
    expect(unknown.error?.code).toBe('SIGN_IN_FAILED');
    expect(demo.get('/users/me').status).toBe(401);
  });

  it.each([{}, { userId: 'kofi' }, null, { userId: 7 }])(
    'refuses a sign-in whose body is not a well-formed choice: %j',
    (body) => {
      const { status, error } = harness().post('/auth/sign-in', body);
      expect(status).toBe(400);
      expect(error?.code).toBe('VALIDATION_FAILED');
      expect(error?.details).toEqual({
        fields: [{ path: 'userId', message: expect.any(String) }],
      });
    },
  );

  it('does not sign in a person whose account is deactivated, and ends the session of one who is deactivated later', () => {
    const demo = harness().as('mei');
    demo.backend.store.apply((draft) => {
      draft.users = draft.users.map((user) =>
        user.id === PEOPLE.mei.id ? { ...user, isActive: false } : user,
      );
    });
    expect(demo.get('/users/me').error?.code).toBe('UNAUTHENTICATED');
    expect(
      demo.post('/auth/sign-in', { userId: PEOPLE.mei.id }).error?.code,
    ).toBe('SIGN_IN_FAILED');
    expect(
      demo.get<DemoPeople>('/demo/people').data.items.map(({ id }) => id),
    ).not.toContain(PEOPLE.mei.id);
  });

  it('signs out, after which a second sign-out finds nobody signed in', () => {
    const demo = harness().as('kofi');
    const out = demo.post('/auth/sign-out');
    expect(out.status).toBe(200);
    expect(out.data).toBeNull();
    expect(demo.get('/users/me').status).toBe(401);
    expect(demo.post('/auth/sign-out').error?.code).toBe('UNAUTHENTICATED');
  });

  it('keeps the person signed in across a reload of the page', () => {
    const storage = memoryStorage();
    const first = createDemoBackend({ storage, clock: () => NOW });
    first.answer({
      method: 'POST',
      path: '/auth/sign-in',
      query: new Map(),
      body: { userId: PEOPLE.ines.id },
    });
    const reloaded = createDemoBackend({ storage, clock: () => NOW });
    const answered = reloaded.answer({
      method: 'GET',
      path: '/users/me',
      query: new Map(),
      body: null,
    });
    expect(answered.status).toBe(200);
    expect((answered.body as { data: SignedInPerson }).data.id).toBe(
      PEOPLE.ines.id,
    );
  });

  it('puts everything back and signs out when the demonstration is reset', () => {
    const demo = harness().as('priya');
    demo.backend.store.apply((draft) => {
      draft.cycles = [];
    });
    demo.backend.store.memory.set('picture', 'bytes');
    const reset = demo.post('/demo/reset');
    expect(reset.status).toBe(200);
    expect(reset.data).toBeNull();
    const state = demo.backend.store.read();
    expect(state.cycles).toHaveLength(3);
    expect(state.session).toBeNull();
    expect(state.auditEntries).toHaveLength(0);
    expect(demo.backend.store.memory.size).toBe(0);
  });
});
