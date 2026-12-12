import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { withStructure } from '../../../core/site/site.testing';
import { Title } from '@angular/platform-browser';
import type {
  PersonDetail,
  SignedInPerson,
  ReactivatePersonResult,
  TemporaryPasswordResult,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { SessionService } from '../../../core/auth';
import {
  allSaid,
  render,
  said,
  settle,
  standInForModalDialogs,
} from '../dashboard/render.testing';
import { PeopleApi } from './people.api';
import {
  AISHA,
  BEN,
  FARAH,
  KUMAR,
  LEGACY,
  NOT_MANAGEABLE,
  aDetail,
  aManagerDetail,
  aRef,
  aSummary,
  STRUCTURE,
} from './people.testing';
import { PersonPage } from './person.page';
import { PersonStore } from './person.store';

const READER = {
  id: '0e000000-0000-4000-8000-000000000001',
  role: 'HR_ADMIN',
} as unknown as SignedInPerson;

function open(userId: string = BEN.id) {
  const reads: { userId: string; answer: Subject<PersonDetail> }[] = [];
  const resets: Subject<TemporaryPasswordResult>[] = [];
  const roles: { userId: string; role: string; answer: Subject<PersonDetail> }[] =
    [];
  const deactivations: { userId: string; answer: Subject<PersonDetail> }[] = [];
  const reactivations: {
    userId: string;
    answer: Subject<ReactivatePersonResult>;
  }[] = [];
  const api = {
    deactivate: (id: string) => {
      const answer = new Subject<PersonDetail>();
      deactivations.push({ userId: id, answer });
      return answer;
    },
    reactivate: (id: string) => {
      const answer = new Subject<ReactivatePersonResult>();
      reactivations.push({ userId: id, answer });
      return answer;
    },
    changeRole: (id: string, request: { role: string }) => {
      const answer = new Subject<PersonDetail>();
      roles.push({ userId: id, role: request.role, answer });
      return answer;
    },
    read: (id: string) => {
      const answer = new Subject<PersonDetail>();
      reads.push({ userId: id, answer });
      return answer;
    },
    resetPassword: () => {
      const answer = new Subject<TemporaryPasswordResult>();
      resets.push(answer);
      return answer;
    },
  };
  const fixture = render(PersonPage, { userId }, [
    PersonStore,
    { provide: PeopleApi, useValue: api },
    { provide: SessionService, useValue: { person: signal(READER) } },
    withStructure(STRUCTURE),
  ]);
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    reads,
    resets,
    roles,
    deactivations,
    reactivations,
    heading: () => said(root.querySelector('h1')),
    /** The facts of the page, each term with what it holds; the initials of avatars are not read. */
    facts: () =>
      Object.fromEntries(
        Array.from(root.querySelectorAll('.facts > div'), (fact) => {
          const value = fact.querySelector('dd')?.cloneNode(true) as
            | Element
            | undefined;
          value
            ?.querySelectorAll('app-avatar, form')
            .forEach((aside) => aside.remove());
          return [said(fact.querySelector('dt')), said(value)];
        }),
      ),
    actions: () => allSaid(root, '.actions .btn'),
    async answer(person: PersonDetail) {
      reads.at(-1)?.answer.next(person);
      await settle(fixture);
    },
    async fail(error: unknown) {
      reads.at(-1)?.answer.error(error);
      await settle(fixture);
    },
    async press(name: string) {
      const control = Array.from(
        root.querySelectorAll<HTMLElement>('button, a'),
      ).find((candidate) => said(candidate) === name);
      if (!control) throw new Error(`no control named ${name}`);
      control.click();
      await settle(fixture);
    },
  };
}

