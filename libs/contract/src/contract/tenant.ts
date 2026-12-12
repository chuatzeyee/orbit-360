/**
 * Orbit wire contract: organisations and their addresses.
 *
 * Orbit is one service for many organisations. Whoever registers one is its
 * first super administrator, names it and chooses its address: a short word,
 * the slug, which stands in the organisation's web address for as long as it
 * exists. The rules here are the web client's copy of the database's own
 * (`app.slug_refusal`, `app.reserved_slugs`): a slug is checked in the
 * browser for the person's sake and again by the database, which decides.
 */

import type { OrgUnitId } from './common';
import type { UserRole } from './enums';

// ─── The slug ───────────────────────────────────────────────────────────────

/** The fewest characters of a slug. */
export const SLUG_MIN = 3;
/** The most characters of a slug: one label of a host name, with room to spare. */
export const SLUG_MAX = 32;

/**
 * A slug: lower-case letters, digits and single hyphens, beginning and ending
 * with a letter or a digit. `--` is refused apart from the pattern.
 */
export const SLUG_PATTERN = /^[a-z0-9]([a-z0-9-]{1,30})[a-z0-9]$/;

/** Whether a text has the shape of a slug. It says nothing of whether the slug is reserved or taken. */
export function isSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    SLUG_PATTERN.test(value) &&
    !value.includes('--')
  );
}

/**
 * Words no organisation may take as its address: each is, or may become, an
 * address of Orbit's own, a host a domain usually has, or the name of a
 * service Orbit stands on. The same list as `app.reserved_slugs`; a test of
 * the database compares the two.
 */
export const RESERVED_SLUGS = [
  'www',
  'app',
  'api',
  'auth',
  'admin',
  'orbit',
  'o',
  'assets',
  'static',
  'cdn',
  'mail',
  'smtp',
  'ftp',
  'ns',
  'status',
  'support',
  'help',
  'docs',
  'blog',
  'about',
  'platform',
  'sign-in',
  'sign-out',
  'register',
  'welcome',
  'organisations',
  'workspaces',
  'invitations',
  'privacy',
  'terms',
  'survey',
  'reports',
  'dev',
  'test',
  'demo',
  'example',
  'localhost',
  'security',
  'abuse',
  'postmaster',
  'root',
  'new',
  'account',
  'login',
  'administrator',
  'signin',
  'signup',
  'signout',
  'logout',
  'callback',
  'oauth',
  'oauth2',
  'sso',
  'saml',
  'accounts',
  'billing',
  'payments',
  'secure',
  'verify',
  'password',
  'reset',
  'settings',
  'dashboard',
  'home',
  'legal',
  'contact',
  'operator',
  'owner',
  'official',
  'system',
  'internal',
  'staging',
  'webmail',
  'email',
  'imap',
  'pop',
  'pop3',
  'mx',
  'dns',
  'wpad',
  'isatap',
  'autodiscover',
  'autoconfig',
  'mta-sts',
  'dmarc',
  'hostmaster',
  'webmaster',
  'noreply',
  'info',
  'vpn',
  'ssh',
  'sftp',
  'git',
  'proxy',
  'gateway',
  'origin',
  'edge',
  'console',
  'portal',
  'files',
  'media',
  'images',
  'download',
  'health',
  'metrics',
  'database',
  'google',
  'supabase',
  'github',
  'cloudflare',
  'microsoft',
  'apple',
] as const;

/**
 * What a slug looks like to an eye in a hurry: hyphens gone, `rn` read as
 * `m` and `vv` as `w`, and 0, 1 and i read as o, l and l. Two slugs with one
 * skeleton are taken for one another in an address bar. The database's
 * `app.slug_skeleton`.
 */
export function slugSkeleton(slug: string): string {
  return slug
    .toLowerCase()
    .replace(/-/g, '')
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/0/g, 'o')
    .replace(/[1i]/g, 'l');
}

const RESERVED_SKELETONS: ReadonlySet<string> = new Set(
  RESERVED_SLUGS.map(slugSkeleton),
);
const OWN_NAME = slugSkeleton('orbit');

/**
 * Whether a slug is kept from organisations: a reserved word, a look-alike
 * of one, one with a digit or two after it, or anything that reads as
 * holding Orbit's own name. The database's `app.slug_reserved`.
 */
