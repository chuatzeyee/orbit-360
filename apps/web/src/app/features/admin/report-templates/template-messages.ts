import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';

/** What happened, then what to do. */
export interface TemplateMessage {
  readonly title: string;
  readonly next: string;
}

export type TemplateAction =
  | 'LIST'
  | 'LOAD'
  | 'CREATE'
  | 'SAVE'
  | 'PUBLISH'
  | 'START_DRAFT'
  | 'PREVIEW';

const NOT_DONE: Readonly<Record<TemplateAction, string>> = {
  LIST: 'The report templates could not be loaded.',
  LOAD: 'This template could not be loaded.',
  CREATE: 'The template was not created.',
  SAVE: 'The draft was not saved.',
  PUBLISH: 'The template was not published.',
  START_DRAFT: 'A new draft was not started.',
  PREVIEW: 'The results could not be loaded.',
};

/** What the refusals of this feature say, chosen from the code and never from the server's sentence. */
const WORDS: Readonly<Record<string, TemplateMessage>> = {
  REPORT_TEMPLATE_NOT_FOUND: {
    title: 'This report template no longer exists.',
    next: 'Go back to the report templates.',
  },
  REPORT_TEMPLATE_STALE: {
    title: 'Someone else changed this template since you opened it.',
    next: 'Your changes are still on this page, not saved. Load the current draft to see theirs.',
  },
  REPORT_TEMPLATE_READ_ONLY: {
    title: 'This report cannot be changed.',
    next: 'Create a template of your own to change what a report shows.',
  },
  REPORT_TEMPLATE_DOES_NOT_FIT: {
    title: 'This design cannot be drawn with these results.',
    next: 'Choose other results, or put right the problems listed.',
  },
  REPORT_CYCLE_NOT_CLOSED: {
    title: 'This cycle is not closed yet, so it has no report.',
    next: 'Choose a closed cycle.',
  },
  REPORT_RESULTS_NOT_READY: {
    title: 'The results of this cycle are not computed yet.',
    next: 'Compute them on the Reports page, or choose another cycle.',
  },
  REPORT_NOT_FOUND: {
    title: 'This person has no report in this cycle.',
    next: 'Choose another person.',
  },
  REPORT_TEMPLATE_INCOMPLETE: {
    title: 'The draft cannot be published yet.',
    next: 'Put right each problem listed, save, then publish.',
  },
  CONFLICT: {
    title: 'This template’s draft has changed.',
    next: 'Load the template again to carry on.',
  },
  FORBIDDEN: {
    title: 'Only administrators can keep report templates.',
    next: 'Ask an administrator.',
  },
  RATE_LIMITED: {
    title: 'Too many requests in a short time.',
    next: 'Wait a moment, then try again.',
  },
};

const NOT_PUBLISHABLE: TemplateMessage = {
  title: 'This design cannot be published as it stands.',
  next: 'A report must show every comment. Add a Comments block that shows all questions and every group, then publish.',
};

/** A refused or failed call in the page's words, with the reference to quote where there is one. */
export function messageFor(
  error: unknown,
  action: TemplateAction,
): TemplateMessage {
  if (error instanceof NoAnswer) {
    return {
      title: NOT_DONE[action],
      next: 'Orbit could not be reached. Check your connection and try again.',
    };
  }
  // At publication nothing is drawn: the design itself is what does not fit.
  if (
    action === 'PUBLISH' &&
    error instanceof ApiFailure &&
    error.code === 'REPORT_TEMPLATE_DOES_NOT_FIT'
  ) {
    return NOT_PUBLISHABLE;
  }
  if (error instanceof ApiFailure && WORDS[error.code]) {
    return WORDS[error.code];
  }
  const id = error instanceof ApiFailure ? error.requestId : null;
  const reference = id
    ? ` If it keeps happening, quote this reference: ${id}.`
    : '';
  return { title: NOT_DONE[action], next: `Try again.${reference}` };
}
