import type { OrgUnit, OrganisationList } from '@orbit360/contract';
import * as sample from '@orbit360/engine/sample';
import { harness } from '../testing/harness';

const UNITS = sample.SAMPLE_ORG_UNITS;
const LIST = '/organisation/units';
const one = (id: string): string => `${LIST}/${id}`;
const NOTHING = '99999999-9999-4999-8999-999999999999';

describe('the organisation list', () => {
  it('is for administrators only', () => {
    expect(harness().get(LIST).status).toBe(401);
    expect(harness().as('helena').get(LIST).error?.code).toBe('FORBIDDEN');
    expect(
      harness().as('helena').delete(one(UNITS.quality.id)).error?.code,
    ).toBe('FORBIDDEN');
  });

  it('lists every entry beneath its parent, by name, with who uses it', () => {
    const { data } = harness().as('priya').get<OrganisationList>(LIST);
    expect(data.items.map(({ code }) => code)).toEqual([
      'PO',
      'FIN',
      'HRT',
      'PE',
      'CAP',
      'DSN',
      'QA',
      'PLT',
      'REL',
    ]);
    const apps = data.items.find(({ code }) => code === 'CAP');
    expect(apps).toMatchObject({
      id: UNITS.apps.id,
      level: 'BRANCH',
      parentId: UNITS.product.id,
      externalId: null,
      isActive: true,
      childCount: 2,
      updatedAt: expect.any(String),
    });
    const people = Object.values(sample.SAMPLE_PEOPLE);
    expect(apps?.peopleCount).toBe(
      people.filter(({ branch }) => branch === 'apps').length,
    );
  });

  it('adds an active entry beneath a parent of the level above', () => {
    const demo = harness().as('priya');
    const { status, data } = demo.post<OrgUnit>(LIST, {
      level: 'UNIT',
      parentId: UNITS.platform.id,
      name: '  Data ',
      code: 'DAT',
    });
    expect(status).toBe(200);
    expect(data).toMatchObject({
      level: 'UNIT',
      parentId: UNITS.platform.id,
      name: 'Data',
      code: 'DAT',
      isActive: true,
      peopleCount: 0,
      childCount: 0,
    });
    expect(demo.get<OrganisationList>(LIST).data.items).toHaveLength(10);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'ORG_UNIT_ADDED',
      entityType: 'ORG_UNIT',
      entityId: data.id,
      facts: { level: 'UNIT', parentId: UNITS.platform.id, name: 'Data' },
    });
    expect(
      demo.post<OrgUnit>(LIST, {
        level: 'DIVISION',
        parentId: null,
        name: 'Research',
        code: 'R&D',
      }).data.parentId,
    ).toBeNull();
  });

  it.each([
    [{ level: 'UNIT', parentId: UNITS.product.id }],
    [{ level: 'UNIT', parentId: null }],
    [{ level: 'DIVISION', parentId: UNITS.product.id }],
    [{ level: 'BRANCH', parentId: NOTHING }],
  ])('refuses a parent that is not of the level above: %o', (part) => {
    const { status, error } = harness()
      .as('priya')
      .post(LIST, { name: 'New', code: 'NEW', ...part });
    expect(status).toBe(400);
    expect(error?.details).toEqual({
      fields: [{ path: 'parentId', message: expect.any(String) }],
    });
  });

  it('refuses a new entry beneath a retired one', () => {
    const demo = harness().as('priya');
    demo.patch(one(UNITS.platform.id), {
      name: UNITS.platform.name,
      code: UNITS.platform.code,
      isActive: false,
    });
    expect(
      demo.post(LIST, {
        level: 'UNIT',
        parentId: UNITS.platform.id,
        name: 'Data',
        code: 'DAT',
      }).status,
    ).toBe(400);
  });

  it.each([
    [{ name: '' }, 'name'],
    [{ name: 'x'.repeat(101) }, 'name'],
    [{ code: 'A B' }, 'code'],
    [{ code: 'x'.repeat(21) }, 'code'],
    [{ level: 'TEAM' }, 'level'],
    [{ colour: 'red' }, 'colour'],
  ])('refuses the body with %o, naming the field', (part, field) => {
    const { status, error } = harness()
      .as('priya')
      .post(LIST, {
        level: 'UNIT',
        parentId: UNITS.platform.id,
        name: 'Data',
        code: 'DAT',
        ...part,
      });
    expect(status).toBe(400);
    expect(error?.details).toEqual({
      fields: [{ path: field, message: expect.any(String) }],
    });
  });

  it('refuses a name or a code another entry under the same parent has, in any letter case', () => {
    const demo = harness().as('priya');
    const add = (name: string, code: string, parentId: string) =>
      demo.post(LIST, { level: 'UNIT', parentId, name, code });
    expect(add('design', 'NEW', UNITS.apps.id).error).toMatchObject({
      code: 'ORG_UNIT_TAKEN',
      details: { field: 'name' },
    });
    expect(add('Research', 'dsn', UNITS.apps.id).error?.details).toEqual({
      field: 'code',
    });
    // Under another parent the same name is free.
    expect(add('Design', 'DSN', UNITS.platform.id).status).toBe(200);
  });

  it('renames, recodes, retires and restores, recording only what changed', () => {
    const demo = harness().as('priya');
    const before = demo
      .get<OrganisationList>(LIST)
      .data.items.find(({ id }) => id === UNITS.design.id);
    const { data } = demo
      .at(new Date('2026-12-11T02:00:00.000Z'))
      .patch<OrgUnit>(one(UNITS.design.id), {
        name: 'Product Design',
        code: 'DSN',
        isActive: false,
      });
    expect(data).toMatchObject({
      name: 'Product Design',
      code: 'DSN',
      isActive: false,
    });
    expect(data.updatedAt > (before?.updatedAt ?? '')).toBe(true);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'ORG_UNIT_CHANGED',
      facts: {
        nameBefore: 'Design',
        nameAfter: 'Product Design',
        isActiveBefore: true,
        isActiveAfter: false,
      },
    });
    // People hold the entry by its identifier: the new name is theirs at once.
    const entries = demo.backend.store.read().auditEntries.length;
    const same = demo.patch<OrgUnit>(one(UNITS.design.id), {
      name: 'Product Design',
      code: 'DSN',
      isActive: false,
    });
    expect(same.data.updatedAt).toBe(data.updatedAt);
    expect(demo.backend.store.read().auditEntries).toHaveLength(entries);
    expect(
      demo.patch(one(UNITS.design.id), {
        name: 'Quality',
        code: 'DSN',
        isActive: true,
      }).error?.code,
    ).toBe('ORG_UNIT_TAKEN');
    expect(demo.patch(one(UNITS.design.id), { name: 'Design' }).status).toBe(
      400,
    );
    expect(
      demo.patch(one(NOTHING), { name: 'A', code: 'A', isActive: true }).error
        ?.code,
    ).toBe('NOT_FOUND');
  });

  it('removes only an entry that no person and no entry below uses', () => {
    const demo = harness().as('priya');
    expect(demo.delete(one(UNITS.product.id)).error?.code).toBe(
      'ORG_UNIT_IN_USE',
    );
    expect(demo.delete(one(UNITS.design.id)).status).toBe(409);
    const added = demo.post<OrgUnit>(LIST, {
      level: 'UNIT',
      parentId: UNITS.platform.id,
      name: 'Data',
      code: 'DAT',
    }).data;
    const removed = demo.delete(one(added.id));
    expect(removed.status).toBe(200);
    expect(removed.data).toBeNull();
    expect(demo.get<OrganisationList>(LIST).data.items).toHaveLength(9);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'ORG_UNIT_REMOVED',
      entityId: added.id,
      entityLabel: 'Data (DAT)',
    });
    expect(demo.delete(one(added.id)).error?.code).toBe('NOT_FOUND');
  });
});
