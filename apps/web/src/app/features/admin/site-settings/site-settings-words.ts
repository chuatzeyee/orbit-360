import {
  SITE_COMPANY_NAME_MAX,
  SITE_COPYRIGHT_LINE_MAX,
  type SiteLogoRefusal,
  type SitePolicyKind,
  type SitePolicyRefusal,
} from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';
import { can } from '../../../core/backend/capabilities';

/**
 * Every sentence of the Organisation settings page. What it sets is the organisation's
 * own: its name, logo, copyright line and policies are what everyone in it is
 * shown, and nobody outside it. The sign-in page is shared by every
 * organisation and names none.
 */
export const SITE_SETTINGS = {
  title: 'Organisation settings',
  lede: 'The name and logo of your organisation, its copyright statement and the two policies its members can read.',
  loading: 'Loading the site settings',
  loadFailed: 'The site settings could not be loaded',
  loadFailedNext: 'Try again in a moment.',
  tryAgain: 'Try again',

  company: 'Organisation',
  companySub:
    'Shown beside the Orbit mark and in the browser title, to everyone in your organisation',
  name: 'Organisation name',
  nameHint: `Up to ${SITE_COMPANY_NAME_MAX} characters.`,
  nameMissing: 'Enter the name of the organisation.',
  nameTooLong: `Enter ${SITE_COMPANY_NAME_MAX} characters or fewer.`,

  logo: 'Organisation logo',
  logoHint: 'PNG, JPEG, WebP or SVG, 200 kB or less.',
  logoNone: 'No logo is set. The Orbit mark is shown alone.',
  logoChoose: 'Choose a picture',
  logoReplace: 'Replace the picture',
  logoRemove: 'Remove the logo',
  logoPreview: 'Preview of the organisation’s logo',

  copyright: 'Copyright statement',
  copyrightSub: 'One line at the foot of every page',
  copyrightLabel: 'Copyright statement',
  copyrightHint: `One line of plain text, up to ${SITE_COPYRIGHT_LINE_MAX} characters. Leave it empty to show none.`,
  copyrightTooLong: `Enter ${SITE_COPYRIGHT_LINE_MAX} characters or fewer.`,

  policySub: 'Members of your organisation can read it once they are signed in',
  write: 'Write',
  preview: 'Preview',
  neverWritten: 'Not written yet',
  lastUpdated: 'Last updated',
  // Where a policy is linked whether written or not, its page says that it is not written.
  emptyPreview: can('policiesAlwaysLinked')
    ? 'Nothing is written yet. Readers are told the policy has not been written.'
    : 'Nothing is written yet. No link to it is shown until something is.',
  viewPage: 'Open the page',

  save: 'Save changes',
  discard: 'Discard changes',
  saved: 'Organisation settings saved',
  nothingChanged: 'Nothing has changed since the last save.',
  problems: 'The settings were not saved',
  problemsNext: 'Put right what is marked below, then save again.',
  stale: 'Somebody else changed the site settings',
  staleNext: 'Load the latest settings, then make your changes again.',
  loadLatest: 'Load the latest',
  failed: 'The settings could not be saved',
  failedNext: 'Nothing was changed. Try again in a moment.',
} as const;

export const POLICY_TITLES: Readonly<Record<SitePolicyKind, string>> = {
  privacyPolicy: 'Privacy policy',
  termsOfUse: 'Terms of use',
};

export const POLICY_PATHS: Readonly<Record<SitePolicyKind, string>> = {
  privacyPolicy: '/privacy',
  termsOfUse: '/terms',
};

export const LOGO_REFUSED: Readonly<Record<SiteLogoRefusal, string>> = {
  UNREADABLE: 'The picture could not be read. Choose another file.',
  KIND: 'Choose a PNG, JPEG, WebP or SVG picture.',
  TOO_LARGE: 'The picture is larger than 200 kB. Choose a smaller one.',
  UNSAFE:
    'This SVG holds script, an event handler or a reference to another file, so it cannot be used. Export it as a plain SVG or choose a PNG.',
};

export const POLICY_REFUSED: Readonly<Record<SitePolicyRefusal, string>> = {
  SHAPE:
    'The text holds formatting that is not allowed. Remove it and save again.',
  LINK: 'A link in the text does not begin with https://, http:// or mailto:. Remove or correct it.',
  TOO_LONG: 'The text is too long. Shorten it and save again.',
};

/** A field of the form, by its path in the request. */
export type SettingsField =
  | 'companyName'
  | 'logo'
  | 'copyrightLine'
  | SitePolicyKind;

export interface SettingsExplained {
  readonly fields: Readonly<Partial<Record<SettingsField, string>>>;
  /** The settings were changed by somebody else: the form offers the latest. */
  readonly stale: boolean;
}

const FIELDS: readonly string[] = [
  'companyName',
  'logo',
  'copyrightLine',
  'privacyPolicy',
  'termsOfUse',
] satisfies readonly SettingsField[];

/** A refused save in the page's words: beside a field where the refusal names one. */
export function explainSettings(error: unknown): SettingsExplained {
  if (error instanceof ApiFailure) {
    switch (error.code) {
      case 'SITE_SETTINGS_STALE':
        return { fields: {}, stale: true };
      case 'SITE_LOGO_NOT_ACCEPTED': {
        const reason =
          error.detailsFor('SITE_LOGO_NOT_ACCEPTED')?.reason ?? 'UNREADABLE';
        return { fields: { logo: LOGO_REFUSED[reason] }, stale: false };
      }
      case 'SITE_POLICY_NOT_ACCEPTED': {
        const details = error.detailsFor('SITE_POLICY_NOT_ACCEPTED');
        return details
          ? {
              fields: { [details.policy]: POLICY_REFUSED[details.reason] },
              stale: false,
            }
          : { fields: {}, stale: false };
      }
      case 'VALIDATION_FAILED': {
        const named = (
          error.detailsFor('VALIDATION_FAILED')?.fields ?? []
        ).filter(({ path }) => FIELDS.includes(path));
        return {
          fields: Object.fromEntries(
            named.map(({ path, message }) => [path, message]),
          ),
          stale: false,
        };
      }
    }
  }
  return { fields: {}, stale: false };
}
