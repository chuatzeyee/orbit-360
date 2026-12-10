import {
  SITE_COMPANY_NAME_MAX,
  SITE_COPYRIGHT_LINE_MAX,
  type SiteLogoRefusal,
  type SitePolicyKind,
  type SitePolicyRefusal,
} from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';
import { can } from '../../../core/backend/capabilities';

/** Every sentence of the Site settings page as the demonstration says it. */
const DEMONSTRATION = {
  title: 'Site settings',
  lede: 'The company name and logo, the copyright statement and the two policies every visitor can read.',
  loading: 'Loading the site settings',
  loadFailed: 'The site settings could not be loaded',
  loadFailedNext: 'Try again in a moment.',
  tryAgain: 'Try again',

  company: 'Company',
  companySub:
    'Shown beside the Orbit mark, on the sign-in page and in the browser title',
  name: 'Company name',
  nameHint: `Up to ${SITE_COMPANY_NAME_MAX} characters.`,
  nameMissing: 'Enter the company name.',
  nameTooLong: `Enter ${SITE_COMPANY_NAME_MAX} characters or fewer.`,

  logo: 'Company logo',
  logoHint: 'PNG, JPEG, WebP or SVG, 200 kB or less.',
  logoNone: 'No logo is set. The Orbit mark is shown alone.',
  logoChoose: 'Choose a picture',
  logoReplace: 'Replace the picture',
  logoRemove: 'Remove the logo',
  logoPreview: 'Preview of the company logo',

  copyright: 'Copyright statement',
  copyrightSub: 'One line at the foot of every page',
  copyrightLabel: 'Copyright statement',
  copyrightHint: `One line of plain text, up to ${SITE_COPYRIGHT_LINE_MAX} characters. Leave it empty to show none.`,
  copyrightTooLong: `Enter ${SITE_COPYRIGHT_LINE_MAX} characters or fewer.`,

  policySub: 'Anyone can read it, signed in or not',
  write: 'Write',
  preview: 'Preview',
  neverWritten: 'Not written yet',
  lastUpdated: 'Last updated',
  emptyPreview:
    'Nothing is written yet. Visitors are told the policy has not been written.',
  viewPage: 'Open the page',

  save: 'Save changes',
  discard: 'Discard changes',
  saved: 'Site settings saved',
  nothingChanged: 'Nothing has changed since the last save.',
  problems: 'The settings were not saved',
  problemsNext: 'Put right what is marked below, then save again.',
  stale: 'Somebody else changed the site settings',
  staleNext: 'Load the latest settings, then make your changes again.',
  loadLatest: 'Load the latest',
  failed: 'The settings could not be saved',
  failedNext: 'Nothing was changed. Try again in a moment.',
} as const;

/**
 * What differs in a workspace of the platform: its name and policies are its
 * members' alone. The sign-in page is shared by every workspace and names
 * none, and a policy nobody has written is not linked to at all.
 */
const IN_A_WORKSPACE = {
  lede: 'The company name and logo, the copyright statement and the two policies the members of this workspace can read.',
  companySub: 'Shown beside the Orbit mark and in the browser title, to the members of this workspace',
  policySub: 'Members of this workspace can read it once they are signed in',
  emptyPreview:
    'Nothing is written yet. No link to it is shown until something is.',
} as const;

/** Every sentence of the Site settings page, for the demonstration or for a workspace of the platform. */
export function siteSettingsWords(inWorkspace: boolean) {
  return inWorkspace ? { ...DEMONSTRATION, ...IN_A_WORKSPACE } : DEMONSTRATION;
}

/** The sentences for this tab. The backend of a tab never changes while its page is loaded. */
export const SITE_SETTINGS = siteSettingsWords(can('workspaces'));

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
