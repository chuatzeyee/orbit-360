import { DOCUMENT } from '@angular/common';
import {
  Injectable,
  InjectionToken,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import type { PublicConfiguration, SignedInPerson } from '@orbit360/contract';
import {
  BehaviorSubject,
  Observable,
  Subject,
  filter,
  firstValueFrom,
  map,
  of,
} from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { SUPPORT_CONTACT } from '../layout/support-contact';
import { AUTH_PROVIDERS, type AuthProvider } from './auth-provider';
import { refusalOf } from './refusal';
import { SIGN_IN_PATH } from './return-address';
import { HERE } from '../tenant/here';

/**
 * What the web client knows about who is signed in: four states and no fifth (plan
 * identity). `UNKNOWN` and `UNAVAILABLE` show no person, no navigation and no
 * page. There is no stand-in person in any build.
 */
export type SessionState =
  | { readonly kind: 'UNKNOWN' }
  | { readonly kind: 'UNAVAILABLE' }
  | { readonly kind: 'SIGNED_OUT' }
  | { readonly kind: 'SIGNED_IN'; readonly person: SignedInPerson };

const UNKNOWN: SessionState = { kind: 'UNKNOWN' };

/**
 * An address of the application as the browser must load it: read against the page's
 * base address, so that it stays inside the folder the application is served from.
 * An address that would leave that folder or that origin, however it is written, is
 * answered with the application itself: this is the last thing between a link and
 * the browser's address bar.
 */
export function addressUnderBase(address: string, baseUri: string): string {
  const base = new URL(baseUri);
  const home = new URL('.', base);
  const inside = address.startsWith('/') ? address.slice(1) : address;
  if (inside.startsWith('/') || address.includes('\\')) {
    return home.href;
  }
  let url: URL;
  try {
    url = new URL(inside, home);
  } catch {
    return home.href;
  }
  return url.origin === home.origin && url.pathname.startsWith(home.pathname)
    ? url.href
    : home.href;
}

/**
 * Loads an address of this place afresh, or this one when none is given, which discards everything
 * the page held without any page having to clear its own. Replaced in tests.
 */
export const FRESH_LOAD = new InjectionToken<(address?: string) => void>(
  'fresh load',
  {
    providedIn: 'root',
    factory: () => {
      const document = inject(DOCUMENT);
      const { location } = document;
      const { place } = inject(HERE);
      // An address is read inside this page's place: an organisation's pages stay the organisation's.
      const base = () => new URL(place.routerBase, document.baseURI).href;
      return (address) =>
        address
          ? location.assign(addressUnderBase(address, base()))
          : location.reload();
    },
  },
);

/**
 * Who is signed in, established once for each page load by asking the server, which is
 * the only thing that knows. Nothing is kept where a script could read it
 * after the page is closed.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly api = inject(ApiClientService);
  private readonly injector = inject(Injector);
  private readonly providers = inject(AUTH_PROVIDERS);
  private readonly supportContact = inject(SUPPORT_CONTACT);
  private readonly freshLoad = inject(FRESH_LOAD);

  private readonly states = new BehaviorSubject<SessionState>(UNKNOWN);
  private readonly restorations = new Subject<void>();
  private readonly held = signal(false);
  private readonly signedInAgain = signal(false);
  private readonly beingDiscarded = signal(false);
  private readonly provided = signal<AuthProvider | null>(null);
  private asking: Promise<void> | null = null;

  readonly state = toSignal(this.states, { requireSync: true });

  /** The signed-in person as the server sent them; the role here is the only one used. */
  readonly person = computed(() => {
    const state = this.state();
    return state.kind === 'SIGNED_IN' ? state.person : null;
  });

  /** The provider the public configuration names; null until that is known. */
  readonly provider = this.provided.asReadonly();

  /**
   * True from the moment a signed-in page is refused as unauthenticated until the same
   * person has signed in again in the dialog. A form sends no save while it is true.
   */
  readonly ended = this.held.asReadonly();

  /** The person has signed in again in the dialog with a temporary password, and must replace it there. */
  readonly replacingPassword = computed(
    () =>
      this.held() &&
      this.signedInAgain() &&
      !!this.person()?.passwordIsTemporary,
  );

  /** Another person has taken the page over: a form's "leave this page?" prompt stands down. */
  readonly discarding = this.beingDiscarded.asReadonly();

  /** Emits once when the same person has signed in again: the page may send what it kept. */
  readonly restored: Observable<void> = this.restorations.asObservable();

  /** When the page last saved, where it has said so; cleared when the person moves to another page. */
  readonly lastSavedAt = signal<Date | null>(null);

  constructor() {
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.lastSavedAt.set(null));
  }

  /** Asks the server who is signed in, once; every caller shares the answer. */
  establish(): Promise<void> {
    this.asking ??= this.ask();
    return this.asking;
  }

  /**
   * The signed-in person, or null when nobody is. It settles only when that is known:
   * while it is not, or cannot be found out, a guard that awaits it decides nothing.
   */
  whenKnown(): Promise<SignedInPerson | null> {
    void this.establish();
    return firstValueFrom(
      this.states.pipe(
        filter(({ kind }) => kind === 'SIGNED_IN' || kind === 'SIGNED_OUT'),
        map((state) => (state.kind === 'SIGNED_IN' ? state.person : null)),
      ),
    );
  }

  /** "Try again", after the sign-in could not be checked. */
  tryAgain(): void {
    if (this.state().kind !== 'UNAVAILABLE') {
      return;
    }
    this.states.next(UNKNOWN);
    this.asking = null;
    void this.establish();
  }

  /**
   * A provider's form has signed a person in, or replaced their password. Where a
   * session had ended, the same person gets the page back as it was; a different
   * person gets none of it, and the address is loaded afresh for them.
   */
  accept(person: SignedInPerson): void {
    const before = this.person();
    if (this.held() && before && before.id !== person.id) {
      this.discard();
      return;
    }
    this.states.next({ kind: 'SIGNED_IN', person });
    if (!this.held()) {
      return;
    }
    this.signedInAgain.set(true);
    if (!person.passwordIsTemporary) {
      this.held.set(false);
      this.signedInAgain.set(false);
      this.restorations.next();
    }
  }

  /** A signed-in page was refused as unauthenticated. Only the first such refusal changes anything. */
  sessionEnded(): void {
    if (this.person()) {
      this.held.set(true);
      this.signedInAgain.set(false);
    }
  }

  /**
   * Reads the identity again. The same person is shown as the server now has them;
   * anyone else, or nobody, means the page is not theirs and is discarded.
   */
  async refresh(): Promise<void> {
    const before = this.person();
    if (!before || this.held()) {
      return;
    }
    let now: SignedInPerson | null;
    try {
      now = await firstValueFrom(this.api.get<SignedInPerson>('/users/me'));
    } catch (error) {
      if (refusalOf(error).code !== 'UNAUTHENTICATED') {
        return;
      }
      now = null;
    }
    if (now?.id === before.id) {
      this.states.next({ kind: 'SIGNED_IN', person: now });
    } else {
      this.discard();
    }
  }

  /**
   * Ends the session on the server, then loads the sign-in page afresh. It rejects when
   * the server could not be reached: the person is then still signed in, and is told so.
   */
  async signOut(): Promise<void> {
    try {
      await firstValueFrom(this.provided()?.signOut() ?? of(null));
    } catch (error) {
      // Already signed out is signed out.
      if (refusalOf(error).code !== 'UNAUTHENTICATED') {
        throw error;
      }
    }
    this.freshLoad(SIGN_IN_PATH);
  }

  private async ask(): Promise<void> {
    try {
      const [configuration, person] = await Promise.all([
        firstValueFrom(this.api.get<PublicConfiguration>('/public-config')),
        firstValueFrom(this.api.get<SignedInPerson>('/users/me')).catch(
          nobodyIfSignedOut,
        ),
      ]);
      const provider = this.providers[configuration.signInProvider];
      if (!provider) {
        throw new Error('This build holds no such sign-in provider.');
      }
      this.provided.set(this.injector.get(provider));
      this.supportContact.set(configuration.supportContact);
      this.states.next(
        person ? { kind: 'SIGNED_IN', person } : { kind: 'SIGNED_OUT' },
      );
    } catch {
      // Whatever went wrong, nobody is treated as signed in.
      this.states.next({ kind: 'UNAVAILABLE' });
    }
  }

  private discard(): void {
    this.beingDiscarded.set(true);
    this.freshLoad();
  }
}

function nobodyIfSignedOut(error: unknown): null {
  if (refusalOf(error).code === 'UNAUTHENTICATED') {
    return null;
  }
  throw error;
}
