import {
  AISHA,
  DELIVERY,
  FARAH,
  HRD,
  INF,
  PLATFORMS,
  SVC,
  TALENT,
  aDetail,
} from './people.testing';
import {
  EMPTY_ENTRY,
  type PersonEntry,
  createRequestOf,
  entryOf,
  missingOf,
  updateRequestOf,
} from './person-form.model';

const TYPED: PersonEntry = {
  username: '  ben.thorne ',
  displayName: ' Ben Thorne  ',
  email: ' ben.thorne@example.org ',
  unitId: INF.id,
  jobTitle: '   ',
  manager: AISHA,
  role: 'STAFF',
};

describe('the person form’s model', () => {
  describe('a new person', () => {
    it('sends the facts of the rule and no others, with the spaces at either end removed, and the place in the organisation whole', () => {
      expect(createRequestOf(TYPED)).toEqual({
        username: 'ben.thorne',
        displayName: 'Ben Thorne',
        email: 'ben.thorne@example.org',
        role: 'STAFF',
        unitId: INF.id,
        jobTitle: null,
        managerId: AISHA.id,
      });
    });

    it('an optional value left blank is sent as absent, and no manager as none', () => {
      expect(
        createRequestOf({
          ...TYPED,
          unitId: null,
          manager: null,
        }),
      ).toMatchObject({
        unitId: null,
        jobTitle: null,
        managerId: null,
      });
    });

    it('keeps a name in any script exactly as entered', () => {
      expect(
        createRequestOf({ ...TYPED, displayName: '陈丽 Chet Lyle' }).displayName,
      ).toBe('陈丽 Chet Lyle');
    });

    it('names each required field that was left blank, a field of spaces included', () => {
      expect(missingOf(EMPTY_ENTRY, 'create')).toEqual({
        username: 'Enter a username.',
        displayName: 'Enter a display name.',
        email: 'Enter an e-mail address.',
        role: 'Choose a role.',
      });
      expect(missingOf({ ...TYPED, displayName: '   ' }, 'create')).toEqual({
        displayName: 'Enter a display name.',
      });
      expect(missingOf(TYPED, 'create')).toEqual({});
    });

    it('an edit asks for no username and no role: neither is a field of it', () => {
      expect(
        missingOf(
          { ...EMPTY_ENTRY, displayName: 'Ben', email: 'b@example.org' },
          'edit',
        ),
      ).toEqual({});
    });
  });

  describe('an edit', () => {
    const ben = aDetail();

    it('starts from the person as the server sent them', () => {
      expect(entryOf(aDetail({ jobTitle: null }))).toEqual({
        username: 'ben.thorne',
        displayName: 'Ben Thorne',
        email: 'ben.thorne@example.org',
        unitId: SVC.id,
        jobTitle: '',
        manager: AISHA,
        role: 'STAFF',
      });
    });

    it('a save that changes nothing has nothing to send', () => {
      expect(updateRequestOf(entryOf(ben), ben)).toBeNull();
    });

    it('spaces round a value that is otherwise the same are no change', () => {
      expect(
        updateRequestOf(
          {
            ...entryOf(ben),
            displayName: ' Ben Thorne ',
          },
          ben,
        ),
      ).toBeNull();
    });

    it('sends only the fields that differ, with the token of the copy the form was filled from', () => {
      expect(
        updateRequestOf(
          {
            ...entryOf(ben),
            email: 'ben@example.org',
            jobTitle: 'Senior engineer',
          },
          ben,
        ),
      ).toEqual({
        expectedUpdatedAt: ben.updatedAt,
        email: 'ben@example.org',
        jobTitle: 'Senior engineer',
      });
    });

    it('a job title cleared in the form is sent as null', () => {
      expect(
        updateRequestOf({ ...entryOf(ben), jobTitle: '' }, ben),
      ).toEqual({
        expectedUpdatedAt: ben.updatedAt,
        jobTitle: null,
      });
    });

    it('a change of the place sends the one entry chosen', () => {
      expect(
        updateRequestOf(
          { ...entryOf(ben), unitId: PLATFORMS.id },
          ben,
        ),
      ).toEqual({
        expectedUpdatedAt: ben.updatedAt,
        unitId: PLATFORMS.id,
      });
      expect(
        updateRequestOf(
          { ...entryOf(ben), unitId: TALENT.id },
          ben,
        ),
      ).toMatchObject({ unitId: TALENT.id });
    });

    it('a place cleared in the form is sent as none', () => {
      expect(
        updateRequestOf(
          { ...entryOf(ben), unitId: null },
          ben,
        ),
      ).toEqual({
        expectedUpdatedAt: ben.updatedAt,
        unitId: null,
      });
    });

    it('a person with no place who is still given none is no change', () => {
      const none = aDetail({ unit: null, place: [] });

      expect(updateRequestOf(entryOf(none), none)).toBeNull();
    });

    it('a manager set, changed or cleared is sent as managerId', () => {
      const withoutManager = aDetail({ manager: null });

      expect(
        updateRequestOf(
          { ...entryOf(withoutManager), manager: AISHA },
          withoutManager,
        ),
      ).toEqual({ expectedUpdatedAt: ben.updatedAt, managerId: AISHA.id });
      expect(updateRequestOf({ ...entryOf(ben), manager: FARAH }, ben)).toEqual(
        {
          expectedUpdatedAt: ben.updatedAt,
          managerId: FARAH.id,
        },
      );
      expect(updateRequestOf({ ...entryOf(ben), manager: null }, ben)).toEqual({
        expectedUpdatedAt: ben.updatedAt,
        managerId: null,
      });
    });

    it('never sends a username or a role, whatever the entry holds', () => {
      const request = updateRequestOf(
        {
          ...entryOf(ben),
          username: 'other',
          role: 'MANAGER',
          jobTitle: 'Lead',
        },
        ben,
      );

      expect(Object.keys(request ?? {})).toEqual([
        'expectedUpdatedAt',
        'jobTitle',
      ]);
    });
  });
});
