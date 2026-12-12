import { signal } from '@angular/core';
import { FREE_SERVICE_LIMITS } from '@orbit360/contract';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type {
  AccountSession,
  ApiResult,
  PlatformApi,
} from '../core/backend/platform/platform-api';
import {
  CALL_ACCOUNT,
  PlatformSessionStore,
} from '../core/platform/platform-session.store';
import { GO_TO_PLACE, HERE, type Here } from '../core/tenant/here';
import { addressOf, type TenantForm } from '../core/tenant/tenant-address';
import { LOGO_STUDIO, type LogoStudio } from './logo-pick';
import {
  LOGO_SAVE_LIMIT,
  RegisterPage,
  SLUG_CHECK_PAUSE,
} from './register.page';

// jsdom has no modal dialog: stood in as the element being open.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

/** A browser that opens any file as a picture and draws it as a small PNG. */
const studio: LogoStudio = {
  open: async () => ({
    source: {} as CanvasImageSource,
    width: 300,
    height: 300,
    vector: false,
    close: () => undefined,
  }),
  paint: () => undefined,
  png: async () => new Uint8Array([137, 80, 78, 71]),
};
/** The four bytes above, as the database is sent them. */
const LOGO_BASE64 = 'iVBORw==';

// The page calls the account's functions through this module: stood in whole.
const api = {
  platformStatus: vi.fn(),
  slugAvailable: vi.fn(),
  createWorkspace: vi.fn(),
  saveWorkspaceLogo: vi.fn(),
};
const callAccount = <T>(call: (api: PlatformApi) => Promise<ApiResult<T>>) =>
  call(api as unknown as PlatformApi);

const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data });
const refusedWith = (
  platformCode: string | null,
  code = 'CONFLICT',
  details: unknown = null,
): ApiResult<never> => ({
  ok: false,
  code,
  platformCode,
  message: 'The database’s own sentence.',
  details,
});

const account = (more: Partial<AccountSession> = {}): AccountSession => ({
  email: 'founder@example.test',
  emailVerified: true,
  displayName: 'Founder',
  memberships: [],
  invitations: [],
  declinedCount: 0,
  canCreateWorkspace: true,
  cannotCreateReason: null,
  ...more,
});

const PAGES = 'https://host.example/orbit-360/';
function hereIn(form: TenantForm, address: string, base = PAGES): Here {
  const location = new URL(address);
  return {
    place: { slug: null, routerBase: '/' },
    form,
    addressOf: (slug, path) => addressOf(slug, path, location, base, form),
  };
}

async function render({
  session = account() as AccountSession | null,
  here = hereIn({ kind: 'path' }, `${PAGES}register`),
} = {}) {
  const goToPlace = vi.fn();
  const load = vi.fn(async () => ok(session));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SLUG_CHECK_PAUSE, useValue: 0 },
      { provide: LOGO_SAVE_LIMIT, useValue: 40 },
      { provide: LOGO_STUDIO, useValue: studio },
      { provide: CALL_ACCOUNT, useValue: callAccount },
      { provide: GO_TO_PLACE, useValue: goToPlace },
      { provide: HERE, useValue: here },
      {
        provide: PlatformSessionStore,
        useValue: { session: signal(session), failed: signal(false), load },
      },
    ],
  });
  const fixture = TestBed.createComponent(RegisterPage);
  const page = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await new Promise((done) => setTimeout(done, 5));
    fixture.detectChanges();
    await fixture.whenStable();
  };
  await settle();
  const field = (name: string) =>
    page.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  const type = async (name: string, value: string) => {
    const input = field(name) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  /** The officer named, the organisation declared to be in Singapore, the terms and the agreement accepted. */
  const tick = async () => {
    await type('officer-name', 'Data Protection Officer');
    await type('officer-email', 'dpo@northgate.test');
    for (const name of ['in-singapore', 'agree']) {
      const box = field(name) as HTMLInputElement;
      box.checked = true;
      box.dispatchEvent(new Event('change'));
    }
    await settle();
  };
  const submit = async () => {
    page.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle();
  };
  const said = () => page.textContent?.replace(/\s+/g, ' ') ?? '';
  /** Chooses a file as the logo; a picture is then framed and used. */
  const chooseLogo = async (type = 'image/png') => {
    const input = page.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'mark', { type })],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    await settle();
    const use = Array.from(page.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Use logo',
    );
    if (page.querySelector('.stage')) {
      use?.click();
      await settle();
    }
  };
  return { page, field, type, tick, submit, said, goToPlace, settle, chooseLogo };
}

