//
// The words for every refusal a page of this feature can meet, chosen by the code and
// never taken from the server's message.
import type {
  ErrorCode,
  RptErrorCode,
  RptErrorDetails,
} from '@orbit360/contract';
import type { Failure } from '../../data/loaded';

export interface RefusalWords {
  /** What happened. */
  readonly title: string;
  /** What to do about it, or the fact that explains it; empty where there is neither. */
  readonly next: string;
  /** Whether asking again can help, so that the page offers "Try again". */
  readonly tryAgain: boolean;
  /** Whether the way forward is the reports page of the cycle, where its results can be computed again. */
  readonly toCycleReports: boolean;
}

type Fields = Readonly<Record<string, unknown>>;

const told = (
  title: string,
  next = '',
  toCycleReports = false,
): RefusalWords => ({ title, next, tryAgain: false, toCycleReports });

// The page's locator leads back to Reports, where another cycle can be chosen.
const NO_SUCH_REPORT = told(
  'No such report.',
  'The cycle does not exist, or this person was not reviewed in it.',
);

const NOT_READY = {
  NOT_COMPUTED: told('The results have not been computed yet.', '', true),
  COMPUTING: told('The results are being computed.', '', true),
  FAILED: told(
    'The results could not be computed.',
    "Compute them again from the cycle's reports.",
    true,
  ),
};

const NOT_CLOSED = {
  DRAFT: 'This cycle is a draft.',
  ACTIVE: 'This cycle is still active.',
  ARCHIVED: 'This cycle is archived.',
};

// One entry for each code of this feature: a code without words does not compile.
const OF_THIS_FEATURE: {
  readonly [Code in RptErrorCode]: (
    details: RptErrorDetails[Code] | undefined,
  ) => RefusalWords;
} = {
  REPORT_NOT_FOUND: () => NO_SUCH_REPORT,
  REPORT_CYCLE_NOT_CLOSED: () =>
    told(
      'Reports appear when the cycle is closed.',
    ),
  REPORT_RESULTS_NOT_READY: (details) =>
    NOT_READY[details?.resultsStatus ?? 'NOT_COMPUTED'] ??
    NOT_READY.NOT_COMPUTED,
  REPORT_NOT_RELEASED: () =>
    told(
      'This report has not been released yet.',
      'You can read it once your administrators release the results.',
    ),
  RESULTS_NOT_RECOMPUTABLE: (details) =>
    told(
      'Results can be computed only for a closed cycle.',
      (details && NOT_CLOSED[details.cycleStatus]) ?? '',
    ),
  RESULTS_COMPUTATION_IN_PROGRESS: () =>
    told('The results are already being computed.'),
};

const isOfThisFeature = (code: ErrorCode): code is RptErrorCode =>
  code in OF_THIS_FEATURE;

function seconds(details: unknown): string {
  const wait = (details as Fields | undefined)?.['retryAfterSeconds'];
  const whole = typeof wait === 'number' && wait > 0 ? Math.ceil(wait) : null;
  return whole === null
    ? 'Try again in a minute.'
    : `Try again in ${whole} ${whole === 1 ? 'second' : 'seconds'}.`;
}

/** A failure nobody foresaw, or a call that had no answer: what could not be loaded, and the reference to quote. */
function couldNotBeLoaded(
  what: 'report' | 'reports',
  requestId: string | null,
): RefusalWords {
  return {
    title: `The ${what} could not be loaded.`,
    next: requestId
      ? `Try again. If it keeps happening, quote this reference: ${requestId}.`
      : 'Orbit could not be reached. Check your connection and try again.',
    tryAgain: true,
    toCycleReports: false,
  };
}

/** What a page says of a refused or failed call, for a report or for the reports of a cycle. */
export function refusalWords(
  { code, details, requestId }: Failure,
  what: 'report' | 'reports',
): RefusalWords {
  if (code === null) {
    return couldNotBeLoaded(what, null);
  }
  if (isOfThisFeature(code)) {
    return (OF_THIS_FEATURE[code] as (details: unknown) => RefusalWords)(
      details,
    );
  }
  switch (code) {
    case 'FORBIDDEN':
      return told('This report is not available to you.');
    case 'VALIDATION_FAILED':
      return NO_SUCH_REPORT;
    case 'RATE_LIMITED':
      return told('Too many requests.', seconds(details));
    case 'SURVEY_VERSION_UNREADABLE':
      return told(
        'The report cannot be shown because its survey could not be loaded.',
        requestId
          ? `If you report it, quote this reference: ${requestId}.`
          : '',
      );
    default:
      return couldNotBeLoaded(what, requestId);
  }
}
