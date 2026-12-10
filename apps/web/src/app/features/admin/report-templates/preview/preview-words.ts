import type { ReportExample } from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../../core/api/api-failure';
import type { TemplateMessage } from '../template-messages';

// Every word of the preview: plain British
// English, no dash used as punctuation, no middle dot, no full stop on a label line,
// and no figure called anything but an average.

export const PREVIEW = {
  tab: 'Preview',
  heading: 'Preview this template',
  lede: 'See a report built with this template as it stands now. Nothing is saved.',
  sourceLabel: 'Preview with',
  example: 'Example data',
  cycle: 'A closed cycle',
  exampleLabel: 'Example',
  cycleLabel: 'Cycle',
  rateeLabel: 'Person',
  chooseCycle: 'Choose a cycle',
  choosePerson: 'Choose a person',
  noCycles: 'No closed cycle with results yet',
  loadingCycles: 'Loading closed cycles',
  loadingPeople: 'Loading the people in this cycle',
  show: 'Show the preview',
  again: 'Show the preview again',
  building: 'Building the preview',
  banner: 'Preview: not what readers see',
  exampleBanner: 'Example data',
  exampleDetail: 'Made-up answers for this preview, not any real person’s.',
  outOfDate:
    'You have changed the template since this preview was built. Show it again to see the changes.',
  workedOutHeading: 'How the averages are worked out',
  workedOutLede: 'Open any average to see the groups in it and the arithmetic.',
  doesNotFit: 'This template cannot be shown with this data',
  doesNotFitNext: 'Put right each problem listed, or choose other data.',
} as const;

/** Each set of example data, by who it is about. */
export const EXAMPLES: Readonly<Record<ReportExample, string>> = {
  CYCLE_A: 'Aisha in cycle A',
  CYCLE_B: 'Ben in cycle B',
  TWO_SCALES: 'Aisha in a survey with two scales',
};

const REFUSED: Readonly<Record<string, TemplateMessage>> = {
  REPORT_CYCLE_NOT_CLOSED: {
    title: 'This cycle is not closed yet, so it has no report to preview.',
    next: 'Choose a closed cycle, or preview with example data.',
  },
  REPORT_RESULTS_NOT_READY: {
    title: 'This cycle’s results are not computed yet.',
    next: 'Compute them on the Reports page, or choose another cycle.',
  },
  REPORT_NOT_FOUND: {
    title: 'This person has no report in this cycle.',
    next: 'Choose another person.',
  },
  REPORT_TEMPLATE_NOT_FOUND: {
    title: 'This report template no longer exists.',
    next: 'Go back to the report templates.',
  },
  VALIDATION_FAILED: {
    title: 'The template has a setting that is not valid.',
    next: 'Put right the problems listed on the other tabs, then try again.',
  },
  FORBIDDEN: {
    title: 'Only administrators can preview report templates.',
    next: 'Ask an administrator.',
  },
  RATE_LIMITED: {
    title: 'Too many previews in a short time.',
    next: 'Wait a moment, then try again.',
  },
};

/** A refused or failed preview in the page's words, chosen from the code alone. */
export function previewMessageFor(error: unknown): TemplateMessage {
  if (error instanceof NoAnswer) {
    return {
      title: 'The preview could not be built.',
      next: 'Orbit 360 could not be reached. Check your connection and try again.',
    };
  }
  if (error instanceof ApiFailure && REFUSED[error.code]) {
    return REFUSED[error.code];
  }
  const id = error instanceof ApiFailure ? error.requestId : null;
  const reference = id
    ? ` If it keeps happening, quote this reference: ${id}.`
    : '';
  return {
    title: 'The preview could not be built.',
    next: `Try again.${reference}`,
  };
}
