import { TestBed } from '@angular/core/testing';
import type { PersonDetail } from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';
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
  FARAH,
  INF,
  NOT_MANAGEABLE,
  OLD_BRANCH,
  PLATFORMS,
  SVC,
  aDetail,
  aPage,
  aSummary,
} from './people.testing';
import { open } from './person-form.testing';
import { PersonStore } from './person.store';

const refused = (
  code: ConstructorParameters<typeof ApiFailure>[1],
  details?: unknown,
) => new ApiFailure(409, code, 'A sentence from the server.', details, 'req-3');

describe('PersonFormPage, editing', () => {
  beforeAll(standInForModalDialogs);
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  describe('editing details and the manager', () => {
    async function editBen(person = aDetail()) {
      const form = open('edit', BEN.id);
      await form.organise();
      await form.load(person);
      return form;
    }

    it('opens on the person as the server has them, with the username shown and fixed and no role to choose', async () => {
      const form = await editBen();

      expect(form.heading()).toBe('Edit details');
      expect(form.reads.map((read) => read.userId)).toEqual([BEN.id]);
      expect((form.control('username') as HTMLInputElement).readOnly).toBe(
        true,
      );
      expect(form.control('displayName').value).toBe('Ben Thorne');
      expect(form.control('email').value).toBe('ben.thorne@example.org');
      expect(form.root.querySelector('[name="role"]')).toBeNull();
      expect(
        said(form.root.querySelector('app-person-picker .chosen .who')),
      ).toBe('Aisha Redfern');
    });

    it('sends only the fields that differ, with the token of the copy the form was filled from', async () => {
      const form = await editBen();
      await form.type('email', 'ben@example.org');
      await form.type('jobTitle', 'Senior engineer');

      await form.save();

      expect(
        form.updates.map(({ userId, request }) => [userId, request]),
      ).toEqual([
        [
          BEN.id,
          {
            expectedUpdatedAt: aDetail().updatedAt,
            email: 'ben@example.org',
            jobTitle: 'Senior engineer',
          },
        ],
      ]);
    });

    it('shows the change as made only once the server has confirmed it: then the person’s page, with a confirmation', async () => {
      const form = await editBen();
      await form.type('jobTitle', 'Senior engineer');
      await form.save();

      expect(form.navigate).not.toHaveBeenCalled();
      const saved = aDetail({ jobTitle: 'Senior engineer' });
      form.updates[0].answer.next(saved);
      await settle(form.fixture);

      expect(TestBed.inject(PersonStore).person()).toBe(saved);
      expect(form.navigate).toHaveBeenCalledExactlyOnceWith([
        '/admin/users',
        BEN.id,
      ]);
      expect(
        TestBed.inject(ToastService)
          .toasts()
          .map(({ text }) => text),
      ).toEqual(['Changes saved']);
    });

    it('a save with nothing changed sends nothing, and says so', async () => {
      const form = await editBen();

      await form.save();

      expect(form.updates).toHaveLength(0);
      expect(said(form.root.querySelector('form .said'))).toBe(
        'No changes to save.',
      );
    });

    it('a change of manager sends nothing until the dialog that names the three people is confirmed', async () => {
      const form = await editBen();
      await form.chooseManager(aSummary(FARAH));

      await form.save();

      expect(form.updates).toHaveLength(0);
      const dialog = form.dialog();
      expect(said(dialog?.querySelector('h2'))).toBe(
        'Change Ben Thorne’s manager?',
      );
      expect(said(dialog?.querySelector('.modal-in > p'))).toBe(
        'Dr Farah Inglis will be able to read Ben Thorne’s released reports. Aisha Redfern can no longer read them.',
      );

      await form.press('Change manager');

      expect(form.updates.map(({ request }) => request)).toEqual([
        { expectedUpdatedAt: aDetail().updatedAt, managerId: FARAH.id },
      ]);
      // The dialog has closed: a refusal is then said in the form, and nothing
      // stands in the way of the dialog in which a person signs in again.
      expect(form.dialog()).toBeNull();
      expect(
        form.root
          .querySelector('button[type="submit"]')
          ?.getAttribute('aria-busy'),
      ).toBe('true');
    });

    it('cancelling keeps the manager recorded: nothing is sent, and what was chosen stays in the form', async () => {
      const form = await editBen();
      await form.chooseManager(aSummary(FARAH));
      await form.save();

      await form.press('Keep Aisha Redfern');

      expect(form.updates).toHaveLength(0);
      expect(form.dialog()).toBeNull();
      expect(
        said(form.root.querySelector('app-person-picker .chosen')),
      ).toContain('Dr Farah Inglis');
    });

    it('clearing the manager is confirmed in the same way, and sent as none', async () => {
      const form = await editBen();
      await form.press('Remove Aisha Redfern');
      await form.save();

      expect(said(form.dialog()?.querySelector('.modal-in > p'))).toBe(
        'Ben Thorne will have no manager. Aisha Redfern can no longer read Ben Thorne’s released reports.',
      );
      await form.press('Change manager');

      expect(form.updates[0].request).toEqual({
        expectedUpdatedAt: aDetail().updatedAt,
        managerId: null,
      });
    });

    it('does not offer the person as their own manager', async () => {
      const form = await editBen();
      vi.useFakeTimers();
      const box = form.root.querySelector(
        'app-person-picker input[type="search"]',
      ) as HTMLInputElement;
      box.value = 'an';
      box.dispatchEvent(new Event('input', { bubbles: true }));
      vi.advanceTimersByTime(250);
      vi.useRealTimers();

      form.searches[0].answer.next(aPage([aSummary(BEN), aSummary(FARAH)]));
      await settle(form.fixture);

      expect(
        allSaid(form.root, 'app-person-picker fieldset label .who'),
      ).toEqual(['Dr Farah Inglis']);
    });

    it('opens on the person’s Division, Branch and Unit', async () => {
      const form = await editBen();

      expect(form.control('divisionId').value).toBe(DELIVERY.id);
      expect(form.control('branchId').value).toBe(INF.id);
      expect(form.control('unitId').value).toBe(SVC.id);
    });

    it('a change of Branch clears the Unit and sends all three levels together', async () => {
      const form = await editBen();

      await form.type('branchId', PLATFORMS.id);
      await form.save();

      expect(form.updates[0].request).toEqual({
        expectedUpdatedAt: aDetail().updatedAt,
        divisionId: DELIVERY.id,
        branchId: PLATFORMS.id,
        unitId: null,
      });
    });

    it('offers the person’s own retired Branch, marked, so that it can be kept', async () => {
      const form = await editBen(
        aDetail({ branch: OLD_BRANCH, unit: null }),
      );

      expect(allSaid(form.control('branchId'), 'option')).toEqual([
        'No Branch',
        'Infrastructure (INF)',
        'Old Branch (OLD) (retired)',
        'Platforms (PLT)',
      ]);
      expect(form.control('branchId').value).toBe(OLD_BRANCH.id);
      await form.type('jobTitle', 'Lead');
      await form.save();
      expect(form.updates[0].request).toEqual({
        expectedUpdatedAt: aDetail().updatedAt,
        jobTitle: 'Lead',
      });
    });

    it('a change of details alone asks for no confirmation', async () => {
      const form = await editBen();
      await form.type('jobTitle', 'Senior engineer');

      await form.save();

      expect(form.dialog()).toBeNull();
      expect(form.updates).toHaveLength(1);
    });

    it('a loop is refused at the manager field, in the words built from the chain, and nothing is shown as changed', async () => {
      const form = await editBen();
      await form.chooseManager(aSummary(FARAH));
      await form.save();
      await form.press('Change manager');

      form.updates[0].answer.error(
        refused('PERSON_MANAGER_LOOP', {
          chain: ['Ben Thorne', 'Aisha Redfern', 'Farah Inglis'],
        }),
      );
      await settle(form.fixture);

      expect(form.dialog()).toBeNull();
      expect(
        said(form.root.querySelector('app-person-picker .field-error')),
      ).toBe('Ben Thorne already reports to Farah Inglis through Aisha Redfern.');
      const link = form.summary()?.querySelector('a');
      expect(said(link)).toBe(
        'Ben Thorne already reports to Farah Inglis through Aisha Redfern.',
      );
      expect(link?.getAttribute('href')).toContain(
        `#${form.root.querySelector('app-person-picker input[type="search"]')?.id}`,
      );
      expect(form.navigate).not.toHaveBeenCalled();
      expect(TestBed.inject(PersonStore).person()?.manager).toEqual(AISHA);
    });

    it('an e-mail address another person has is said beside that field', async () => {
      const form = await editBen();
      await form.type('email', 'Aisha.Redfern@example.org');
      await form.save();

      form.updates[0].answer.error(
        refused('PERSON_EMAIL_TAKEN', { field: 'email' }),
      );
      await settle(form.fixture);

      expect(form.errorOf('email')).toBe(
        'Another person already has this e-mail address.',
      );
      expect(form.control('email').value).toBe('Aisha.Redfern@example.org');
    });

    it('a save from a stale copy says that the record has changed, reads the person again, shows the current values beside what was typed, and keeps what was typed', async () => {
      const form = await editBen();
      await form.type('jobTitle', 'Senior engineer');
      await form.save();

      form.updates[0].answer.error(refused('PERSON_CHANGED'));
      await settle(form.fixture);

      expect(form.alert()[0]).toBe(
        'Someone else changed this person while you were editing.',
      );
      expect(form.reads).toHaveLength(2);
      await form.load(
        aDetail({
          displayName: 'Benjamin Thorne',
          updatedAt: '2026-11-26T03:00:00.000Z' as PersonDetail['updatedAt'],
        }),
      );

      expect(form.control('jobTitle').value).toBe('Senior engineer');
      expect(form.control('displayName').value).toBe('Ben Thorne');
      expect(form.hintOf('displayName')).toBe(
        'Required. Now recorded: Benjamin Thorne',
      );
      // Only what someone else changed is pointed out, not what was typed here.
      expect(form.hintOf('jobTitle')).toBe('');
      expect(form.hintOf('email')).toBe('Required.');
    });

    it('the next save then states the new token, and sends what still differs from the record as it now is', async () => {
      const form = await editBen();
      await form.type('jobTitle', 'Senior engineer');
      await form.save();
      form.updates[0].answer.error(refused('PERSON_CHANGED'));
      await settle(form.fixture);
      await form.load(
        aDetail({
          displayName: 'Benjamin Thorne',
          updatedAt: '2026-11-26T03:00:00.000Z' as PersonDetail['updatedAt'],
        }),
      );
      await form.type('displayName', 'Benjamin Thorne');

      await form.save();

      expect(form.updates[1].request).toEqual({
        expectedUpdatedAt: '2026-11-26T03:00:00.000Z',
        jobTitle: 'Senior engineer',
      });
    });

    it('where the reader may not change this person, there is no form, and it says who manages the account', async () => {
      const form = await editBen(aDetail({ allowedActions: NOT_MANAGEABLE }));

      expect(form.root.querySelector('form')).toBeNull();
      expect(said(form.root.querySelector('.outcome'))).toBe(
        'Only a super administrator can change this account.',
      );
    });

    it('a refusal under an account rule is said in plain words, and the person is read again', async () => {
      const form = await editBen();
      await form.type('jobTitle', 'Lead');
      await form.save();

      form.updates[0].answer.error(
        new ApiFailure(
          403,
          'ACCOUNT_NOT_MANAGEABLE',
          'No.',
          undefined,
          'req-8',
        ),
      );
      await settle(form.fixture);

      expect(form.alert()[0]).toBe(
        'Only a super administrator can manage this account.',
      );
      expect(form.reads).toHaveLength(2);
    });

    it('uses the person the page already holds, and reads nothing more', async () => {
      const form = open('edit', BEN.id);
      await form.load(aDetail());
      TestBed.inject(PersonStore).open(BEN.id);

      expect(form.reads).toHaveLength(1);
    });

    it('a person the directory does not have is the not-found state', async () => {
      const form = open('edit', BEN.id);

      form.reads[0].answer.error(
        new ApiFailure(404, 'NOT_FOUND', 'Nobody.', undefined, 'req-9'),
      );
      await settle(form.fixture);

      expect(said(form.root)).toContain('Person not found');
      expect(form.root.querySelector('form')).toBeNull();
    });

    it('has a breadcrumb to People and to the person, and names the way back by the person', async () => {
      const form = await editBen();

      expect(
        Array.from(
          form.root.querySelectorAll(
            'nav[aria-label="Breadcrumb"] li:not(.more) a',
          ),
          (a) => [said(a), a.getAttribute('href')],
        ),
      ).toEqual([
        ['People', '/admin/users'],
        ['Ben Thorne', `/admin/users/${BEN.id}`],
      ]);
      const back = Array.from(form.root.querySelectorAll('form a')).find(
        (a) => said(a) === 'Cancel',
      );
      expect(back?.getAttribute('href')).toBe(`/admin/users/${BEN.id}`);
    });
  });
});
