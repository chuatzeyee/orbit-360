/**
 * Orbit wire contract: personal data.
 *
 * Orbit is offered to organisations in Singapore. Each organisation is the
 * organisation the Personal Data Protection Act 2012 speaks of; whoever
 * operates Orbit processes personal data on its behalf under the agreement
 * the organisation's first super administrator accepts. This file holds
 * what both sides of that are sent: the organisation's data protection
 * officer and retention period, the purpose and notice of a cycle, a
 * person's own data, and the requests a person makes for access or a
 * correction.
 *
 * Nothing here says that Orbit or an organisation meets the Act. It says
 * what is recorded.
 */

import type { CoachProvider } from './coach';
import type { DateOnly, Id, IsoDateTime } from './common';
import type { RaterGroupType } from './enums';

// ─── Routes ─────────────────────────────────────────────────────────────────

export const DATA_PROTECTION_ROUTES = {
  /** `GET`: the officer, the retention period and the agreement. Any member. */
  read: '/data-protection',
  /** `PUT`: the officer and the retention period. Super administrators. */
  update: '/data-protection',
  /** `POST`: accepts the agreement for an organisation that has none. Super administrators. */
  agreement: '/data-protection/agreement',
  /** `GET`: everything Orbit holds about the caller in this organisation. */
  myData: '/data-protection/my-data',
  /** `GET`: the caller's own requests. */
  myRequests: '/data-protection/my-requests',
  /** `POST`: a request for access or a correction. `GET`: every request, for HR administrators. */
  requests: '/data-protection/requests',
  /** `GET`: the started cycles whose notice the caller has yet to see. Any member. */
  notices: '/data-protection/notices',
  /** `POST`: answers a request. HR administrators. */
  close: (id: string) => `/data-protection/requests/${id}/close`,
} as const;

/** `PUT`: the purpose of a draft cycle. */
export const cyclePurposeRoute = (cycleId: string): string =>
  `/cycles/${cycleId}/purpose`;
/** `GET`: the notice of a cycle. `POST` to `/seen`: the caller has read it. */
export const cycleNoticeRoute = (cycleId: string): string =>
  `/cycles/${cycleId}/notice`;
export const cycleNoticeSeenRoute = (cycleId: string): string =>
  `/cycles/${cycleId}/notice/seen`;

// ─── Refusals ───────────────────────────────────────────────────────────────

/**
 * The refusals these rules add to the contract's closed set. The web client
 * reads each as the nearest code of the set and keeps the original.
 */
export const DATA_PROTECTION_ERROR_CODES = [
  /** The request comes from outside Singapore. 403. */
  'OUTSIDE_SINGAPORE',
  /** The country of the request is not known. 403. */
  'COUNTRY_UNKNOWN',
  /** Answers cannot be saved before the cycle's notice has been seen. 409. */
  'NOTICE_NOT_SEEN',
  /** The organisation has not accepted the agreement now in force. 409. */
  'AGREEMENT_REQUIRED',
] as const;
export type DataProtectionErrorCode =
  (typeof DATA_PROTECTION_ERROR_CODES)[number];

// ─── The organisation ───────────────────────────────────────────────────────

/** The months a closed cycle may be kept. */
export const RETENTION_CHOICES = [6, 12, 24, 36] as const;
export type RetentionMonths = (typeof RETENTION_CHOICES)[number];
export const RETENTION_DEFAULT: RetentionMonths = 24;

export function isRetentionMonths(value: unknown): value is RetentionMonths {
  return (RETENTION_CHOICES as readonly unknown[]).includes(value);
}

export const OFFICER_NAME_MAX = 120;
export const OFFICER_EMAIL_MAX = 254;
export const OFFICER_PHONE_MAX = 40;

/** The person an organisation names to answer for personal data. */
export interface DataProtectionOfficer {
  readonly name: string;
  readonly email: string;
  readonly phone?: string | null;
}

/** Whoever operates Orbit, as the operator has set it. `null` until then. */
export interface OperatorContact {
  readonly name: string;
  readonly email: string;
}

/** The agreement an organisation accepted: the versions, and when. */
export interface AcceptedAgreement {
  readonly terms: string;
  readonly dpa: string;
  readonly acceptedAt: IsoDateTime;
}

/** `GET /data-protection`. */
export interface DataProtection {
  /** `null` for an organisation registered before an officer was asked for. */
  readonly officer: DataProtectionOfficer | null;
  readonly retentionMonths: RetentionMonths;
  readonly agreement: AcceptedAgreement | null;
  /** True where the agreement now in force has not been accepted. */
  readonly needsAgreement: boolean;
  /** True while a refused request holds the organisation's deletions. */
  readonly deletionHeld?: boolean;
  readonly operatorContact: OperatorContact | null;
  readonly editCounter: number;
}

/** Body of `PUT /data-protection`. */
export interface SaveDataProtectionRequest {
  readonly officer: DataProtectionOfficer;
  readonly retentionMonths: RetentionMonths;
  readonly editCounter: number;
}

/** Body of `POST /data-protection/agreement`. */
export interface AcceptAgreementRequest {
  readonly inSingapore: true;
  readonly terms: string;
  readonly dpa: string;
}