describe('PersonPage', () => {
  beforeAll(standInForModalDialogs);
  afterEach(() => document.body.replaceChildren());

  describe('what it shows', () => {
    it('shows the username, display name, e-mail address, Division, Branch, Unit, job title, role, manager and direct reports, and whether the account is active', async () => {
      const { heading, facts, answer, reads } = open();

      expect(reads.map((read) => read.userId)).toEqual([BEN.id]);
      await answer(aDetail());

      expect(heading()).toBe('Ben Thorne');
      expect(facts()).toEqual({
        Username: 'ben.thorne',
        'Display name': 'Ben Thorne',
        'E-mail address': 'ben.thorne@example.org',
        Division: 'DELIVERY',
        'Branch': 'Infrastructure (INF)',
        Unit: 'Services (SVC)',
        'Job title': 'Engineer',
        Manager: 'Aisha Redfern',
        'Direct reports': 'None',
        Role: 'Staff',
        Status: 'Active',
      });
    });

    it('says that the account is locked and that its password is temporary, as lines beneath its status, only where they apply', async () => {
      const { facts, answer } = open();

      await answer(aDetail({ isLocked: true, passwordIsTemporary: true }));

      expect(facts()['Status']).toBe(
        'Active Locked Temporary password',
      );
    });

    it('for a person who has not signed in yet, offers the sign-in link to pass on, and copies the address of the sign-in page', async () => {
      const copied: string[] = [];
      vi.stubGlobal('navigator', {
        ...navigator,
        clipboard: { writeText: async (text: string) => void copied.push(text) },
      });
      try {
        const { root, answer, fixture } = open();
        await answer({ ...aDetail(), isPending: true } as PersonDetail);

        expect(root.querySelector('.pending-next')).toBeNull();
        const copy = Array.from(root.querySelectorAll('button')).find(
          (button) => said(button) === 'Copy sign-in link',
        );
        copy?.click();
        await fixture.whenStable();
        expect(copied).toHaveLength(1);
        expect(new URL(copied[0]).pathname.endsWith('/sign-in')).toBe(true);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('offers no sign-in link for a person who has accepted, nor in the demonstration', async () => {
      const { root, answer } = open();
      await answer(aDetail());

      expect(said(root)).not.toContain('Copy sign-in link');
      expect(root.querySelector('.pending-next')).toBeNull();
    });

    it('marks a retired entry of the person’s place as retired', async () => {
      const { facts, answer } = open();

      await answer(
        aDetail({ unit: LEGACY, place: [LEGACY] }),
      );

      const shown = facts();
      expect(shown).toMatchObject({ Division: 'Legacy (LEG) (retired)' });
      // Only the levels of the path the person holds are listed: no row of "None" for each level beneath.
      expect(Object.keys(shown)).not.toContain('Branch');
      expect(Object.keys(shown)).not.toContain('Unit');
    });

    it('says "None" where no Division or job title is recorded, and "No manager" where there is none', async () => {
      const { facts, answer } = open();

      await answer(
        aDetail({
          unit: null,
          place: [],
          jobTitle: null,
          manager: null,
        }),
      );

      const shown = facts();
      expect(shown).toMatchObject({
        Division: 'None',
        'Job title': 'None',
        Manager: 'No manager',
      });
      // One row says there is no place, not one for every level.
      expect(Object.keys(shown)).not.toContain('Branch');
      expect(Object.keys(shown)).not.toContain('Unit');
    });

    it('names a deactivated manager and marks them as deactivated', async () => {
      const { facts, answer, root } = open();

      await answer(aDetail({ manager: KUMAR }));

      expect(facts()['Manager']).toBe('Kumar Penhale (deactivated)');
      expect(root.querySelector('.facts a')?.getAttribute('href')).toBe(
        `/admin/users/${KUMAR.id}`,
      );
    });

    it('shows a deactivated person by name, with the status in a shape and the word "Deactivated"', async () => {
      const { heading, facts, answer } = open();

      await answer(aDetail({ isActive: false }));

      expect(heading()).toBe('Ben Thorne');
      expect(facts()['Status']).toBe('Deactivated');
    });

    it('lists the direct reports by display name, each a link to their own page, marked where deactivated', async () => {
      const { root, facts, answer } = open(AISHA.id);

      await answer(
        aManagerDetail({
          directReports: [BEN, aRef(9, 'Chet Lyle', undefined, false)],
          directReportCount: 2,
        }),
      );

      expect(facts()['Direct reports']).toBe(
        '2 people Ben Thorne Chet Lyle (deactivated)',
      );
      expect(root.querySelector('.reports a')?.getAttribute('href')).toBe(
        `/admin/users/${BEN.id}`,
      );
    });

    it('with 60 direct reports it lists the 50 it was sent, says that there are 60, and leads to the people list narrowed to them, deactivated people included', async () => {
      const fifty = Array.from({ length: 50 }, (_, i) =>
        aRef(200 + i, `Report ${String(i + 1).padStart(2, '0')}`),
      );
      const { root, answer } = open(AISHA.id);

      await answer(
        aManagerDetail({ directReports: fifty, directReportCount: 60 }),
      );

      expect(root.querySelectorAll('.reports li')).toHaveLength(50);
      expect(
        said(
          root.querySelector('.facts dd p:first-child + ul')
            ?.previousElementSibling,
        ),
      ).toBe(
        '60 people First 50 by name',
      );
      const all = Array.from(root.querySelectorAll('a')).find(
        (a) => said(a) === 'See all 60 people',
      );
      expect(all?.getAttribute('href')).toBe(
        `/admin/users?managerId=${AISHA.id}&status=ALL`,
      );
    });

    it('with every direct report listed there is nothing more to lead to', async () => {
      const { root, answer } = open(AISHA.id);

      await answer(aManagerDetail());

      expect(said(root)).not.toContain('See all');
      expect(said(root)).not.toContain('The first');
    });

    it('has a breadcrumb back to People, and its title carries the person’s name', async () => {
      const { root, answer } = open();

      await answer(aDetail());

      const crumb = root.querySelector('nav[aria-label="Breadcrumb"] a');
      expect(said(crumb)).toBe('People');
      expect(crumb?.getAttribute('href')).toBe('/admin/users');
      expect(TestBed.inject(Title).getTitle()).toBe('Ben Thorne | Larkfield Works | Orbit');
    });

    it('shows nothing about signing in beyond the two derived states', async () => {
      const { root, answer } = open();

      await answer(aDetail({ isLocked: true }));

      expect(said(root)).not.toMatch(
        /attempt|last sign|session|until|minutes/i,
      );
    });
  });

  describe('what the reader may do', () => {
    it('offers "Edit details" and "Reset password" where the server allows them, and nothing more', async () => {
      const { root, actions, answer } = open();

      await answer(aDetail());

      expect(actions()).toEqual(['Edit details', 'Reset password', 'Deactivate']);
      expect(
        root.querySelector('.actions a.btn')?.getAttribute('href'),
      ).toMatch(/\/edit$/);
    });

    it('an HR administrator reading an administrator’s page sees the details without any control, and is told that a super administrator manages the account', async () => {
      const { root, actions, facts, answer } = open(FARAH.id);

      await answer(
        aDetail({
          ...aSummary(FARAH, { role: 'SUPER_ADMIN', manager: null }),
          allowedActions: NOT_MANAGEABLE,
        }),
      );

      expect(facts()['Role']).toBe('Super administrator');
      expect(actions()).toEqual([]);
      expect(root.querySelector('.actions button, .actions select')).toBeNull();
      expect(said(root.querySelector('.actions'))).toBe(
        'Only a super administrator can change this account.',
      );
    });

    it('an administrator’s own page offers no reset of their own password and no way to one', async () => {
      const { root, actions, answer } = open(READER.id);

      await answer(
        aDetail({
          id: READER.id,
          role: 'HR_ADMIN',
          allowedActions: NOT_MANAGEABLE,
        }),
      );

      expect(actions()).toEqual([]);
      expect(said(root.querySelector('.actions'))).toBe(
        'Your own account. Only a super administrator can change it.',
      );
      // The demonstration has no passwords, so there is no way to one.
      expect(root.querySelector('.actions a.link')).toBeNull();
    });

    it('a super administrator’s own page offers the edit of their details and no reset', async () => {
      const { root, actions, answer } = open(READER.id);

      await answer(
        aDetail({
          id: READER.id,
          role: 'SUPER_ADMIN',
          allowedActions: { ...NOT_MANAGEABLE, canChangeDetails: true },
        }),
      );

      expect(actions()).toEqual(['Edit details']);
      expect(said(root.querySelector('.actions p'))).toBe(
        'Your own account.',
      );
    });

    it('has no control that deletes a person', async () => {
      const { root, answer } = open();

      await answer(aDetail());

      expect(allSaid(root, 'button, a').join(' ')).not.toMatch(
        /delete|remove/i,
      );
    });

    it('never changes a role by a selection alone: nothing is asked until the button is pressed', async () => {
      const { root, answer, roles, fixture } = open();

      await answer(aDetail());
      const select = root.querySelector<HTMLSelectElement>(
        'form.role-change select',
      );
      select?.dispatchEvent(new Event('change', { bubbles: true }));
      await settle(fixture);

      expect(root.querySelectorAll('select')).toHaveLength(1);
      expect(roles).toHaveLength(0);
    });
  });

  describe('resetting a password', () => {
    const MARKER = 'Marker-Temporary-Pass-0003';
    const reset = (): TemporaryPasswordResult => ({
      person: aDetail({ passwordIsTemporary: true }),
      temporaryPassword: MARKER,
    });

    /** Opens the person, asks for a reset and confirms it in the dialog. */
    async function confirmReset() {
      const page = open();
      await page.answer(aDetail());
      await page.press('Reset password');
      const dialog = page.root.querySelector('dialog[open]');
      const asked = said(dialog?.querySelector('h2'));
      dialog
        ?.querySelector<HTMLButtonElement>('.modal-actions button')
        ?.click();
      await settle(page.fixture);
      return {
        ...page,
        asked,
        dialog: () => page.root.querySelector('dialog[open]'),
        resetButton: () =>
          Array.from(page.root.querySelectorAll('.actions button')).find(
            (button) => said(button) === 'Reset password',
          ),
        notice: () => allSaid(page.root, '.actions [role="alert"] p'),
        async refuse(error: unknown) {
          page.resets.at(-1)?.error(error);
          await settle(page.fixture);
        },
      };
    }

    it('sends nothing until the dialog that says the person will be signed out everywhere is confirmed', async () => {
      const page = open();
      await page.answer(aDetail());

      await page.press('Reset password');

      expect(page.resets).toHaveLength(0);
      expect(said(page.root.querySelector('dialog[open] h2'))).toBe(
        'Reset Ben Thorne’s password?',
      );
      await page.press('Keep the current password');
      expect(page.resets).toHaveLength(0);
    });

    it('on confirming, the dialog closes, the reset is asked for once, and the action is busy until the server answers', async () => {
      const { resets, dialog, resetButton, asked } = await confirmReset();

      expect(asked).toBe('Reset Ben Thorne’s password?');
      expect(resets).toHaveLength(1);
      expect(dialog()).toBeNull();
      expect(resetButton()?.getAttribute('aria-busy')).toBe('true');
    });

    it('says that the password is temporary only after the server has answered, and then shows the temporary password once', async () => {
      const { facts, resets, fixture, dialog } = await confirmReset();
      expect(facts()['Status']).toBe('Active');

      resets[0].next(reset());
      await settle(fixture);

      expect(facts()['Status']).toBe(
        'Active Temporary password',
      );
      expect(said(dialog()?.querySelector('h2'))).toBe(
        'Temporary password for Ben Thorne',
      );
      expect(allSaid(dialog() as Element, 'dd')).toEqual(['ben.thorne', MARKER]);
    });

    it('after "I have passed it on" the password is nowhere on the page, and cannot be had again', async () => {
      const { resets, fixture, root, press, dialog } = await confirmReset();
      resets[0].next(reset());
      await settle(fixture);

      await press('I have passed it on');

      expect(root.innerHTML).not.toContain(MARKER);
      expect(dialog()).toBeNull();
    });

    it.each([
      [
        'a deactivated account says to reactivate it',
        new ApiFailure(409, 'CONFLICT', 'Conflict.', undefined, 'req-1'),
        [
          'This account is deactivated, so its password cannot be reset.',
          'Reactivate the account first.',
        ],
      ],
      [
        'too many resets say how long to wait',
        new ApiFailure(
          429,
          'RATE_LIMITED',
          'Slow down.',
          { retryAfterSeconds: 30 },
          'req-2',
        ),
        [
          'Too many requests in a short time.',
          'Wait 30 seconds, then try again.',
        ],
      ],
      [
        'an account the reader may not manage says who can',
        new ApiFailure(
          403,
          'ACCOUNT_NOT_MANAGEABLE',
          'No.',
          undefined,
          'req-3',
        ),
        [
          'Only a super administrator can manage this account.',
          'Nothing has changed.',
        ],
      ],
      [
        'one’s own account says that nothing has changed',
        new ApiFailure(403, 'OWN_ACCOUNT', 'No.', undefined, 'req-4'),
        [
          'You cannot do this to your own account.',
          'Nothing has changed.',
        ],
      ],
      [
        'an unexpected failure gives its request identifier',
        new ApiFailure(500, 'INTERNAL_ERROR', 'Broken.', undefined, 'req-5'),
        [
          'The password could not be reset.',
          'Try again. If it keeps happening, quote this reference: req-5.',
        ],
      ],
      [
        'an answer lost on the way says that the outcome is not known, and what to do',
        new NoAnswer(),
        [
          'It is not known whether the password was reset.',
          'If this page now shows a temporary password, reset it again to see the new one.',
        ],
      ],
    ])(
      '%s, beside the action; no password is shown, and the person is read again',
      async (_what, error, words) => {
        const { refuse, notice, root, reads, resetButton, dialog } =
          await confirmReset();

        await refuse(error);

        expect(notice()).toEqual(words);
        expect(dialog()).toBeNull();
        expect(root.querySelector('app-temporary-password')).toBeNull();
        expect(resetButton()?.getAttribute('aria-busy')).toBeNull();
        expect(reads).toHaveLength(2);
      },
    );

    it('after a refusal the person is shown as the server now has them, and nothing as changed by guesswork', async () => {
      const { refuse, facts, answer, actions } = await confirmReset();
      await refuse(
        new ApiFailure(409, 'CONFLICT', 'Conflict.', undefined, 'req-1'),
      );
      expect(facts()['Status']).toBe('Active');

      await answer(
        aDetail({
          isActive: false,
          allowedActions: { ...NOT_MANAGEABLE, canReactivate: true },
        }),
      );

      expect(facts()['Status']).toBe('Deactivated');
      expect(actions()).toEqual(['Reactivate']);
    });

    it('says nothing when the session has ended: the dialog is its message, and the action can be taken again', async () => {
      const { refuse, notice, resetButton } = await confirmReset();

      await refuse(
        new ApiFailure(401, 'UNAUTHENTICATED', 'Signed out.', undefined, 'r'),
      );

      expect(notice()).toEqual([]);
      expect(resetButton()?.getAttribute('aria-busy')).toBeNull();
    });

    it('never writes the password to the console, an address or storage', async () => {
      const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
        (level) => vi.spyOn(console, level).mockImplementation(() => undefined),
      );
      const { resets, fixture, press } = await confirmReset();
      resets[0].next(reset());
      await settle(fixture);
      await press('I have passed it on');

      for (const spy of spies) {
        expect(JSON.stringify(spy.mock.calls)).not.toContain(MARKER);
        spy.mockRestore();
      }
      expect(location.href).not.toContain(MARKER);
      expect(
        JSON.stringify({ ...localStorage, ...sessionStorage }),
      ).not.toContain(MARKER);
    });
  });

  describe('its states', () => {
    it('stands a placeholder for the heading while the person is read, and shows nobody', () => {
      const { root } = open();

      expect(root.querySelector('h1')).toBeNull();
      expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(root.querySelector('.facts, .actions')).toBeNull();
    });

    it('a person the directory does not have: "Person not found", with a link to People', async () => {
      const { root, heading, fail } = open();

      await fail(
        new ApiFailure(404, 'NOT_FOUND', 'Nobody.', undefined, 'req-1'),
      );

      expect(heading()).toBe('People');
      expect(said(root.querySelector('app-empty-state .item'))).toBe(
        'Person not found',
      );
      expect(
        root.querySelector('app-empty-state a')?.getAttribute('href'),
      ).toBe('/admin/users');
    });

    it('an address that is not an identifier in form is the not-found state, and the server is not asked', () => {
      const { root, reads } = open('new-person');

      expect(reads).toHaveLength(0);
      expect(said(root)).toContain('Person not found');
    });

    it('a failed read says what happened, with the request identifier, and offers to try again', async () => {
      const { root, fail, press, reads } = open();

      await fail(
        new ApiFailure(500, 'INTERNAL_ERROR', 'Broken.', undefined, 'req-8'),
      );

      expect(allSaid(root, '[role="alert"] p')).toEqual([
        'This person could not be loaded.',
        'Try again. If it keeps happening, quote this reference: req-8.',
      ]);
      await press('Try again');
      expect(reads).toHaveLength(2);
    });

    it('reads again when the address names another person, and never shows the one under the other’s address', async () => {
      const { fixture, root, reads, answer } = open();
      await answer(aDetail());

      fixture.componentRef.setInput('userId', AISHA.id);
      await settle(fixture);

      expect(reads.map((read) => read.userId)).toEqual([BEN.id, AISHA.id]);
      expect(root.querySelector('.facts')).toBeNull();
    });
  });
  describe('taking a person out, and asking them back', () => {
    const pendingDetail = () =>
      ({ ...aDetail(), isPending: true }) as PersonDetail;

    it('offers "Deactivate" for an active person only where the server allows it', async () => {
      const { actions, answer } = open();
      await answer(aDetail({ allowedActions: NOT_MANAGEABLE }));
      expect(actions()).toEqual([]);
    });

    it('calls it "Withdraw invitation" for a person who has not joined yet', async () => {
      const { actions, answer } = open();
      await answer(pendingDetail());
      expect(actions()).toContain('Withdraw invitation');
      expect(actions()).not.toContain('Deactivate');
    });

    it('asks once before anything is sent, and "Keep" sends nothing', async () => {
      const { root, answer, press, deactivations } = open();
      await answer(aDetail());

      await press('Deactivate');
      expect(deactivations).toHaveLength(0);
      expect(said(root.querySelector('.ask'))).toContain(
        'Deactivate Ben Thorne? They can no longer sign in here',
      );
      await press('Keep');
      expect(root.querySelector('.ask')).toBeNull();
      expect(deactivations).toHaveLength(0);
    });

    it('on confirming, asks the server once and shows the person as it then has them, with the way back', async () => {
      const { root, answer, press, deactivations, actions, fixture } = open();
      await answer(aDetail());

      await press('Deactivate');
      await press('Yes, deactivate');
      expect(deactivations.map(({ userId }) => userId)).toEqual([BEN.id]);
      deactivations[0].answer.next(
        aDetail({
          isActive: false,
          allowedActions: {
            ...NOT_MANAGEABLE,
            canReactivate: true,
          },
        }),
      );
      deactivations[0].answer.complete();
      await settle(fixture);

      expect(root.querySelector('.ask')).toBeNull();
      expect(actions()).toEqual(['Reactivate']);
    });

    it('says why beside the action where the server refuses, and reads the person again', async () => {
      const { root, answer, press, deactivations, reads, fixture } = open();
      await answer(aDetail());

      await press('Deactivate');
      await press('Yes, deactivate');
      deactivations[0].answer.error(
        new ApiFailure(409, 'LAST_SUPER_ADMIN', 'The last one.', undefined, 'req-9'),
      );
      await settle(fixture);

      expect(allSaid(root, '.active-said p')[0]).toBe(
        'This would leave the organisation without an active super administrator.',
      );
      expect(reads).toHaveLength(2);
    });

    it('"Reactivate" asks the server at once and shows the person as it then has them', async () => {
      const { answer, press, reactivations, actions, fixture } = open();
      await answer(
        aDetail({
          isActive: false,
          allowedActions: { ...NOT_MANAGEABLE, canReactivate: true },
        }),
      );

      await press('Reactivate');
      expect(reactivations.map(({ userId }) => userId)).toEqual([BEN.id]);
      reactivations[0].answer.next({
        person: aDetail(),
        temporaryPassword: null,
      });
      reactivations[0].answer.complete();
      await settle(fixture);

      expect(actions()).toContain('Deactivate');
      expect(actions()).not.toContain('Reactivate');
    });
  });

  describe('changing a person’s role', () => {
    const control = (root: HTMLElement) => ({
      select: root.querySelector<HTMLSelectElement>('form.role-change select'),
      button: root.querySelector<HTMLButtonElement>('form.role-change button'),
    });

    it('offers the roles the server says the reader may give, and no other', async () => {
      const { root, answer } = open();
      await answer(
        aDetail({
          allowedActions: {
            ...aDetail().allowedActions,
            assignableRoles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
          },
        }),
      );

      const { select, button } = control(root);
      expect(
        Array.from(select?.options ?? [], (option) => option.textContent?.trim()),
      ).toEqual(['Super administrator', 'HR administrator', 'Manager']);
      expect(said(button)).toBe('Change role');
      expect(
        said(root.querySelector(`label[for="${select?.id}"]`)),
      ).toBe('Change role to');
    });

    it('offers nothing where the reader may give no role', async () => {
      const { root, answer } = open();
      await answer(aDetail({ allowedActions: NOT_MANAGEABLE }));

      expect(root.querySelector('form.role-change')).toBeNull();
    });

    it('asks for the role chosen, and shows the person as the server then has them', async () => {
      const { root, answer, roles, facts, fixture } = open();
      await answer(aDetail());

      control(root).button?.click();
      await settle(fixture);
      expect(roles.map(({ userId, role }) => ({ userId, role }))).toEqual([
        { userId: BEN.id, role: 'MANAGER' },
      ]);
      roles[0].answer.next(
        aDetail({
          role: 'MANAGER',
          allowedActions: { ...aDetail().allowedActions, assignableRoles: ['STAFF'] },
        }),
      );
      roles[0].answer.complete();
      await settle(fixture);

      expect(facts()['Role']).toContain('Manager');
      expect(
        Array.from(control(root).select?.options ?? [], (option) =>
          option.textContent?.trim(),
        ),
      ).toEqual(['Staff']);
    });

    it('says why beside the control where the change is refused, and reads the person again', async () => {
      const { root, answer, roles, reads, fixture } = open();
      await answer(aDetail());

      control(root).button?.click();
      await settle(fixture);
      roles[0].answer.error(
        new ApiFailure(409, 'LAST_SUPER_ADMIN', 'The last one.', undefined, 'req-9'),
      );
      await settle(fixture);

      expect(allSaid(root, '.role-said p')).toEqual([
        'This would leave the organisation without an active super administrator.',
        'Make another person a super administrator first.',
      ]);
      expect(reads).toHaveLength(2);
    });
  });
});
