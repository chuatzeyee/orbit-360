/**
 * Orbit wire contract: the whole.
 *
 * The one entry point of the contract. It re-exports every contract file and
 * adds what only the whole can say: the one closed set of error codes, the
 * status of each, and the compiler's proof that no two sets share a name.
 *
 * The files import in one direction only, so that there is no circle:
 * common and enums; then survey; cycle and completion and
 * grouping (the administrator's side); response (answering, and the rater's
 * side); report (reporting, with what report templates adds to a report); report-template; export; identity (identity and the people,
 * import and audit reader); and admin-home last, which reads
 * The completion types. No file imports from identity.ts or admin-home.ts:
 * the two references by which every area names a person are in common.ts.
 *
 * The route index and the error-code registry in prose are in
 * the API conventions, section 17.
 */

import { PLATFORM_ERROR_CODES, PLATFORM_ERROR_STATUS } from './common';
import type { PlatformError, PlatformErrorCode } from './common';
import { CYC_ERROR_CODES, CYC_ERROR_STATUS } from './cycle';
import type { CycError, CycErrorCode } from './cycle';
import { EXP_ERROR_CODES, EXP_ERROR_STATUS } from './export';
import type { ExpError, ExpErrorCode } from './export';
import { MRV_ADMIN_ERROR_CODES, MRV_ADMIN_ERROR_STATUS } from './grouping';
import type { MrvAdminError, MrvAdminErrorCode } from './grouping';
import {
  ADM_ERROR_CODES,
  ADM_ERROR_STATUS,
  IAM_ERROR_CODES,
  IAM_ERROR_STATUS,
} from './identity';
import type {
  AdmError,
  AdmErrorCode,
  IamError,
  IamErrorCode,
} from './identity';
import { RPT_ERROR_CODES, RPT_ERROR_STATUS } from './report';
import type { RptError, RptErrorCode } from './report';
import { RBL_ERROR_CODES, RBL_ERROR_STATUS } from './report-template';
import type { RblError, RblErrorCode } from './report-template';
import {
  MRV_RATER_ERROR_CODES,
  MRV_RATER_ERROR_STATUS,
  RSP_ERROR_CODES,
  RSP_ERROR_STATUS,
} from './response';
import type {
  MrvRaterError,
  MrvRaterErrorCode,
  RspError,
  RspErrorCode,
} from './response';
import { SET_ERROR_CODES, SET_ERROR_STATUS } from './site-settings';
import type { SetError, SetErrorCode } from './site-settings';
import { SVY_ERROR_CODES, SVY_ERROR_STATUS } from './survey';
import type { SvyError, SvyErrorCode } from './survey';

export * from './common';
export * from './enums';
export * from './survey';
export * from './survey-image';
export * from './cycle';
export * from './completion';
export * from './grouping';
export * from './response';
export * from './report';
export * from './report-layout';
export * from './report-template';
export * from './report-design';
export * from './report-design-query';
export * from './report-design-theme';
export * from './report-design-text';
export * from './report-design-view';
export * from './comments-saying-nothing';
export * from './figures/exact-figure';
export * from './export';
export * from './identity';
export * from './organisation';
export * from './admin-home';
export * from './demo';
export * from './site-settings';
export * from './structure';
export * from './tenant';
export * from './data-protection';
export * from './agreements';
export * from './coach';

// ─── The one closed set of error codes ──────────────────────────────────────

/**
 * Every set of error codes, by the code of the feature that owns it.
 * `PLT` is the platform's registry. Review sessions
 * has two sets, one for each of its readers: the administrator's in
 * grouping.ts and the rater's in response.ts.
 */
export const ERROR_CODES_BY_FEATURE = {
  PLT: PLATFORM_ERROR_CODES,
  IAM: IAM_ERROR_CODES,
  SVY: SVY_ERROR_CODES,
  CYC: CYC_ERROR_CODES,
  RSP: RSP_ERROR_CODES,
  MRV: [...MRV_ADMIN_ERROR_CODES, ...MRV_RATER_ERROR_CODES],
  RPT: RPT_ERROR_CODES,
  RBL: RBL_ERROR_CODES,
  EXP: EXP_ERROR_CODES,
  ADM: ADM_ERROR_CODES,
  SET: SET_ERROR_CODES,
} as const;

/**
 * Every error code an operation may answer with: the platform's and each
 * feature's, and no other. An answer whose code is not in this
 * list fails the closed-set test.
 */