describe('RegisterPage', () => {
  beforeEach(() => {
    api.platformStatus.mockReset().mockResolvedValue(refusedWith(null));
    api.slugAvailable
      .mockReset()
      .mockImplementation(async (slug: string) =>
        ok({ slug, available: true, reason: null }),
      );
    api.createWorkspace.mockReset();
    api.saveWorkspaceLogo.mockReset();
  });
  afterEach(() => sessionStorage.clear());

  it('shows no table of ceilings where the platform did not say what they are', async () => {
    const { page } = await render();

    expect(page.querySelector('app-service-limits table')).toBeNull();
  });

  it('says what the free service allows and one thing of its fields: that the address cannot be changed', async () => {
    api.platformStatus.mockResolvedValue(
      ok({ preview: false, limits: FREE_SERVICE_LIMITS }),
    );
    const { page, said } = await render();

    expect(page.querySelector('h1')?.textContent).toBe(
      'Register an organisation',
    );
    expect(
      Array.from(page.querySelectorAll('.field-hint'), (hint) =>
        hint.textContent?.trim(),
      ),
    ).toEqual(['It cannot be changed later']);
    expect(page.querySelector('app-service-limits caption')?.textContent?.trim()).toBe(
      'What the free service allows',
    );
    expect(said()).toContain('Signed in as founder@example.test');
  });

  it('suggests an address from the name, shows it whole as it will be, and asks whether it is free after a pause', async () => {
    const { field, type, said, page } = await render();

    await type('organisation-name', 'Northgate Works');

    expect(field('organisation-address')?.value).toBe('northgate-works');
    expect(page.querySelector('.whole .url')?.textContent).toBe(
      'https://host.example/orbit-360/o/northgate-works/',
    );
    expect(api.slugAvailable).toHaveBeenCalledExactlyOnceWith('northgate-works');
    expect(said()).toContain('This address is free');
  });

  it('shows the address as a host of its own where the build has subdomains', async () => {
    const { type, page } = await render({
      here: hereIn(
        { kind: 'subdomain', baseDomain: 'orbit.example' },
        'https://orbit.example/register',
        'https://orbit.example/',
      ),
    });

    await type('organisation-name', 'Northgate Works');

    expect(page.querySelector('.whole .url')?.textContent).toBe(
      'https://northgate-works.orbit.example/',
    );
  });

  it('stops suggesting once the person writes an address of their own, and suggests again once it is emptied', async () => {
    const { field, type } = await render();

    await type('organisation-address', 'ngw');
    await type('organisation-name', 'Northgate Works');
    expect(field('organisation-address')?.value).toBe('ngw');

    await type('organisation-address', '');
    await type('organisation-name', 'Northgate');
    expect(field('organisation-address')?.value).toBe('northgate');
  });

  it.each([
    ['No', 'Use 3 to 32 lower-case letters'],
    ['ac--me', 'Use 3 to 32 lower-case letters'],
    ['admin', 'This address is kept for Orbit itself'],
  ])('says at once what is wrong with the address %j, without asking the platform', async (typed, words) => {
    const { type, said } = await render();

    await type('organisation-address', typed);

    expect(said()).toContain(words);
    expect(api.slugAvailable).not.toHaveBeenCalled();
  });

  it('says so where another organisation has the address, and drops a late answer about an earlier one', async () => {
    let release: (value: unknown) => void = () => undefined;
    api.slugAvailable
      .mockImplementationOnce(
        () => new Promise((resolve) => (release = resolve)),
      )
      .mockImplementationOnce(async (slug: string) =>
        ok({ slug, available: false, reason: 'TAKEN' }),
      );
    const { type, said, settle } = await render();

    await type('organisation-address', 'first');
    await type('organisation-address', 'second');
    release(ok({ slug: 'first', available: true, reason: null }));
    await settle();

    expect(said()).toContain('Another organisation has this address');
    expect(said()).not.toContain('This address is free');
  });

  it('sends nothing until there is a name, an address that can be had, an officer, the declaration and agreement to the terms, each said beside its field', async () => {
    const { submit, said, type } = await render();

    await submit();
    expect(said()).toContain('Enter a name for the organisation');
    expect(said()).toContain('Choose an address for the organisation');
    expect(said()).toContain('Enter who answers for personal data');
    expect(said()).toContain('Enter an e-mail address');
    expect(said()).toContain('Orbit is offered in Singapore only');
    expect(said()).toContain('Tick the box to accept the terms and the agreement');

    await type('organisation-name', 'Admin');
    await type('organisation-address', 'admin');
    await submit();
    expect(api.createWorkspace).not.toHaveBeenCalled();
  });

  it('registers with the name and the address, notes the organisation and leaves for its own address, in its set-up', async () => {
    api.createWorkspace.mockResolvedValue(
      ok({ id: 'w-1', name: 'Northgate Works', slug: 'northgate-works', role: 'SUPER_ADMIN' }),
    );
    const { type, tick, submit, goToPlace } = await render();

    await type('organisation-name', '  Northgate Works ');
    await tick();
    await submit();

    expect(api.createWorkspace).toHaveBeenCalledExactlyOnceWith(
      'Northgate Works',
      'northgate-works',
      {
        inSingapore: true,
        terms: 'sg-3',
        dpa: 'sg-3',
        officer: { name: 'Data Protection Officer', email: 'dpo@northgate.test' },
        retentionMonths: 24,
      },
    );
    expect(goToPlace).toHaveBeenCalledExactlyOnceWith(
      'northgate-works',
      '/admin/setup',
      // In place of the form: Back from the set-up never shows it again, empty.
      true,
    );
    expect(JSON.parse(sessionStorage.getItem('orbit.ws') ?? '{}')).toEqual({
      id: 'w-1',
      name: 'Northgate Works',
      role: 'SUPER_ADMIN',
      slug: 'northgate-works',
    });
  });

  const created = ok({
    id: 'w-1',
    name: 'Northgate Works',
    slug: 'northgate-works',
    role: 'SUPER_ADMIN',
  });

  it('shows the initials of the name being typed where a logo can be added, and asks for none', async () => {
    const { page, type, tick, submit, goToPlace } = await render();
    api.createWorkspace.mockResolvedValue(created);
    const mark = () => page.querySelector('app-logo-picker .mark');

    expect(mark()?.getAttribute('aria-label')).toBe('Add a logo');
    await type('organisation-name', 'Northgate Works');
    expect(mark()?.textContent?.trim()).toBe('NW');

    await tick();
    await submit();
    expect(api.saveWorkspaceLogo).not.toHaveBeenCalled();
    expect(goToPlace).toHaveBeenCalledExactlyOnceWith(
      'northgate-works',
      '/admin/setup',
      true,
    );
  });

  it('shows the logo chosen beside the name, and saves it as soon as the organisation exists', async () => {
    const order: string[] = [];
    api.createWorkspace.mockImplementation(async () => {
      order.push('create');
      return created;
    });
    api.saveWorkspaceLogo.mockImplementation(async () => {
      order.push('logo');
      return ok({ logoVersion: 1 });
    });
    const { page, type, tick, submit, goToPlace, chooseLogo } = await render();

    await type('organisation-name', 'Northgate Works');
    await chooseLogo();
    expect(
      page.querySelector('app-logo-picker .mark img')?.getAttribute('src'),
    ).toBe(`data:image/png;base64,${LOGO_BASE64}`);
    // Chosen is not sent: there is no organisation to have it yet.
    expect(api.saveWorkspaceLogo).not.toHaveBeenCalled();

    await tick();
    await submit();

    expect(order).toEqual(['create', 'logo']);
    expect(api.saveWorkspaceLogo).toHaveBeenCalledExactlyOnceWith(
      'w-1',
      LOGO_BASE64,
    );
    expect(goToPlace).toHaveBeenCalledExactlyOnceWith(
      'northgate-works',
      '/admin/setup',
      true,
    );
  });

  it.each([
    ['is refused', () => Promise.resolve(refusedWith('RATE_LIMITED'))],
    ['fails', () => Promise.reject(new Error('offline'))],
    ['takes too long', () => new Promise(() => undefined)],
  ])('registers all the same where the logo %s, once, and the set-up is told', async (_how, answer) => {
    api.createWorkspace.mockResolvedValue(created);
    api.saveWorkspaceLogo.mockImplementation(answer);
    const { type, tick, submit, goToPlace, chooseLogo, settle } = await render();

    await type('organisation-name', 'Northgate Works');
    await chooseLogo();
    await tick();
    await submit();
    await new Promise((done) => setTimeout(done, 60));
    await settle();

    expect(api.createWorkspace).toHaveBeenCalledTimes(1);
    expect(api.saveWorkspaceLogo).toHaveBeenCalledTimes(1);
    expect(goToPlace).toHaveBeenCalledExactlyOnceWith(
      'northgate-works',
      '/admin/setup?step=welcome&logo=unsaved',
      true,
    );
    expect(JSON.parse(sessionStorage.getItem('orbit.ws') ?? '{}').id).toBe('w-1');
  });

  it('sends no logo where the organisation is refused, and keeps the one chosen', async () => {
    api.createWorkspace.mockResolvedValue(refusedWith('SLUG_TAKEN'));
    const { page, type, tick, submit, chooseLogo } = await render();

    await type('organisation-name', 'Northgate Works');
    await chooseLogo();
    await tick();
    await submit();

    expect(api.saveWorkspaceLogo).not.toHaveBeenCalled();
    expect(page.querySelector('app-logo-picker .mark img')).not.toBeNull();
  });

  it('says beside the name why a file is not taken as a logo, and registers without one', async () => {
    api.createWorkspace.mockResolvedValue(created);
    const { type, tick, submit, said, chooseLogo, goToPlace } = await render();

    await chooseLogo('application/pdf');
    expect(said()).toContain('Choose a PNG, JPEG, WebP or SVG picture');

    await type('organisation-name', 'Northgate Works');
    await tick();
    await submit();
    expect(api.saveWorkspaceLogo).not.toHaveBeenCalled();
    expect(goToPlace).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['SLUG_TAKEN', null, 'Another organisation has this address'],
    ['SLUG_NOT_ALLOWED', { reason: 'RESERVED' }, 'This address is kept for Orbit itself'],
    ['SLUG_NOT_ALLOWED', { reason: 'SHAPE' }, 'Use 3 to 32 lower-case letters'],
  ])('says a refusal of the address as %s beside the address, and keeps the form', async (code, details, words) => {
    api.createWorkspace.mockResolvedValue(refusedWith(code, 'CONFLICT', details));
    const { type, tick, submit, said, page, goToPlace } = await render();

    await type('organisation-name', 'Northgate Works');
    await tick();
    await submit();

    expect(said()).toContain(words);
    expect(said()).not.toContain('The database’s own sentence');
    expect(page.querySelector('form')).not.toBeNull();
    expect(goToPlace).not.toHaveBeenCalled();
  });

  it.each([
    ['LISTED_ONLY', 'Registration is by arrangement just now'],
    ['QUOTA_EXCEEDED', 'You have already registered as many organisations as one account may'],
    ['PLATFORM_FULL', 'Orbit has no room for another organisation just now'],
    ['EMAIL_NOT_VERIFIED', 'Google has not verified your address'],
  ])('says a refusal of the account as %s in a sentence, and offers no form to try again', async (code, words) => {
    api.createWorkspace.mockResolvedValue(refusedWith(code));
    const { type, tick, submit, said, page } = await render();

    await type('organisation-name', 'Northgate Works');
    await tick();
    await submit();

    expect(said()).toContain(words);
    expect(page.querySelector('form')).toBeNull();
  });

  it.each([
    ['declaration.officer.email', 'Enter an e-mail address'],
    ['declaration.officer.name', 'Enter who answers for personal data'],
    ['declaration.inSingapore', 'Orbit is offered in Singapore only'],
    ['declaration.terms', 'The terms have changed. Load the page again to read and accept them'],
  ])('says the database’s refusal of %s beside the part it names, and keeps the form', async (path, words) => {
    api.createWorkspace.mockResolvedValue(
      refusedWith('VALIDATION_FAILED', 'VALIDATION_FAILED', { fields: [{ path, message: 'Said.' }] }),
    );
    const { type, tick, submit, said, page } = await render();

    await type('organisation-name', 'Northgate Works');
    await tick();
    await submit();

    expect(said()).toContain(words);
    expect(page.querySelector('form')).not.toBeNull();
  });

  it.each([
    ['OUTSIDE_SINGAPORE', 'FORBIDDEN', null, 'Orbit is offered in Singapore only'],
    ['COUNTRY_UNKNOWN', 'FORBIDDEN', null, 'the country of this connection could not be told'],
    [null, 'SERVICE_UNAVAILABLE', { reason: 'NO_OPERATOR_CONTACT' }, 'Registration'],
  ])('says a refusal of the place as %s and offers no form', async (code, contract, details, words) => {
    api.createWorkspace.mockResolvedValue(refusedWith(code, contract, details));
    const { type, tick, submit, said, page } = await render();

    await type('organisation-name', 'Northgate Works');
    await tick();
    await submit();

    expect(said()).toContain(words);
    expect(page.querySelector('form')).toBeNull();
  });

  it('offers no form to an account that may not register, and says why', async () => {
    const { page, said } = await render({
      session: account({
        canCreateWorkspace: false,
        cannotCreateReason: 'QUOTA_EXCEEDED',
      }),
    });

    expect(page.querySelector('form')).toBeNull();
    expect(said()).toContain(
      'You have already registered as many organisations as one account may',
    );
  });
});
