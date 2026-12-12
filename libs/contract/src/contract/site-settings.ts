/**
 * Orbit wire contract: site settings.
 *
 * What the site says about whose it is: the company's name and logo, one
 * copyright line, and the two policies a visitor may read before signing in.
 * Everybody reads them, signed in or not; only a super administrator changes
 * them.
 *
 * | Operation | Who | Refused with |
 * | --- | --- | --- |
 * | `GET /site-settings` | anyone | nothing of its own |
 * | `PUT /site-settings` | `SUPER_ADMIN` | `VALIDATION_FAILED`, `SITE_SETTINGS_STALE`, `SITE_LOGO_NOT_ACCEPTED`, `SITE_POLICY_NOT_ACCEPTED` |
 *
 * A policy is formatted text held as a document of a closed set of parts
 * (rich-text types below), never as markup: a reader draws it part by part,
 * so nothing an administrator writes is ever read as HTML.
 */
import type { ErrorBodies, IsoDateTime } from './common';
import type { OrgStructure } from './structure';

/** The addresses of the operations, under the API prefix. */
export const SITE_SETTINGS_ROUTES = {
  /** `GET`: the settings as everybody reads them. Public. */
  read: '/site-settings',
  /** `PUT`: replaces the settings whole. Super administrators only. */
  update: '/site-settings',
} as const;

// ─── Bounds ─────────────────────────────────────────────────────────────────

/** The longest company name, in characters. It may not be empty. */
export const SITE_COMPANY_NAME_MAX = 80;
/** The longest copyright statement, in characters. It is one line and may be empty. */
export const SITE_COPYRIGHT_LINE_MAX = 200;
/** The largest logo file accepted, in bytes. */
export const SITE_LOGO_MAX_BYTES = 200 * 1024;
/** The most blocks (headings, paragraphs, lists) one policy may hold. */
export const SITE_POLICY_MAX_BLOCKS = 400;
/** The most characters of text one policy may hold. */
export const SITE_POLICY_MAX_CHARACTERS = 40_000;
/** The longest address of a link, in characters. */
export const RICH_TEXT_LINK_MAX = 2000;

// ─── The logo ───────────────────────────────────────────────────────────────

/** The kinds of picture a logo may be. */
export const SITE_LOGO_MEDIA_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
] as const;
export type SiteLogoMediaType = (typeof SITE_LOGO_MEDIA_TYPES)[number];
export function isSiteLogoMediaType(
  value: unknown,
): value is SiteLogoMediaType {
  return (
    typeof value === 'string' &&
    (SITE_LOGO_MEDIA_TYPES as readonly string[]).includes(value)
  );
}

/**
 * The company's logo: the whole picture as a `data:` address in base64, of
 * one of the accepted kinds. A reader shows it with an `img` element and by
 * no other means, so a vector picture is never part of the page's own markup.
 */
export interface SiteLogo {
  readonly mediaType: SiteLogoMediaType;
  /** `data:{mediaType};base64,{bytes}` */
  readonly dataUrl: string;
  readonly byteSize: number;
}

// ─── Formatted text ─────────────────────────────────────────────────────────

/** The schemes a link may have. Anything else is refused, never rewritten. */
export const RICH_TEXT_LINK_SCHEMES = ['http', 'https', 'mailto'] as const;
export type RichTextLinkScheme = (typeof RICH_TEXT_LINK_SCHEMES)[number];

