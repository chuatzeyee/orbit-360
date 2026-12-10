import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type {
  PublicConfiguration,
  SignedInPerson,
  UserId,
} from '@orbit360/contract';
import { Observable, Subject, of, throwError } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { SUPPORT_CONTACT } from '../layout/support-contact';
import { AUTH_PROVIDERS, type AuthProvider } from './auth-provider';
import { FRESH_LOAD, SessionService } from './session.service';
import {
  LOCAL_CONFIGURATION,
  NO_ANSWER,
  aPerson,
  refused,
} from './session.testing';

const signOutCalls: Subject<unknown>[] = [];

@Injectable()
class StandInProvider implements AuthProvider {
  readonly signInForm = class {} as unknown as AuthProvider['signInForm'];
  readonly changePasswordForm = null;
  signOut(): Observable<unknown> {
    const call = new Subject<unknown>();
    signOutCalls.push(call);
    return call;
  }
}

interface Answers {
  me: Observable<SignedInPerson>;
  configuration: Observable<PublicConfiguration>;
}

function setUp(first: Partial<Answers> = {}) {
  const answers: Answers = {
    me: of(aPerson()),
    configuration: of(LOCAL_CONFIGURATION),
    ...first,
  };
  const get = vi.fn((path: string) =>
    path === '/users/me' ? answers.me : answers.configuration,
  );
  const freshLoad = vi.fn();
  signOutCalls.length = 0;
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', children: [] }]),
      StandInProvider,
      { provide: ApiClientService, useValue: { get } },
      { provide: AUTH_PROVIDERS, useValue: { LOCAL: StandInProvider } },
      { provide: FRESH_LOAD, useValue: freshLoad },
    ],
  });
  const session = TestBed.inject(SessionService);
  const asked = (path: string) =>
    get.mock.calls.filter(([called]) => called === path).length;
  return { session, answers, asked, freshLoad };
}

/** Whether a promise has settled by the time everything already queued has run. */
async function settled(promise: Promise<unknown>): Promise<boolean> {
  let done = false;
  void promise.then(() => (done = true));
  await new Promise((resolve) => setTimeout(resolve));
  return done;
}

