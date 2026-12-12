import type {
  Page,
  PeopleDirectoryOverview,
  PersonDetail,
  PersonSummary,
  ReactivatePersonResult,
  TemporaryPasswordResult,
} from '@orbit360/contract';
import * as sample from '@orbit360/engine/sample';
import { PEOPLE, harness } from '../testing/harness';

const UNITS = sample.SAMPLE_ORG_UNITS;
const LEVELS = sample.SAMPLE_ORG_LEVELS;
type People = Page<PersonSummary>;
const NOBODY = '99999999-9999-4999-8999-999999999999';

const newPerson = {
  username: 'nadia.rowe',
  displayName: 'Nadia Rowe',
  email: 'nadia.rowe@orbit360.example',
  role: 'STAFF',
} as const;

describe('the people list', () => {
  it('is for administrators only', () => {
    expect(harness().get('/users').status).toBe(401);
    expect(harness().as('tomasz').get('/users').error?.code).toBe('FORBIDDEN');
    expect(harness().as('tomasz').get('/users/overview').status).toBe(403);
  });

  it('lists active people by display name, each with the entry beside their name and their manager', () => {
    const { data } = harness().as('priya').get<People>('/users?pageSize=5');
    expect(data).toMatchObject({ total: 14, page: 1, pageSize: 5 });
    const names = data.items.map(({ displayName }) => displayName);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const kofi = harness().as('priya').get<People>('/users?search=kofi').data
      .items[0];
    expect(kofi).toEqual({
      id: PEOPLE.kofi.id,
      displayName: PEOPLE.kofi.displayName,
      username: PEOPLE.kofi.username,
      unit: {
        id: UNITS.product.id,
        name: UNITS.product.name,
        code: UNITS.product.code,
        isActive: true,
        levelId: LEVELS.division.id,
      },
      isActive: true,
      email: PEOPLE.kofi.email,
      jobTitle: PEOPLE.kofi.jobTitle,
      role: 'STAFF',
      manager: expect.objectContaining({ id: PEOPLE.tomasz.id }),
    });
  });

  it('searches the name, the username and the address, and combines the filters', () => {
    const demo = harness().as('priya');
    const total = (query: string): number =>
      demo.get<People>(`/users?${query}`).data.total;
    expect(total('search=ORBIT360.example')).toBe(14);
    expect(total('search=tomasz')).toBe(1);
    expect(total('role=MANAGER')).toBe(3);
    // An entry narrows the list to everybody in it and below it.
    const inPeople = Object.values(sample.SAMPLE_PEOPLE).filter(({ unit }) =>
      ['people', 'peopleTeam', 'workplace'].includes(unit),
    ).length;
    expect(total(`unitId=${UNITS.people.id}`)).toBe(inPeople);
    expect(total(`unitId=${UNITS.design.id}`)).toBe(
      Object.values(sample.SAMPLE_PEOPLE).filter(({ unit }) => unit === 'design')
        .length,
    );
    expect(total(`managerId=${PEOPLE.tomasz.id}`)).toBe(4);
    expect(total(`managerId=${PEOPLE.tomasz.id}&role=MANAGER`)).toBe(0);
    expect(total('reportingLineNeedsAttention=true')).toBe(2);
    expect(total('reportingLineNeedsAttention=false')).toBe(12);
    expect(total('status=DEACTIVATED')).toBe(0);
    expect(total('status=ALL')).toBe(14);
  });

  it('sorts by username and by the entry beside the name, and pages', () => {
    const demo = harness().as('priya');
    const usernames = demo
      .get<People>('/users?sort=username&direction=desc&pageSize=3')
      .data.items.map(({ username }) => username);
    expect(usernames).toEqual([...usernames].sort().reverse());
    const units = demo
      .get<People>('/users?sort=unit&pageSize=100')
      .data.items.map(({ unit }) => unit?.name ?? '');
    expect(units).toEqual([...units].sort());
    expect(
      demo.get<People>('/users?page=3&pageSize=5').data.items,
    ).toHaveLength(4);
  });

  it.each([
    ['status=GONE', 'status'],
    ['role=BOSS', 'role'],
    ['unitId=7', 'unitId'],
    ['divisionId=7', 'divisionId'],
    ['sort=email', 'sort'],
    ['direction=desc', 'direction'],
    ['department=x', 'department'],
  ])('refuses the query %s, naming the parameter', (query, parameter) => {
    const { status, error } = harness().as('priya').get(`/users?${query}`);
    expect(status).toBe(400);
    expect(error?.details).toEqual({
      fields: [{ path: parameter, message: expect.any(String) }],
    });
  });

  it('tells the pages about the directory as a whole, for the reader', () => {
    const demo = harness().as('priya');
    demo.post(`/users/${PEOPLE.kofi.id}/deactivate`);
    expect(demo.get<PeopleDirectoryOverview>('/users/overview').data).toEqual({
      totalCount: 14,
      deactivatedCount: 1,
      // The whole list, each entry followed by what is inside it.
      units: ['PO', 'FIN', 'HRT', 'PE', 'CAP', 'DSN', 'QA', 'PLT', 'REL'].map(
        (code) => expect.objectContaining({ code }),
      ),
      creatableRoles: ['MANAGER', 'STAFF'],
    });
    expect(
      harness().as('morgan').get<PeopleDirectoryOverview>('/users/overview')
        .data.creatableRoles,
    ).toHaveLength(4);
  });
});

