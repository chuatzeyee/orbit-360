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
  | 'START_DRAFT';

const NOT_DONE: Readonly<Record<TemplateAction, string>> = {
  LIST: 'The report templates could not be loaded.',
  LOAD: 'This template could not be loaded.',
  CREATE: 'The template was not created.',
  SAVE: 'The draft was not saved.',
  PUBLISH: 'The template was not published.',
  START_DRAFT: 'A new draft was not started.',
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
    title: 'The standard report cannot be changed.',
    next: 'Make a copy to change it.',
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

/** A refused or failed call in the page's words, with the reference to quote where there is one. */
export function messageFor(
  error: unknown,
  action: TemplateAction,
): TemplateMessage {
  if (error instanceof NoAnswer) {
    return {
      title: NOT_DONE[action],
      next: 'Orbit 360 could not be reached. Check your connection and try again.',
    };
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