describe('SessionService', () => {
  describe('establishing who is signed in', () => {
    it('knows nobody and decides nothing until the server has answered', async () => {
      const me = new Subject<SignedInPerson>();
      const { session } = setUp({ me });

      const known = session.whenKnown();

      expect(session.state().kind).toBe('UNKNOWN');
      expect(session.person()).toBeNull();
      expect(await settled(known)).toBe(false);

      me.next(aPerson());
      me.complete();

      expect(await known).toEqual(aPerson());
      expect(session.state()).toEqual({ kind: 'SIGNED_IN', person: aPerson() });
    });

    it('asks once, however many callers wait for the answer', async () => {
      const { session, asked } = setUp();

      await Promise.all([
        session.whenKnown(),
        session.whenKnown(),
        session.establish(),
      ]);
      await session.whenKnown();

      expect(asked('/users/me')).toBe(1);
      expect(asked('/public-config')).toBe(1);
    });

    it('takes an unauthenticated answer to mean that nobody is signed in', async () => {
      const { session } = setUp({
        me: throwError(() => refused('UNAUTHENTICATED')),
      });

      expect(await session.whenKnown()).toBeNull();
      expect(session.state().kind).toBe('SIGNED_OUT');
    });

    it.each([
      ['no answer', NO_ANSWER],
      ['a failure of the server', refused('INTERNAL_ERROR')],
      ['a refusal that is not about the session', refused('FORBIDDEN')],
    ])(
      'treats %s as not known, and never as a person',
      async (_what, failure) => {
        const { session } = setUp({ me: throwError(() => failure) });

        const known = session.whenKnown();
        await session.establish();

        expect(session.state().kind).toBe('UNAVAILABLE');
        expect(session.person()).toBeNull();
        expect(await settled(known)).toBe(false);
      },
    );

    it('asks again on Try again, and lets the waiting navigation go on', async () => {
      const { session, answers, asked } = setUp({
        me: throwError(() => NO_ANSWER),
      });
      const known = session.whenKnown();
      await session.establish();

      answers.me = of(aPerson({ role: 'HR_ADMIN' }));
      session.tryAgain();

      expect((await known)?.role).toBe('HR_ADMIN');
      expect(asked('/users/me')).toBe(2);
    });

    it('writes nothing to the storage that scripts can read', async () => {
      const written = vi.spyOn(Storage.prototype, 'setItem');
      const { session } = setUp();

      await session.whenKnown();
      session.accept(aPerson({ displayName: 'Kolby J. W.' }));

      expect(written).not.toHaveBeenCalled();
      expect(document.cookie).toBe('');
    });
  });

  describe('the public configuration', () => {
    it('takes the provider the configuration names', async () => {
      const { session } = setUp();

      await session.whenKnown();

      expect(session.provider()).toBeInstanceOf(StandInProvider);
    });

    it('cannot check the sign-in under a provider this build does not hold', async () => {
      const { session } = setUp({
        configuration: of({ ...LOCAL_CONFIGURATION, signInProvider: 'SSO' }),
      });

      await session.establish();

      expect(session.state().kind).toBe('UNAVAILABLE');
      expect(session.provider()).toBeNull();
    });

    it('cannot check the sign-in when the configuration does not answer', async () => {
      const { session } = setUp({ configuration: throwError(() => NO_ANSWER) });

      await session.establish();

      expect(session.state().kind).toBe('UNAVAILABLE');
    });

    it('gives the shell the configured support contact, or none', async () => {
      const { session } = setUp({
        configuration: of({
          ...LOCAL_CONFIGURATION,
          supportContact: 'the HR service desk',
        }),
      });
      const contact = TestBed.inject(SUPPORT_CONTACT);
      expect(contact()).toBeNull();

      await session.whenKnown();

      expect(contact()).toBe('the HR service desk');
    });
  });

  describe('a session that ends while a page is open', () => {
    async function signedIn(person = aPerson()) {
      const context = setUp({ me: of(person) });
      await context.session.whenKnown();
      const restored = vi.fn();
      context.session.restored.subscribe(restored);
      return { ...context, restored };
    }

    it('is said to have ended once, however many refusals arrive', async () => {
      const { session } = await signedIn();
      expect(session.ended()).toBe(false);

      for (let refusal = 0; refusal < 5; refusal++) {
        session.sessionEnded();
      }

      expect(session.ended()).toBe(true);
      expect(session.person()).toEqual(aPerson());
    });

    it('opens nothing for a refusal on first load, when nobody was signed in', async () => {
      const { session } = setUp({
        me: throwError(() => refused('UNAUTHENTICATED')),
      });
      await session.whenKnown();

      session.sessionEnded();

      expect(session.ended()).toBe(false);
    });

    it('tells the page once when the same person has signed in again', async () => {
      const { session, restored, freshLoad } = await signedIn();
      session.sessionEnded();

      session.accept(aPerson({ displayName: 'Kolby Jay Webb (renamed)' }));

      expect(session.ended()).toBe(false);
      expect(restored).toHaveBeenCalledTimes(1);
      expect(session.person()?.displayName).toBe('Kolby Jay Webb (renamed)');
      expect(freshLoad).not.toHaveBeenCalled();
    });

    it('tells the page nothing when another person signs in, and loads the address afresh', async () => {
      const { session, restored, freshLoad } = await signedIn();
      session.sessionEnded();

      session.accept(
        aPerson({ id: 'u-2' as UserId, displayName: 'Priya Norwood' }),
      );

      expect(restored).not.toHaveBeenCalled();
      expect(session.discarding()).toBe(true);
      expect(session.ended()).toBe(true);
      expect(freshLoad).toHaveBeenCalledExactlyOnceWith();
    });

    it('holds the page until a temporary password has been replaced', async () => {
      const { session, restored } = await signedIn();
      session.sessionEnded();

      session.accept(aPerson({ passwordIsTemporary: true }));

      expect(session.ended()).toBe(true);
      expect(session.replacingPassword()).toBe(true);
      expect(restored).not.toHaveBeenCalled();

      session.accept(aPerson({ passwordIsTemporary: false }));

      expect(session.ended()).toBe(false);
      expect(session.replacingPassword()).toBe(false);
      expect(restored).toHaveBeenCalledTimes(1);
    });

    it('asks for the sign-in again if the new session ends before the password is replaced', async () => {
      const { session } = await signedIn();
      session.sessionEnded();
      session.accept(aPerson({ passwordIsTemporary: true }));

      session.sessionEnded();

      expect(session.replacingPassword()).toBe(false);
      expect(session.ended()).toBe(true);
    });

    it('does not ask a person held at the change-password step to replace it before they have signed in again', async () => {
      const { session } = await signedIn(
        aPerson({ passwordIsTemporary: true }),
      );

      session.sessionEnded();

      expect(session.replacingPassword()).toBe(false);
    });

    it('accepts a sign-in at the sign-in page without telling any page', async () => {
      const { session } = setUp({
        me: throwError(() => refused('UNAUTHENTICATED')),
      });
      await session.whenKnown();
      const restored = vi.fn();
      session.restored.subscribe(restored);

      session.accept(aPerson());

      expect(session.state()).toEqual({ kind: 'SIGNED_IN', person: aPerson() });
      expect(restored).not.toHaveBeenCalled();
    });

    it('keeps the time a page last saved until the person moves to another page', async () => {
      const { session } = await signedIn();
      const at = new Date('2026-11-26T10:42:00+08:00');

      session.lastSavedAt.set(at);
      expect(session.lastSavedAt()).toBe(at);

      await TestBed.inject(Router).navigateByUrl('/elsewhere');

      expect(session.lastSavedAt()).toBeNull();
    });
  });

  describe('signing out', () => {
    it('asks the provider, then loads the sign-in page afresh', async () => {
      const { session, freshLoad } = setUp();
      await session.whenKnown();

      const done = session.signOut();
      expect(freshLoad).not.toHaveBeenCalled();
      signOutCalls[0].next(null);
      signOutCalls[0].complete();
      await done;

      expect(freshLoad).toHaveBeenCalledExactlyOnceWith('/sign-in');
    });

    it('goes to the sign-in page when the session had already ended', async () => {
      const { session, freshLoad } = setUp();
      await session.whenKnown();

      const done = session.signOut();
      signOutCalls[0].error(refused('UNAUTHENTICATED'));
      await done;

      expect(freshLoad).toHaveBeenCalledExactlyOnceWith('/sign-in');
    });

    it('does not pretend when the server cannot be reached: the person is still signed in', async () => {
      const { session, freshLoad } = setUp();
      await session.whenKnown();

      const done = session.signOut();
      signOutCalls[0].error(NO_ANSWER);

      await expect(done).rejects.toBe(NO_ANSWER);
      expect(freshLoad).not.toHaveBeenCalled();
      expect(session.person()).toEqual(aPerson());
    });
  });

  describe('reading the identity again', () => {
    it('takes the role the server now gives', async () => {
      const { session, answers } = setUp();
      await session.whenKnown();

      answers.me = of(aPerson({ role: 'HR_ADMIN' }));
      await session.refresh();

      expect(session.person()?.role).toBe('HR_ADMIN');
    });

    it.each([
      ['nobody', throwError(() => refused('UNAUTHENTICATED'))],
      ['another person', of(aPerson({ id: 'u-2' as UserId }))],
    ])(
      'discards the page when %s is signed in now',
      async (_who, me) => {
        const { session, answers, freshLoad } = setUp();
        await session.whenKnown();

        answers.me = me;
        await session.refresh();

        expect(session.discarding()).toBe(true);
        expect(freshLoad).toHaveBeenCalledExactlyOnceWith();
      },
    );

    it('leaves the page as it is when the server cannot be reached', async () => {
      const { session, answers, freshLoad } = setUp();
      await session.whenKnown();

      answers.me = throwError(() => NO_ANSWER);
      await session.refresh();

      expect(session.person()).toEqual(aPerson());
      expect(freshLoad).not.toHaveBeenCalled();
    });
  });
});
