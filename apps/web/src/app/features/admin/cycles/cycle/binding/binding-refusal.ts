import type {
  ConfirmationNeededDetails,
  DefinitionProblem,
} from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../../../core/api/api-failure';
import type { Notice } from '../../cycle-messages';

/** What a refused change of binding means for the dialog. */
export type BindingRefusal =
  | { readonly kind: 'CONFIRM'; readonly details: ConfirmationNeededDetails }
  | {
      readonly kind: 'DOES_NOT_FIT';
      readonly problems: readonly DefinitionProblem[];
    }
  | { readonly kind: 'FROZEN' }
  | { readonly kind: 'STALE' }
  | { readonly kind: 'SAID'; readonly notice: Notice };

const NOT_CHANGED = 'The template was not changed.';

const SAID: Readonly<Record<string, { title: string; next: string }>> = {
  REPORT_TEMPLATE_NOT_ON_OFFER: {
    title: 'This version is no longer offered.',
    next: 'Choose another version or template.',
  },
  REPORT_TEMPLATE_NOT_FOUND: {
    title: 'This template version no longer exists.',
    next: 'Choose another version or template.',
  },
  NOT_FOUND: {
    title: 'This cycle no longer exists.',
    next: 'Go back to the cycles.',
  },
  FORBIDDEN: {
    title: 'Only administrators can change a cycle’s report template.',
    next: 'Ask an administrator.',
  },
  RATE_LIMITED: {
    title: 'Too many requests in a short time.',
    next: 'Wait a moment, then try again.',
  },
};

/** Chosen from the code, never from the server's sentence. */
export function refusalOf(failure: unknown): BindingRefusal {
  if (failure instanceof ApiFailure) {
    const confirm = failure.detailsFor('REPORT_TEMPLATE_CONFIRMATION_NEEDED');
    if (confirm) return { kind: 'CONFIRM', details: confirm };
    const misfit = failure.detailsFor('REPORT_TEMPLATE_DOES_NOT_FIT');
    if (misfit) return { kind: 'DOES_NOT_FIT', problems: misfit.problems };
    // Defined in the contract, no longer raised since an earlier decision lifted the freeze.
    if (failure.code === 'CYCLE_REPORT_TEMPLATE_FROZEN')
      return { kind: 'FROZEN' };
    if (failure.code === 'CYCLE_REPORT_TEMPLATE_STALE')
      return { kind: 'STALE' };
  }
  return { kind: 'SAID', notice: noticeOf(failure, NOT_CHANGED) };
}

/** A failure in plain words, with the reference to quote where there is one. */
export function noticeOf(failure: unknown, notDone: string): Notice {
  if (failure instanceof NoAnswer) {
    return {
      title: notDone,
      next: 'Orbit 360 could not be reached. Check your connection and try again.',
      tone: 'failure',
    };
  }
  const known = failure instanceof ApiFailure ? SAID[failure.code] : undefined;
  if (known) return { ...known, tone: 'failure' };
  const id = failure instanceof ApiFailure ? failure.requestId : null;
  const reference = id
    ? ` If it keeps happening, quote this reference: ${id}.`
    : '';
  return { title: notDone, next: `Try again.${reference}`, tone: 'failure' };
}