// A link names a place on the web or an address to write to, and nothing a
// browser would run. No white space, control character, quote, angle bracket
// or backslash may stand in it.
const RICH_TEXT_LINK =
  // eslint-disable-next-line no-control-regex -- control characters are exactly what this refuses
  /^(?:https?:\/\/|mailto:)[^\s"'<>`\\\u0000-\u001f\u007f]+$/i;

/** Whether an address may be the target of a link: http, https or mailto, and no longer than the bound. */
export function isRichTextLink(href: unknown): href is string {
  return (
    typeof href === 'string' &&
    href.length <= RICH_TEXT_LINK_MAX &&
    RICH_TEXT_LINK.test(href)
  );
}

/** The levels a heading may have: a policy's own title is the page's first. */
export const RICH_TEXT_HEADING_LEVELS = [2, 3] as const;
export type RichTextHeadingLevel = (typeof RICH_TEXT_HEADING_LEVELS)[number];

export type RichTextMark =
  | { readonly type: 'bold' }
  | { readonly type: 'italic' }
  | { readonly type: 'link'; readonly attrs: { readonly href: string } };

/** A run of text with the same marks throughout. Never empty. */
export interface RichTextRun {
  readonly type: 'text';
  readonly text: string;
  readonly marks?: readonly RichTextMark[];
}

export interface RichTextParagraph {
  readonly type: 'paragraph';
  readonly content?: readonly RichTextRun[];
}

export interface RichTextHeading {
  readonly type: 'heading';
  readonly attrs: { readonly level: RichTextHeadingLevel };
  readonly content?: readonly RichTextRun[];
}

/** One entry of a list: paragraphs, and no list inside a list. */
export interface RichTextListItem {
  readonly type: 'listItem';
  readonly content: readonly RichTextParagraph[];
}

export interface RichTextBulletList {
  readonly type: 'bulletList';
  readonly content: readonly RichTextListItem[];
}

export interface RichTextOrderedList {
  readonly type: 'orderedList';
  readonly content: readonly RichTextListItem[];
}

export type RichTextList = RichTextBulletList | RichTextOrderedList;

export type RichTextBlock = RichTextParagraph | RichTextHeading | RichTextList;

/**
 * Formatted text: headings, paragraphs, lists, bold, italic and links, as a
 * tree of a closed set of parts. A part or a field that is not listed here is
 * refused.
 */
export interface RichTextDocument {
  readonly type: 'doc';
  readonly content: readonly RichTextBlock[];
}

/** The document of a policy nobody has written. */
export const EMPTY_RICH_TEXT: RichTextDocument = { type: 'doc', content: [] };

// ─── The settings ───────────────────────────────────────────────────────────

/** The two policies, by the names of their fields. */
export const SITE_POLICY_KINDS = ['privacyPolicy', 'termsOfUse'] as const;
export type SitePolicyKind = (typeof SITE_POLICY_KINDS)[number];

/** One policy as a reader is given it. */
export interface SitePolicy {
  readonly content: RichTextDocument;
  /** When its words last changed; `null` where it has never been written. */
  readonly updatedAt: IsoDateTime | null;
}

/** The `data` of `GET /site-settings` and of `PUT /site-settings`. */
export interface SiteSettings {
  readonly companyName: string;
  /** `null` where no logo is set: the product's own mark is then shown alone. */
  readonly logo: SiteLogo | null;
  /** One line of plain text; empty where there is none. */
  readonly copyrightLine: string;
  readonly privacyPolicy: SitePolicy;
  readonly termsOfUse: SitePolicy;
  /** From 0; rises by one with every change. A change names the one it read. */
  readonly editCounter: number;
  readonly updatedAt: IsoDateTime;
  /** The organisation's own levels, which every page words itself by. It has its own routes and its own counter (structure.ts); a save of the settings never changes it. */
  readonly structure: OrgStructure;
}

/**
 * Body of `PUT /site-settings`: the settings whole. `logo` is the picture's
 * `data:` address, or `null` for none; sending the stored address again keeps
 * the logo as it is. A policy's date moves only when its words change.
 */
export interface UpdateSiteSettingsRequest {
  readonly companyName: string;
  readonly logo: { readonly dataUrl: string } | null;
  readonly copyrightLine: string;
  readonly privacyPolicy: RichTextDocument;
  readonly termsOfUse: RichTextDocument;
  /** The `editCounter` of the settings as they were read. */
  readonly editCounter: number;
}

// ─── Error codes ────────────────────────────────────────────────────────────

/** The error codes of site settings. The set is closed. */
export const SET_ERROR_CODES = [
  /** The settings were changed by somebody else since they were read. */
  'SITE_SETTINGS_STALE',
  /** The logo is not a picture of an accepted kind, is too large, or is a vector picture that could run or fetch something. */
  'SITE_LOGO_NOT_ACCEPTED',
  /** A policy holds a part, a mark or a link that formatted text does not allow, or is too long. */
  'SITE_POLICY_NOT_ACCEPTED',
] as const;
export type SetErrorCode = (typeof SET_ERROR_CODES)[number];
export function isSetErrorCode(value: unknown): value is SetErrorCode {
  return (
    typeof value === 'string' &&
    (SET_ERROR_CODES as readonly string[]).includes(value)
  );
}

/** The one HTTP status each code of this feature is answered with. */
export const SET_ERROR_STATUS: Readonly<Record<SetErrorCode, number>> = {
  SITE_SETTINGS_STALE: 409,
  SITE_LOGO_NOT_ACCEPTED: 422,
  SITE_POLICY_NOT_ACCEPTED: 422,
};

/** Why a logo is refused. */
export const SITE_LOGO_REFUSALS = [
  /** Not a `data:` address in base64 that can be read. */
  'UNREADABLE',
  /** Not PNG, JPEG, WebP or SVG, or the bytes are not what the address declares. */
  'KIND',
  /** Larger than `SITE_LOGO_MAX_BYTES`. */
  'TOO_LARGE',
  /** A vector picture holding script, an event handler, or a reference outside itself. */
  'UNSAFE',
] as const;
export type SiteLogoRefusal = (typeof SITE_LOGO_REFUSALS)[number];

/** Why a policy is refused. */
export const SITE_POLICY_REFUSALS = [
  /** Not a document of the closed set of parts. */
  'SHAPE',
  /** A link whose scheme is not http, https or mailto, or whose address is too long. */
  'LINK',
  /** More blocks or more text than a policy may hold. */
  'TOO_LONG',
] as const;
export type SitePolicyRefusal = (typeof SITE_POLICY_REFUSALS)[number];

/** Details of `SITE_SETTINGS_STALE`: the counter the settings now stand at. */
export interface SiteSettingsStaleDetails {
  readonly editCounter: number;
}

/** Details of `SITE_LOGO_NOT_ACCEPTED`. Always present. */
export interface SiteLogoNotAcceptedDetails {
  readonly reason: SiteLogoRefusal;
}

/** Details of `SITE_POLICY_NOT_ACCEPTED`: which policy, why, and where in its document. Always present. */
export interface SitePolicyNotAcceptedDetails {
  readonly policy: SitePolicyKind;
  readonly reason: SitePolicyRefusal;
  /** The place of the first fault, as a path into the document: `content.3.content.0.marks.1`. */
  readonly path: string;
}

/** The details each code of this feature carries. */
export interface SetErrorDetails {
  readonly SITE_SETTINGS_STALE: SiteSettingsStaleDetails;
  readonly SITE_LOGO_NOT_ACCEPTED: SiteLogoNotAcceptedDetails;
  readonly SITE_POLICY_NOT_ACCEPTED: SitePolicyNotAcceptedDetails;
}

/** The error of any refusal this feature itself gives. */
export type SetError = ErrorBodies<SetErrorCode, SetErrorDetails>;
