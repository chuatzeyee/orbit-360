import {
  SITE_COMPANY_NAME_MAX,
  SITE_COPYRIGHT_LINE_MAX,
  SITE_POLICY_KINDS,
  type FieldError,
  type IsoDateTime,
  type RichTextDocument,
  type SiteLogo,
  type SiteLogoRefusal,
  type SitePolicy,
  type SitePolicyKind,
  type SitePolicyRefusal,
  type SiteSettings,
} from '@orbit360/contract';
import { checkLogo } from './logo';
import { checkRichText, sameRichText } from './rich-text';

/**
 * A change of the site settings, checked whole before anything is kept, and
 * the settings it leaves. Both are plain functions of their arguments: the
 * same rule holds whether the settings are kept in a browser or a database.
 */

/** The settings as they are kept: what a reader is given, and nothing more. */
export type StoredSiteSettings = SiteSettings;

/** A change that passed every check, in the forms it is kept in. */
export interface SiteSettingsChange {
  readonly companyName: string;
  readonly logo: SiteLogo | null;
  readonly copyrightLine: string;
  readonly privacyPolicy: RichTextDocument;
  readonly termsOfUse: RichTextDocument;
  readonly editCounter: number;
}

export type SiteSettingsCheck =
  | { readonly kind: 'OK'; readonly change: SiteSettingsChange }
  | { readonly kind: 'INVALID'; readonly fields: readonly FieldError[] }
  | { readonly kind: 'LOGO'; readonly reason: SiteLogoRefusal }
  | {
      readonly kind: 'POLICY';
      readonly policy: SitePolicyKind;
      readonly reason: SitePolicyRefusal;
      readonly path: string;
    };

const FIELDS = [
  'companyName',
  'logo',
  'copyrightLine',
  'privacyPolicy',
  'termsOfUse',
  'editCounter',
] as const;

// A line break of any kind, or a control character: neither belongs in one line of text.
// eslint-disable-next-line no-control-regex -- control characters are exactly what this refuses
const NOT_ONE_LINE = /[\u0000-\u001f\u007f\u0085\u2028\u2029]/;

/**
 * One line of plain text within a length, trimmed; or the words saying what
 * is wrong with it.
 */
function oneLine(
  value: unknown,
  max: number,
  mayBeEmpty: boolean,
): { readonly text: string } | { readonly fault: string } {
  if (typeof value !== 'string') {
    return { fault: 'Must be text.' };
  }
  const text = value.trim();
  if (NOT_ONE_LINE.test(text)) {
    return { fault: 'Must be one line, without line breaks.' };
  }
  if (text.length > max) {
    return { fault: `Must be ${max} characters or fewer.` };
  }
  if (!mayBeEmpty && text === '') {
    return { fault: 'Enter a name.' };
  }
  return { text };
}

/** Reads the body of a change. The fields are judged first, then the logo, then each policy. */
export function checkSiteSettingsUpdate(body: unknown): SiteSettingsCheck {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return {
      kind: 'INVALID',
      fields: [{ path: '', message: 'Must be an object.' }],
    };
  }
  const sent = body as Record<string, unknown>;
  const fields: FieldError[] = Object.keys(sent)
    .filter((key) => !(FIELDS as readonly string[]).includes(key))
    .map((path) => ({ path, message: 'This operation takes no such field.' }));

  const companyName = oneLine(
    sent['companyName'],
    SITE_COMPANY_NAME_MAX,
    false,
  );
  if ('fault' in companyName) {
    fields.push({ path: 'companyName', message: companyName.fault });
  }
  const copyrightLine = oneLine(
    sent['copyrightLine'],
    SITE_COPYRIGHT_LINE_MAX,
    true,
  );
  if ('fault' in copyrightLine) {
    fields.push({ path: 'copyrightLine', message: copyrightLine.fault });
  }
  const editCounter = sent['editCounter'];
  if (
    typeof editCounter !== 'number' ||
    !Number.isSafeInteger(editCounter) ||
    editCounter < 0
  ) {
    fields.push({
      path: 'editCounter',
      message: 'Must be a whole number, 0 or more.',
    });
  }
  const logoSent = sent['logo'];
  const logoShape =
    logoSent === null ||
    (typeof logoSent === 'object' &&
      !Array.isArray(logoSent) &&
      Object.keys(logoSent as object).every((key) => key === 'dataUrl') &&
      'dataUrl' in (logoSent as object));
  if (!logoShape) {
    fields.push({
      path: 'logo',
      message: 'Must be null, or an object holding dataUrl.',
    });
  }
  for (const policy of SITE_POLICY_KINDS) {
    if (sent[policy] === undefined) {
      fields.push({ path: policy, message: 'Must be a document.' });
    }
  }
  if (fields.length > 0 || 'fault' in companyName || 'fault' in copyrightLine) {
    return { kind: 'INVALID', fields };
  }

  let logo: SiteLogo | null = null;
  if (logoSent !== null) {
    const checked = checkLogo((logoSent as { dataUrl: unknown }).dataUrl);
    if (!checked.ok) {
      return { kind: 'LOGO', reason: checked.reason };
    }
    logo = checked.logo;
  }

  const documents: Partial<Record<SitePolicyKind, RichTextDocument>> = {};
  for (const policy of SITE_POLICY_KINDS) {
    const checked = checkRichText(sent[policy]);
    if (!checked.ok) {
      return {
        kind: 'POLICY',
        policy,
        reason: checked.reason,
        path: checked.path,
      };
    }
    documents[policy] = checked.document;
  }

  return {
    kind: 'OK',
    change: {
      companyName: companyName.text,
      logo,
      copyrightLine: copyrightLine.text,
      privacyPolicy: documents.privacyPolicy as RichTextDocument,
      termsOfUse: documents.termsOfUse as RichTextDocument,
      editCounter: editCounter as number,
    },
  };
}

/** Whether a change was read from the settings as they now stand. */
export function isCurrent(
  stored: StoredSiteSettings,
  change: SiteSettingsChange,
): boolean {
  return change.editCounter === stored.editCounter;
}

/** A policy after a change: its date moves only when its words do. */
function policyAfter(
  before: SitePolicy,
  content: RichTextDocument,
  at: IsoDateTime,
): SitePolicy {
  return sameRichText(before.content, content)
    ? before
    : { content, updatedAt: at };
}

/** The names of what a change alters, for the audit trail: never the words themselves. */
export function changedFields(
  stored: StoredSiteSettings,
  change: SiteSettingsChange,
): readonly string[] {
  return [
    stored.companyName !== change.companyName && 'companyName',
    (stored.logo?.dataUrl ?? null) !== (change.logo?.dataUrl ?? null) && 'logo',
    stored.copyrightLine !== change.copyrightLine && 'copyrightLine',
    !sameRichText(stored.privacyPolicy.content, change.privacyPolicy) &&
      'privacyPolicy',
    !sameRichText(stored.termsOfUse.content, change.termsOfUse) && 'termsOfUse',
  ].filter((name): name is string => name !== false);
}

/** The settings a change leaves, one counter on. The settings given are not altered. */
export function applySiteSettingsChange(
  stored: StoredSiteSettings,
  change: SiteSettingsChange,
  at: IsoDateTime,
): StoredSiteSettings {
  return {
    companyName: change.companyName,
    logo: change.logo,
    copyrightLine: change.copyrightLine,
    privacyPolicy: policyAfter(stored.privacyPolicy, change.privacyPolicy, at),
    termsOfUse: policyAfter(stored.termsOfUse, change.termsOfUse, at),
    structure: stored.structure,
    editCounter: stored.editCounter + 1,
    updatedAt: at,
  };
}