describe('one person', () => {
  it('is read in full, with their place, their reports and what the reader may do', () => {
    const { data } = harness()
      .as('priya')
      .get<PersonDetail>(`/users/${PEOPLE.tomasz.id}`);
    expect(data).toMatchObject({
      id: PEOPLE.tomasz.id,
      role: 'MANAGER',
      manager: { id: PEOPLE.helena.id },
      directReportCount: 4,
      isLocked: false,
      passwordIsTemporary: false,
      allowedActions: {
        canChangeDetails: true,
        assignableRoles: ['STAFF'],
        canDeactivate: true,
        canReactivate: false,
        canResetPassword: false,
        canUnlock: false,
      },
    });
    expect(data.directReports.map(({ displayName }) => displayName)).toEqual(
      [...data.directReports.map(({ displayName }) => displayName)].sort(),
    );
    expect(data.updatedAt).toEqual(expect.any(String));
  });

  it('shows an HR administrator nothing to do to a super administrator, or to themselves beyond details', () => {
    const demo = harness().as('priya');
    expect(
      demo.get<PersonDetail>(`/users/${PEOPLE.morgan.id}`).data.allowedActions,
    ).toMatchObject({ canChangeDetails: false, assignableRoles: [] });
    expect(
      demo.get<PersonDetail>(`/users/${PEOPLE.priya.id}`).data.allowedActions,
    ).toMatchObject({ canDeactivate: false, assignableRoles: [] });
  });

  it('answers NOT_FOUND for nobody and refuses a malformed identifier', () => {
    const demo = harness().as('priya');
    expect(demo.get(`/users/${NOBODY}`).error?.code).toBe('NOT_FOUND');
    expect(demo.get('/users/kofi').status).toBe(400);
  });
});