/** What registration declares, sent as the text of this object. */
export interface RegistrationDeclaration extends AcceptAgreementRequest {
  readonly officer: DataProtectionOfficer;
  readonly retentionMonths: RetentionMonths;
}

// ─── Purpose and notice ─────────────────────────────────────────────────────

export const CYCLE_PURPOSE_VALUES = ['DEVELOPMENT', 'APPRAISAL', 'BOTH'] as const;
export type CyclePurpose = (typeof CYCLE_PURPOSE_VALUES)[number];

export function isCyclePurpose(value: unknown): value is CyclePurpose {
  return (CYCLE_PURPOSE_VALUES as readonly unknown[]).includes(value);
}

/** What stops a cycle starting, beside the blockers of its setup. */
export const DATA_PROTECTION_BLOCKERS = ['PURPOSE', 'OFFICER', 'AGREEMENT'] as const;
export type DataProtectionBlocker = (typeof DATA_PROTECTION_BLOCKERS)[number];

/** Body of `PUT /cycles/:cycleId/purpose`. */
export interface SetCyclePurposeRequest {
  readonly purpose: CyclePurpose;
}

/** `GET /cycles/:cycleId/notice`: what a person is told before answering, and as a reviewee. */
export interface CycleNotice {
  readonly organisation: string;
  readonly cycleName: string;
  readonly endDate: DateOnly;
  readonly purpose: CyclePurpose | null;
  readonly groups: readonly {
    readonly raterGroupType: RaterGroupType;
    readonly isAnonymous: boolean;
    readonly minimum: number | null;
  }[];
  readonly asReviewer: boolean;
  readonly asReviewee: boolean;
  readonly officer: DataProtectionOfficer | null;
  readonly retentionMonths: RetentionMonths;
  /** When the caller acknowledged the notice; `null` until then. */
  readonly seenAt: IsoDateTime | null;
  /**
   * Who runs the AI coach's model, where the cycle has the coach: a reviewer
   * is told before the first answer is kept. `null` or absent: no coach.
   */
  readonly coach?: CoachProvider | null;
}

/**
 * `GET /data-protection/notices`: the started cycles in which the caller is
 * a reviewer or a reviewee and has not yet acknowledged the notice. A
 * reviewee is shown each when they next open Orbit, so that they are told
 * before feedback about them is collected and not only at release.
 */
export interface PendingNotices {
  readonly items: readonly {
    readonly cycleId: string;
    readonly cycleName: string;
    readonly asReviewee: boolean;
  }[];
}

/** The `data` of `POST /cycles/:cycleId/notice/seen`. */
export interface NoticeSeen {
  readonly seenAt: IsoDateTime;
}

// ─── A person's own data, and requests ──────────────────────────────────────

/**
 * `GET /data-protection/my-data`: the caller's own directory entry, own
 * submitted answers, the released cells of released reports about the
 * caller, own requests, and what those cycles are for. Saved as a file; the
 * parts are the database's and are not read further by the web client.
 */
export interface MyData {
  readonly exportedAt: IsoDateTime;
  readonly organisation: unknown;
  readonly person: unknown;
  readonly answers: readonly unknown[];
  readonly reports: readonly unknown[];
  readonly requests: readonly unknown[];
  readonly uses: readonly unknown[];
}

export const DATA_REQUEST_KINDS = ['ACCESS', 'CORRECTION'] as const;
export type DataRequestKind = (typeof DATA_REQUEST_KINDS)[number];

export const DATA_REQUEST_OUTCOMES = ['DONE', 'PARTLY', 'REFUSED'] as const;
export type DataRequestOutcome = (typeof DATA_REQUEST_OUTCOMES)[number];

export type DataRequestStatus = 'OPEN' | DataRequestOutcome;

export const DATA_REQUEST_TEXT_MAX = 1000;
export const DATA_REQUEST_NOTE_MAX = 1000;
/** The most requests a person may have open. */
export const DATA_REQUESTS_OPEN_MAX = 3;
/** The days within which a request is to be answered. */
export const DATA_REQUEST_DAYS = 30;

export type DataRequestId = Id<'DataRequest'>;

/** A request as the person who made it reads it. */
export interface DataRequest {
  readonly id: DataRequestId;
  readonly kind: DataRequestKind;
  readonly text: string;
  readonly madeAt: IsoDateTime;
  /** Thirty days after it was made. */
  readonly dueOn: DateOnly;
  readonly status: DataRequestStatus;
  /** What the administrator wrote when answering; `null` while open. */
  readonly outcomeNote: string | null;
  readonly closedAt: IsoDateTime | null;
  /** After a refusal: the day until which the organisation's deletions are held. */
  readonly keepUntil?: IsoDateTime | DateOnly | null;
}

/** A request as an administrator reads it: with who made it. */
export interface DataRequestForAdmin extends DataRequest {
  readonly person: { readonly id: string; readonly displayName: string };
  /** Whether its thirty days have passed while it is open. */
  readonly overdue: boolean;
}

/** Body of `POST /data-protection/requests`. */
export interface MakeDataRequest {
  readonly kind: DataRequestKind;
  readonly text: string;
}

/** Body of `POST /data-protection/requests/:id/close`. */
export interface CloseDataRequest {
  readonly outcome: DataRequestOutcome;
  /** Needed for `PARTLY` and `REFUSED`. */
  readonly note?: string;
}