export function isReservedSlug(slug: string): boolean {
  const skeleton = slugSkeleton(slug);
  return (
    skeleton.includes(OWN_NAME) ||
    RESERVED_SKELETONS.has(skeleton) ||
    RESERVED_SKELETONS.has(
      slugSkeleton(slug.replace(/([a-z])[0-9]{1,2}$/, '$1')),
    )
  );
}

/** Why a slug cannot be had: its shape, a reserved word, or another organisation has it. */
export const SLUG_REFUSALS = ['SHAPE', 'RESERVED', 'TAKEN'] as const;
export type SlugRefusal = (typeof SLUG_REFUSALS)[number];

/** What `slug_available` answers. */
export interface SlugAvailability {
  readonly slug: string;
  readonly available: boolean;
  readonly reason: SlugRefusal | null;
}

// ─── Registration ───────────────────────────────────────────────────────────

/**
 * The refusals registration adds to the contract's closed set. The web
 * client reads each as the nearest code of the set and keeps the original for
 * the registration page's own words.
 */
export const TENANT_ERROR_CODES = [
  /** Another organisation has the address, or it is held after a deletion. 409. */
  'SLUG_TAKEN',
  /** The address has the wrong shape or is a reserved word. 422. */
  'SLUG_NOT_ALLOWED',
  /** Registration is open to listed addresses only, and this one is not listed. 403. */
  'LISTED_ONLY',
] as const;
export type TenantErrorCode = (typeof TENANT_ERROR_CODES)[number];

/** What the free service allows, as `platform_status().limits` gives it. */
export interface ServiceLimits {
  readonly people: number;
  readonly orgUnits: number;
  readonly surveys: number;
  readonly cycles: number;
  readonly openCycles: number;
  /** Reviewees in one cycle. */
  readonly ratees: number;
  /** Assignments in one cycle. */
  readonly assignments: number;
  /** Megabytes of counted data. */
  readonly megabytes: number;
  readonly organisationsPerAccount: number;
  /** Organisations one account may register in any 30 days, deleted ones counted. */
  readonly registrationsPer30Days: number;
  /** Organisations the whole service holds. */
  readonly organisationsInAll: number;
  /** Organisations the whole service takes in a day. */
  readonly registrationsPerDay: number;
  /** The size of the whole database at which no new organisation is taken, in megabytes. */
  readonly serviceMegabytes: number;
}

/**
 * The ceilings of the free service as they stood when this was built. The
 * platform's own answer replaces them wherever it has been asked; these are
 * what a page says before anybody may ask.
 */
export const FREE_SERVICE_LIMITS: ServiceLimits = {
  people: 50,
  orgUnits: 60,
  surveys: 6,
  cycles: 8,
  openCycles: 2,
  ratees: 40,
  assignments: 400,
  megabytes: 8,
  organisationsPerAccount: 2,
  registrationsPer30Days: 3,
  organisationsInAll: 80,
  registrationsPerDay: 10,
  serviceMegabytes: 350,
};

// ─── Adding several people ──────────────────────────────────────────────────

/** `POST`: adds several people in one call, all or none. HR administrators and above. */
export const PEOPLE_BULK_ROUTE = '/users/bulk';

/** The most people one call may add. */
export const PEOPLE_BULK_MAX = 50;

/** One person of the list. The address is the Google address they will sign in with. */
export interface BulkPerson {
  readonly displayName: string;
  readonly email: string;
  readonly role: UserRole;
  /** The address of the person's manager: someone of the list, or someone already in the organisation. */
  readonly managerEmail?: string;
  readonly jobTitle?: string;
  readonly username?: string;
  /** The entry of the organisation list the person holds, at any level. */
  readonly unitId?: OrgUnitId;
}

/** Body of `POST /users/bulk`. */
export interface AddPeopleRequest {
  readonly people: readonly BulkPerson[];
}

/** One row the database refused: the row from 0, the field, a code and a sentence. */
export interface BulkRowProblem {
  readonly row: number;
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

/** One person as added: enough to list them and to hand them their way in. */
export interface AddedPerson {
  readonly id: string;
  readonly displayName: string;
  readonly email: string | null;
  readonly role: UserRole;
}

/** The `data` of `POST /users/bulk`. */
export interface AddPeopleResult {
  readonly added: readonly AddedPerson[];
}