describe('adding a person', () => {
  it('creates an active person and issues no password, because the demonstration has none', () => {
    const demo = harness().as('priya');
    const { status, data } = demo.post<TemporaryPasswordResult>('/users', {
      ...newPerson,
      unitId: UNITS.design.id,
      jobTitle: 'Designer',
      managerId: PEOPLE.ines.id,
    });
    expect(status).toBe(200);
    expect(data.temporaryPassword).toBe('');
    expect(data.person).toMatchObject({
      username: 'nadia.rowe',
      isActive: true,
      // The entry beside the name is the one above them at the level chosen.
      unit: { code: 'PE' },
      place: [{ code: 'PE' }, { code: 'CAP' }, { code: 'DSN' }],
      manager: { id: PEOPLE.ines.id },
      passwordIsTemporary: false,
    });
    expect(demo.get<People>('/users').data.total).toBe(15);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'USER_CREATED',
      entityId: data.person.id,
      actorId: PEOPLE.priya.id,
    });
    // The new person can sign in at once.
    expect(demo.post('/auth/sign-in', { userId: data.person.id }).status).toBe(
      200,
    );
  });

  it('refuses a role the actor may not give', () => {
    const demo = harness().as('priya');
    expect(
      demo.post('/users', { ...newPerson, role: 'HR_ADMIN' }).error?.code,
    ).toBe('ACCOUNT_NOT_MANAGEABLE');
    expect(
      harness()
        .as('morgan')
        .post('/users', { ...newPerson, role: 'HR_ADMIN' }).status,
    ).toBe(200);
  });

  it('refuses a username or an address already in use, in any letter case', () => {
    const demo = harness().as('priya');
    expect(
      demo.post('/users', {
        ...newPerson,
        username: PEOPLE.kofi.username.toUpperCase(),
      }).error?.code,
    ).toBe('USERNAME_TAKEN');
    const taken = demo.post('/users', {
      ...newPerson,
      email: PEOPLE.kofi.email.toUpperCase(),
    });
    expect(taken.status).toBe(409);
    expect(taken.error).toMatchObject({
      code: 'PERSON_EMAIL_TAKEN',
      details: { field: 'email' },
    });
  });

  it.each([
    [{ username: 'a b' }, 'username'],
    [{ displayName: ' Nadia' }, 'displayName'],
    [{ email: 'nadia' }, 'email'],
    [{ role: 'BOSS' }, 'role'],
    [{ jobTitle: 'x'.repeat(101) }, 'jobTitle'],
    [{ managerId: 'tomasz' }, 'managerId'],
    [{ password: 'secret' }, 'password'],
    [{ managerId: NOBODY }, 'managerId'],
  ])('refuses the body with %o, naming the field', (part, field) => {
    const { status, error } = harness()
      .as('priya')
      .post('/users', { ...newPerson, ...part });
    expect(status).toBe(400);
    expect(error?.details).toEqual({
      fields: [{ path: field, message: expect.any(String) }],
    });
  });

  it('refuses a deactivated manager, and a place that is retired or not of the list', () => {
    const demo = harness().as('priya');
    demo.post(`/users/${PEOPLE.kofi.id}/deactivate`);
    expect(
      demo.post('/users', { ...newPerson, managerId: PEOPLE.kofi.id }).error,
    ).toMatchObject({
      code: 'PERSON_MANAGER_NOT_ACTIVE',
      details: { field: 'managerId' },
    });
    demo.patch(`/organisation/units/${UNITS.design.id}`, {
      name: UNITS.design.name,
      code: UNITS.design.code,
      isActive: false,
    });
    const misplaced = demo.post('/users', {
      ...newPerson,
      unitId: UNITS.design.id,
    });
    expect(misplaced.status).toBe(422);
    expect(misplaced.error).toMatchObject({
      code: 'PERSON_ORG_NOT_VALID',
      message: 'That Team is retired.',
      details: { field: 'unitId' },
    });
    expect(
      demo.post('/users', { ...newPerson, unitId: NOBODY }).error?.code,
    ).toBe('PERSON_ORG_NOT_VALID');
    expect(demo.get<People>('/users?status=ALL').data.total).toBe(14);
  });
});

