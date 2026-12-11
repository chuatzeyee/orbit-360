import { TestBed } from '@angular/core/testing';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { ToastService } from '../../../shared/services/toast.service';
import {
  allSaid,
  said,
  settle,
  standInForModalDialogs,
} from '../dashboard/render.testing';
import {
  AISHA,
  BEN,
  DELIVERY,
  INF,
  LEGACY,
  ORGANISATION,
  PLATFORMS,
  SVC,
  aDetail,
  aSummary,
  anOrgUnit,
} from './people.testing';
import { open } from './person-form.testing';

const MARKER = 'Marker-Temporary-Pass-0004';

async function fillNewPerson(form: ReturnType<typeof open>) {
  await form.offer();
  await form.organise();
  await form.type('username', ' ben.thorne ');
  await form.type('displayName', ' Ben Thorne ');
  await form.type('email', 'ben.thorne@example.org ');
  await form.type('divisionId', DELIVERY.id);
  await form.type('role', 'STAFF');
}

const refused = (
  code: ConstructorParameters<typeof ApiFailure>[1],
  details?: unknown,
) => new ApiFailure(409, code, 'A sentence from the server.', details, 'req-3');

describe('PersonFormPage', () => {
  beforeAll(standInForModalDialogs);
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  describe('adding a person', () => {
    it('has the username, display name, e-mail address, job title, Division, Branch, Unit, manager and role, and nothing else', async () => {
      const form = open('create');
      await form.offer();
      await form.organise();

      expect(form.heading()).toBe('Add person');
      expect(form.labels()).toEqual([
        'Username',
        'Display name',
        'E-mail address',
        'Job title (optional)',
        'Division (optional)',
        'Branch (optional)',
        'Unit (optional)',
        'Manager',
        'Role',
      ]);
      expect(said(form.root.querySelector('.about-manager'))).toBe(
        'No manager chosen. Somebody already in the organisation',
      );
    });

    it('offers an HR administrator the roles Staff and Manager only, as the server says', async () => {
      const form = open('create');
      await form.offer(['MANAGER', 'STAFF']);

      expect(allSaid(form.control('role'), 'option')).toEqual([
        'Choose a role',
        'Manager',
        'Staff',
      ]);
    });

    it('offers a super administrator all four', async () => {
      const form = open('create');
      await form.offer(['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER', 'STAFF']);

      expect(allSaid(form.control('role'), 'option').slice(1)).toEqual([
        'Super administrator',
        'HR administrator',
        'Manager',
        'Staff',
      ]);
    });

    it('submitted without its required fields, it creates nothing and says beside each what is missing', async () => {
      const form = open('create');
      await form.offer();

      await form.save();

      expect(form.creates).toHaveLength(0);
      expect(form.errorOf('username')).toBe('Enter a username.');
      expect(form.errorOf('displayName')).toBe('Enter a display name.');
      expect(form.errorOf('email')).toBe('Enter an e-mail address.');
      expect(form.errorOf('role')).toBe('Choose a role.');
      expect(form.control('displayName').getAttribute('aria-invalid')).toBe(
        'true',
      );
    });

    it('lists the fields at fault in a summary that takes focus, each a link to its field', async () => {
      const form = open('create');
      await form.offer();

      await form.save();

      const summary = form.summary();
      expect(said(summary?.querySelector('.alert-title'))).toBe(
        'Fix 4 fields, then save again.',
      );
      expect(document.activeElement).toBe(
        summary?.querySelector('.alert-title'),
      );
      const links = Array.from(summary?.querySelectorAll('a') ?? []);
      expect(links.map(said)).toEqual([
        'Enter a username.',
        'Enter a display name.',
        'Enter an e-mail address.',
        'Choose a role.',
      ]);
      links[1].click();
      expect(document.activeElement).toBe(form.control('displayName'));
    });

    it('sends the values with the spaces at either end removed, once, and is busy until the server answers', async () => {
      const form = open('create');
      await fillNewPerson(form);
      await form.chooseManager(aSummary(AISHA));

      await form.save();
      await form.save();

      expect(form.creates.map(({ request }) => request)).toEqual([
        {
          username: 'ben.thorne',
          displayName: 'Ben Thorne',
          email: 'ben.thorne@example.org',
          role: 'STAFF',
          divisionId: DELIVERY.id,
          branchId: null,
          unitId: null,
          jobTitle: null,
          managerId: AISHA.id,
        },
      ]);
      expect(
        form.root
          .querySelector('button[type="submit"]')
          ?.getAttribute('aria-busy'),
      ).toBe('true');
    });

    it('on success shows the username and the temporary password once, in a dialog', async () => {
      const form = open('create');
      await fillNewPerson(form);
      await form.save();

      form.creates[0].answer.next({
        person: aDetail({ passwordIsTemporary: true }),
        temporaryPassword: MARKER,
      });
      await settle(form.fixture);

      const dialog = form.dialog();
      expect(said(dialog?.querySelector('h2'))).toBe(
        'Temporary password for Ben Thorne',
      );
      expect(allSaid(dialog as Element, 'dd')).toEqual(['ben.thorne', MARKER]);
      expect(form.navigate).not.toHaveBeenCalled();
    });

    it('where no password was issued, shows no dialog and goes to the new person’s page', async () => {
      const form = open('create');
      await fillNewPerson(form);
      await form.save();

      form.creates[0].answer.next({
        person: aDetail(),
        temporaryPassword: '',
      });
      await settle(form.fixture);

      expect(form.dialog()).toBeNull();
      expect(form.navigate).toHaveBeenCalledExactlyOnceWith([
        '/admin/users',
        BEN.id,
      ]);
      expect(
        TestBed.inject(ToastService)
          .toasts()
          .map(({ text }) => text),
      ).toEqual(['Person added']);
    });

    it('once the dialog is closed the password is nowhere on the page, and the new person’s page is shown', async () => {
      const form = open('create');
      await fillNewPerson(form);
      await form.save();
      form.creates[0].answer.next({
        person: aDetail({ passwordIsTemporary: true }),
        temporaryPassword: MARKER,
      });
      await settle(form.fixture);

      await form.press('I have passed it on');

      expect(form.root.innerHTML).not.toContain(MARKER);
      expect(form.dialog()).toBeNull();
      expect(form.navigate).toHaveBeenCalledExactlyOnceWith([
        '/admin/users',
        BEN.id,
      ]);
    });

    it('puts the password in no address, no toast and no storage', async () => {
      const form = open('create');
      await fillNewPerson(form);
      await form.save();
      form.creates[0].answer.next({
        person: aDetail({ passwordIsTemporary: true }),
        temporaryPassword: MARKER,
      });
      await settle(form.fixture);
      await form.press('I have passed it on');

      expect(JSON.stringify(form.navigate.mock.calls)).not.toContain(MARKER);
      expect(
        JSON.stringify(TestBed.inject(ToastService).toasts()),
      ).not.toContain(MARKER);
      expect(
        JSON.stringify({ ...localStorage, ...sessionStorage }),
      ).not.toContain(MARKER);
    });

    it.each([
      [
        'USERNAME_TAKEN',
        'username',
        'This username is taken. Choose another.',
      ],
      [
        'PERSON_EMAIL_TAKEN',
        'email',
        'Another person already has this e-mail address.',
      ],
    ] as const)(
      '%s is said beside that field, creates nothing, shows no password, and keeps what was typed',
      async (code, field, message) => {
        const form = open('create');
        await fillNewPerson(form);
        await form.save();

        form.creates[0].answer.error(refused(code, { field }));
        await settle(form.fixture);

        expect(form.errorOf(field)).toBe(message);
        expect(form.dialog()).toBeNull();
        expect(form.control('displayName').value).toBe(' Ben Thorne ');
        expect(
          form.root
            .querySelector('button[type="submit"]')
            ?.getAttribute('aria-busy'),
        ).toBeNull();
      },
    );

    it('each field the server finds at fault carries the server’s message, and the summary takes focus', async () => {
      const form = open('create');
      await fillNewPerson(form);
      await form.save();

      form.creates[0].answer.error(
        new ApiFailure(
          400,
          'VALIDATION_FAILED',
          'Not valid.',
          {
            fields: [
              {
                path: 'email',
                message:
                  'Enter an e-mail address with a name, an @ and a domain.',
              },
              {
                path: 'jobTitle',
                message: 'Use no more than 100 characters.',
              },
            ],
          },
          'req-4',
        ),
      );
      await settle(form.fixture);

      expect(form.errorOf('email')).toBe(
        'Enter an e-mail address with a name, an @ and a domain.',
      );
      expect(form.errorOf('jobTitle')).toBe(
        'Use no more than 100 characters.',
      );
      expect(document.activeElement).toBe(
        form.summary()?.querySelector('.alert-title'),
      );
    });

    it('a manager who is deactivated, or nobody the product knows, is said at the manager field', async () => {
      const form = open('create');
      await fillNewPerson(form);
      await form.chooseManager(aSummary(AISHA));
      await form.save();

      form.creates[0].answer.error(
        refused('PERSON_MANAGER_NOT_ACTIVE', { field: 'managerId' }),
      );
      await settle(form.fixture);

      expect(
        said(form.root.querySelector('app-person-picker .field-error')),
      ).toBe('This person is deactivated. Choose an active person.');
      expect(
        form.summary()?.querySelector('a')?.getAttribute('href'),
      ).toContain(
        `#${form.root.querySelector('app-person-picker input[type="search"]')?.id}`,
      );
    });

    it('the manager field searches the whole directory by the route, among active people only, ten at most, and shows each candidate’s Division and nothing else of their place', async () => {
      const form = open('create');
      await form.offer();

      await form.chooseManager(aSummary(AISHA));

      expect(form.searches.map(({ request }) => request)).toEqual([
        { search: 'Aisha Redfern', status: 'ACTIVE', pageSize: 10 },
      ]);
      expect(
        said(form.root.querySelector('app-person-picker fieldset label')),
      ).toBe('Aisha Redfern DELIVERY');
      expect(
        said(form.root.querySelector('app-person-picker .chosen .who')),
      ).toBe('Aisha Redfern');
    });

    describe('the place in the organisation', () => {
      it('offers the active Divisions, and the lower levels only once the level above is chosen', async () => {
        const form = open('create');
        await form.offer();
        await form.organise();

        expect(allSaid(form.control('divisionId'), 'option')).toEqual([
          'No Division',
          'DELIVERY',
          'Human Resources (HRD)',
        ]);
        expect(form.control('branchId').disabled).toBe(true);
        expect(form.hintOf('branchId')).toBe('Choose a Division first.');
        expect(form.control('unitId').disabled).toBe(true);

        await form.type('divisionId', DELIVERY.id);

        expect(form.control('branchId').disabled).toBe(false);
        expect(allSaid(form.control('branchId'), 'option')).toEqual([
          'No Branch',
          'Infrastructure (INF)',
          'Platforms (PLT)',
        ]);
        await form.type('branchId', INF.id);
        expect(allSaid(form.control('unitId'), 'option')).toEqual([
          'No Unit',
          'Services (SVC)',
        ]);
      });

      it('clears the lower levels when a higher one changes, and sends all three', async () => {
        const form = open('create');
        await fillNewPerson(form);
        await form.type('branchId', INF.id);
        await form.type('unitId', SVC.id);

        await form.type('branchId', PLATFORMS.id);

        expect(form.control('unitId').value).toBe('');
        expect(form.control('unitId').disabled).toBe(false);
        await form.type('divisionId', '');
        expect(form.control('branchId').value).toBe('');
        expect(form.control('branchId').disabled).toBe(true);
        await form.type('divisionId', DELIVERY.id);
        await form.type('branchId', INF.id);
        await form.type('unitId', SVC.id);
        await form.save();

        expect(form.creates[0].request).toMatchObject({
          divisionId: DELIVERY.id,
          branchId: INF.id,
          unitId: SVC.id,
        });
      });

      it('a place the server refuses is said beside the level at fault', async () => {
        const form = open('create');
        await fillNewPerson(form);
        await form.save();

        form.creates[0].answer.error(
          new ApiFailure(
            422,
            'PERSON_ORG_NOT_VALID',
            'No.',
            { field: 'branchId' },
            'req-8',
          ),
        );
        await settle(form.fixture);

        expect(form.errorOf('branchId')).toBe(
          'Choose an active Branch of this Division.',
        );
      });

      it('never offers a retired Division to a person who does not hold it', async () => {
        const form = open('create');
        await form.offer();
        await form.organise([
          ...ORGANISATION,
          anOrgUnit({ ...LEGACY, isActive: false }, 'DIVISION', null),
        ]);

        expect(allSaid(form.control('divisionId'), 'option')).not.toContain(
          'Legacy (LEG) (retired)',
        );
      });

      it('still adds a person when the organisation list cannot be read, and says why nothing is offered', async () => {
        const form = open('create');
        await form.offer();
        form.orgLists[0].error(new NoAnswer());
        await settle(form.fixture);

        expect(said(form.root.querySelector('[role="status"].about-manager'))).toBe(
          'The organisation list could not be loaded. Only what is recorded can be kept.',
        );
        expect(allSaid(form.control('divisionId'), 'option')).toEqual([
          'No Division',
        ]);
      });
    });

    it('a role the reader may not give is refused in plain words', async () => {
      const form = open('create');
      await fillNewPerson(form);
      await form.save();

      form.creates[0].answer.error(
        new ApiFailure(
          403,
          'ACCOUNT_NOT_MANAGEABLE',
          'No.',
          undefined,
          'req-5',
        ),
      );
      await settle(form.fixture);

      expect(form.alert()).toEqual([
        'Only a super administrator can manage this account.',
        'Nothing has changed.',
      ]);
    });

    it('a save answered "unauthenticated" keeps every value and says nothing; the same press then sends them once', async () => {
      const form = open('create');
      await fillNewPerson(form);
      await form.save();

      form.creates[0].answer.error(
        new ApiFailure(
          401,
          'UNAUTHENTICATED',
          'Signed out.',
          undefined,
          'req-6',
        ),
      );
      await settle(form.fixture);

      expect(form.alert()).toEqual([]);
      expect(form.summary()?.textContent?.trim()).toBe('');
      expect(form.control('username').value).toBe(' ben.thorne ');
      expect(form.control('role').value).toBe('STAFF');
      await form.save();

      expect(form.creates).toHaveLength(2);
      expect(form.creates[1].request).toEqual(form.creates[0].request);
    });

    it('an answer lost on the way says that the outcome is not known, and shows no password', async () => {
      const form = open('create');
      await fillNewPerson(form);
      await form.save();

      form.creates[0].answer.error(new NoAnswer());
      await settle(form.fixture);

      expect(form.alert()[0]).toBe(
        'It is not known whether the person was added.',
      );
      expect(form.dialog()).toBeNull();
    });

    it('stands a placeholder while the roles on offer are read, and says so when they cannot be', async () => {
      const form = open('create');

      expect(form.root.querySelector('form')).toBeNull();
      expect(form.root.querySelector('[aria-busy="true"]')).not.toBeNull();
      form.overviews[0].error(
        new ApiFailure(500, 'INTERNAL_ERROR', 'Broken.', undefined, 'req-7'),
      );
      await settle(form.fixture);

      expect(allSaid(form.root, '[role="alert"] p')).toEqual([
        'Roles could not be loaded.',
        'Try again. If it keeps happening, quote this reference: req-7.',
      ]);
      await form.press('Try again');
      expect(form.overviews).toHaveLength(2);
    });
  });
});
