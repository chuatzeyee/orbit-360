import {
  EMPTY_RICH_TEXT,
  NO_STRUCTURE,
  SITE_SETTINGS_ROUTES,
  type IsoDateTime,
  type PublicConfiguration,
  type SiteSettings,
} from '@orbit360/contract';
import {
  failure,
  metaOf,
  notFound,
  success,
  unauthenticated,
  type BackendAnswer,
  type BackendRequest,
} from './answers';

/** When Orbit's own plain settings were last written: never, so the oldest moment there is. */
const NEVER = new Date(0).toISOString() as IsoDateTime;

/**
 * What a page says of whose it is while nobody is signed in: Orbit's own
 * name, no logo, no copyright line and no policy. An organisation's name is
 * shown to its members only.
 */
export const ORBIT_SETTINGS: SiteSettings = {
  companyName: 'Orbit',
  logo: null,
  copyrightLine: '',
  privacyPolicy: { content: EMPTY_RICH_TEXT, updatedAt: NEVER },
  termsOfUse: { content: EMPTY_RICH_TEXT, updatedAt: NEVER },
  structure: NO_STRUCTURE,
  editCounter: 0,
  updatedAt: NEVER,
};

const CONFIGURATION: PublicConfiguration = {
  signInProvider: 'GOOGLE',
  environment: 'platform',
  supportContact: null,
};

/**
 * The answers of a tab in which nobody is signed in. A signed-out page asks
 * three things (how people sign in, who is signed in, whose site this is)
 * and each is answered here, from the first download, with nothing fetched.
 * Everything else is refused as it would be for anyone not signed in.
 */
export function answerNobody(
  asked: BackendRequest,
  now: Date = new Date(),
  requestId: string = globalThis.crypto.randomUUID(),
): BackendAnswer {
  const meta = metaOf(requestId, now);
  const key = `${asked.method} ${asked.path}`;
  if (key === 'GET /public-config') {
    return success(CONFIGURATION, meta);
  }
  if (key === `GET ${SITE_SETTINGS_ROUTES.read}`) {
    return success(ORBIT_SETTINGS, meta);
  }
  if (key === 'POST /auth/sign-out') {
    return success(null, meta);
  }
  return failure(asked.path === '' ? notFound() : unauthenticated(), meta);
}