describe('changing a person', () => {
  const read = (demo: ReturnType<typeof harness>, id: string): PersonDetail =>
    demo.get<PersonDetail>(`/users/${id}`).data;

  it('changes only what is sent, moves the token and records what changed', () => {
    const demo = harness().as('priya');
    const before = read(demo, PEOPLE.kofi.id);
    const { status, data } = demo.patch<PersonDetail>(
      `/users/${PEOPLE.kofi.id}`,
      {
        expectedUpdatedAt: before.updatedAt,
        displayName: '  Kofi A. Mensah ',
        jobTitle: null,
        managerId: PEOPLE.ines.id,
      },
    );
    expect(status).toBe(200);
    expect(data).toMatchObject({
      displayName: 'Kofi A. Mensah',
      jobTitle: null,
      email: before.email,
      manager: { id: PEOPLE.ines.id },
    });
    expect(data.updatedAt > before.updatedAt).toBe(true);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'USER_CHANGED',
      entityId: PEOPLE.kofi.id,
      facts: { managerAfter: PEOPLE.ines.username },
    });
  });

  it('writes nothing and records nothing where nothing differs', () => {
    const demo = harness().as('priya');
    const before = read(demo, PEOPLE.kofi.id);
    const entries = demo.backend.store.read().auditEntries.length;
    const { data } = demo.patch<PersonDetail>(`/users/${PEOPLE.kofi.id}`, {
      expectedUpdatedAt: before.updatedAt,
      displayName: before.displayName,
    });
    expect(data.updatedAt).toBe(before.updatedAt);
    expect(demo.backend.store.read().auditEntries).toHaveLength(entries);
  });

  it('refuses a save made from a copy that has since changed', () => {
    const demo = harness().as('priya');
    const before = read(demo, PEOPLE.kofi.id);
    demo.patch(`/users/${PEOPLE.kofi.id}`, {
      expectedUpdatedAt: before.updatedAt,
      jobTitle: 'Engineer II',
    });
    const stale = demo.patch(`/users/${PEOPLE.kofi.id}`, {
      expectedUpdatedAt: before.updatedAt,
      jobTitle: 'Engineer III',
    });
    expect(stale.status).toBe(409);
    expect(stale.error?.code).toBe('PERSON_CHANGED');
  });

  it('refuses the actor before it says anything of the values', () => {
    const demo = harness().as('priya');
    const morgan = read(demo, PEOPLE.morgan.id);
    expect(
      demo.patch(`/users/${PEOPLE.morgan.id}`, {
        expectedUpdatedAt: '2020-01-01T00:00:00.000Z',
        email: PEOPLE.kofi.email,
      }).error?.code,
    ).toBe('ACCOUNT_NOT_MANAGEABLE');
    expect(read(demo, PEOPLE.morgan.id)).toEqual(morgan);
  });

  it('refuses a manager who would close a loop, with the chain', () => {
    const demo = harness().as('priya');
    const helena = read(demo, PEOPLE.helena.id);
    const loop = demo.patch(`/users/${PEOPLE.helena.id}`, {
      expectedUpdatedAt: helena.updatedAt,
      managerId: PEOPLE.kofi.id,
    });
    expect(loop.error).toMatchObject({
      code: 'PERSON_MANAGER_LOOP',
      details: {
        chain: [
          PEOPLE.kofi.displayName,
          PEOPLE.tomasz.displayName,
          PEOPLE.helena.displayName,
        ],
      },
    });
    const self = demo.patch(`/users/${PEOPLE.helena.id}`, {
      expectedUpdatedAt: helena.updatedAt,
      managerId: PEOPLE.helena.id,
    });
    expect(self.error?.details).toEqual({ chain: [PEOPLE.helena.displayName] });
  });

  it('gives one entry at any level, clears it, and keeps a retired one only where it is held', () => {
    const demo = harness().as('priya');
    const kofi = read(demo, PEOPLE.kofi.id);
    const moved = demo.patch<PersonDetail>(`/users/${PEOPLE.kofi.id}`, {
      expectedUpdatedAt: kofi.updatedAt,
      unitId: UNITS.peopleTeam.id,
    });
    expect(moved.data).toMatchObject({
      unit: { code: 'PO' },
      place: [{ code: 'PO' }, { code: 'HRT' }],
    });
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'USER_CHANGED',
      facts: { unitAfter: 'People Team (HRT)' },
    });
    // Retired while held: it stays, and a save that keeps it is no change.
    demo.patch(`/organisation/units/${UNITS.peopleTeam.id}`, {
      name: UNITS.peopleTeam.name,
      code: UNITS.peopleTeam.code,
      isActive: false,
    });
    expect(
      demo.patch(`/users/${PEOPLE.kofi.id}`, {
        expectedUpdatedAt: moved.data.updatedAt,
        unitId: UNITS.peopleTeam.id,
      }).status,
    ).toBe(200);
    const cleared = demo.patch<PersonDetail>(`/users/${PEOPLE.kofi.id}`, {
      expectedUpdatedAt: moved.data.updatedAt,
      unitId: null,
    });
    expect(cleared.data).toMatchObject({ unit: null, place: [] });
    const wrong = demo.patch(`/users/${PEOPLE.kofi.id}`, {
      expectedUpdatedAt: cleared.data.updatedAt,
      unitId: UNITS.peopleTeam.id,
    });
    expect(wrong.error).toMatchObject({
      code: 'PERSON_ORG_NOT_VALID',
      details: { field: 'unitId' },
    });
  });

  it.each([
    [{ username: 'other' }, 'username'],
    [{ displayName: '   ' }, 'displayName'],
    [{ displayName: null }, 'displayName'],
    [{ email: 'no' }, 'email'],
    [{ jobTitle: 'a\nb' }, 'jobTitle'],
    [{ expectedUpdatedAt: 'yesterday' }, 'expectedUpdatedAt'],
  ])('refuses the body with %o, naming the field', (part, field) => {
    const demo = harness().as('priya');
    const kofi = read(demo, PEOPLE.kofi.id);
    const { status, error } = demo.patch(`/users/${PEOPLE.kofi.id}`, {
      expectedUpdatedAt: kofi.updatedAt,
      ...part,
    });
    expect(status).toBe(400);
    expect(error?.details).toEqual({
      fields: [{ path: field, message: expect.any(String) }],
    });
  });

  it('refuses an address that belongs to another person', () => {
    const demo = harness().as('priya');
    const kofi = read(demo, PEOPLE.kofi.id);
    expect(
      demo.patch(`/users/${PEOPLE.kofi.id}`, {
        expectedUpdatedAt: kofi.updatedAt,
        email: PEOPLE.mei.email,
      }).error?.code,
    ).toBe('PERSON_EMAIL_TAKEN');
  });
});