export const ERROR_CODES = [
  ...PLATFORM_ERROR_CODES,
  ...IAM_ERROR_CODES,
  ...SVY_ERROR_CODES,
  ...CYC_ERROR_CODES,
  ...RSP_ERROR_CODES,
  ...MRV_ADMIN_ERROR_CODES,
  ...MRV_RATER_ERROR_CODES,
  ...RPT_ERROR_CODES,
  ...RBL_ERROR_CODES,
  ...EXP_ERROR_CODES,
  ...ADM_ERROR_CODES,
  ...SET_ERROR_CODES,
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
export function isErrorCode(value: unknown): value is ErrorCode {
  return (
    typeof value === 'string' &&
    (ERROR_CODES as readonly string[]).includes(value)
  );
}

/**
 * The one HTTP status of every error code. The compiler refuses this record
 * if any code of any set lacks a status.
 */
export const ERROR_STATUS: Readonly<Record<ErrorCode, number>> = {
  ...PLATFORM_ERROR_STATUS,
  ...IAM_ERROR_STATUS,
  ...SVY_ERROR_STATUS,
  ...CYC_ERROR_STATUS,
  ...RSP_ERROR_STATUS,
  ...MRV_ADMIN_ERROR_STATUS,
  ...MRV_RATER_ERROR_STATUS,
  ...RPT_ERROR_STATUS,
  ...RBL_ERROR_STATUS,
  ...EXP_ERROR_STATUS,
  ...ADM_ERROR_STATUS,
  ...SET_ERROR_STATUS,
};

/**
 * The error of any refusal or failure, whichever feature gives it. The web
 * client's access layer is typed to hand this to its caller; a `switch` on
 * `code` gives `details` its type. An operation's own failures are typed
 * more narrowly, with the sets its row of the route index names.
 */
export type ApiError =
  | PlatformError
  | IamError
  | SvyError
  | CycError
  | RspError
  | MrvAdminError
  | MrvRaterError
  | RptError
  | RblError
  | ExpError
  | AdmError
  | SetError;

// ─── No two sets share a code ────────────

/**
 * The codes declared by more than one set: each set against every set after
 * it. It must be `never`.
 */
type SharedErrorCode =
  | Extract<
      PlatformErrorCode,
      | IamErrorCode
      | SvyErrorCode
      | CycErrorCode
      | RspErrorCode
      | MrvAdminErrorCode
      | MrvRaterErrorCode
      | RptErrorCode
      | RblErrorCode
      | ExpErrorCode
      | AdmErrorCode
      | SetErrorCode
    >
  | Extract<
      IamErrorCode,
      | SvyErrorCode
      | CycErrorCode
      | RspErrorCode
      | MrvAdminErrorCode
      | MrvRaterErrorCode
      | RptErrorCode
      | RblErrorCode
      | ExpErrorCode
      | AdmErrorCode
      | SetErrorCode
    >
  | Extract<
      SvyErrorCode,
      | CycErrorCode
      | RspErrorCode
      | MrvAdminErrorCode
      | MrvRaterErrorCode
      | RptErrorCode
      | RblErrorCode
      | ExpErrorCode
      | AdmErrorCode
      | SetErrorCode
    >
  | Extract<
      CycErrorCode,
      | RspErrorCode
      | MrvAdminErrorCode
      | MrvRaterErrorCode
      | RptErrorCode
      | RblErrorCode
      | ExpErrorCode
      | AdmErrorCode
      | SetErrorCode
    >
  | Extract<
      RspErrorCode,
      | MrvAdminErrorCode
      | MrvRaterErrorCode
      | RptErrorCode
      | RblErrorCode
      | ExpErrorCode
      | AdmErrorCode
      | SetErrorCode
    >
  | Extract<
      MrvAdminErrorCode,
      | MrvRaterErrorCode
      | RptErrorCode
      | RblErrorCode
      | ExpErrorCode
      | AdmErrorCode
      | SetErrorCode
    >
  | Extract<
      MrvRaterErrorCode,
      RptErrorCode | RblErrorCode | ExpErrorCode | AdmErrorCode | SetErrorCode
    >
  | Extract<RptErrorCode, RblErrorCode | ExpErrorCode | AdmErrorCode | SetErrorCode>
  | Extract<RblErrorCode, ExpErrorCode | AdmErrorCode | SetErrorCode>
  | Extract<ExpErrorCode, AdmErrorCode | SetErrorCode>
  | Extract<AdmErrorCode, SetErrorCode>;

type MustBeNever<T extends never> = T;

/**
 * The compiler's proof that no two sets of error codes share a name: this
 * line fails the type-check, naming the code, as soon as one is declared
 * twice. It has no value at run time.
 */
export type ErrorCodesAreUnique = MustBeNever<SharedErrorCode>;