describe('roles and the active state', () => {
  it('changes a role under the rule of who may manage whom', () => {
    const demo = harness().as('priya');
    const promoted = demo.put<PersonDetail>(`/users/${PEOPLE.kofi.id}/role`, {
      role: 'MANAGER',
    });
    expect(promoted.data.role).toBe('MANAGER');
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'ROLE_CHANGED',
      facts: { roleBefore: 'STAFF', roleAfter: 'MANAGER' },
    });
    expect(
      demo.put(`/users/${PEOPLE.kofi.id}/role`, { role: 'HR_ADMIN' }).error
        ?.code,
    ).toBe('ACCOUNT_NOT_MANAGEABLE');
    expect(
      demo.put(`/users/${PEOPLE.priya.id}/role`, { role: 'STAFF' }).error?.code,
    ).toBe('OWN_ACCOUNT');
    expect(
      demo.put(`/users/${PEOPLE.kofi.id}/role`, { role: 'BOSS' }).status,
    ).toBe(400);
  });

  it('deactivates and reactivates, changing nothing the second time', () => {
    const demo = harness().as('priya');
    const off = demo.post<PersonDetail>(`/users/${PEOPLE.kofi.id}/deactivate`);
    expect(off.data).toMatchObject({
      isActive: false,
      allowedActions: { canDeactivate: false, canReactivate: true },
    });
    const entries = demo.backend.store.read().auditEntries.length;
    demo.post(`/users/${PEOPLE.kofi.id}/deactivate`);
    expect(demo.backend.store.read().auditEntries).toHaveLength(entries);
    expect(demo.get<People>('/users').data.total).toBe(13);
    // A deactivated person cannot be signed in as.
    expect(
      demo.post('/auth/sign-in', { userId: PEOPLE.kofi.id }).status,
    ).not.toBe(200);
    demo.as('priya');
    const on = demo.post<ReactivatePersonResult>(
      `/users/${PEOPLE.kofi.id}/reactivate`,
    );
    expect(on.data).toMatchObject({
      temporaryPassword: null,
      person: { isActive: true },
    });
    expect(demo.backend.store.read().auditEntries.at(-1)?.action).toBe(
      'USER_REACTIVATED',
    );
    expect(demo.post(`/users/${PEOPLE.priya.id}/deactivate`).error?.code).toBe(
      'OWN_ACCOUNT',
    );
    expect(demo.post(`/users/${PEOPLE.morgan.id}/deactivate`).error?.code).toBe(
      'ACCOUNT_NOT_MANAGEABLE',
    );
  });
});

describe('passwords and locks, which the demonstration does not have', () => {
  it('has no password to reset and no lock to lift', () => {
    const demo = harness().as('priya');
    const reset = demo.post(`/users/${PEOPLE.kofi.id}/reset-password`);
    expect(reset.status).toBe(409);
    expect(reset.error?.code).toBe('CONFLICT');
    const unlocked = demo.post<PersonDetail>(`/users/${PEOPLE.kofi.id}/unlock`);
    expect(unlocked.data).toMatchObject({
      id: PEOPLE.kofi.id,
      isLocked: false,
    });
    expect(demo.post(`/users/${PEOPLE.morgan.id}/unlock`).error?.code).toBe(
      'ACCOUNT_NOT_MANAGEABLE',
    );
    expect(
      demo.post(`/users/${PEOPLE.priya.id}/reset-password`).error?.code,
    ).toBe('OWN_ACCOUNT');
    expect(demo.post(`/users/${NOBODY}/unlock`).error?.code).toBe('NOT_FOUND');
  });
});
