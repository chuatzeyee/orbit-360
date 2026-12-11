import type { TourMark } from './tour-state';

/**
 * The marks of each walkthrough: a real control and two to five words, and
 * only where the control does not already say what it is. A
 * mark whose control is not on the page (a button a draft does not have, a
 * panel a phone does not show) is left out when the walkthrough opens.
 */
const at = (name: string): string => `[data-tour="${name}"]`;

export const SURVEY_EDITOR_TOUR: readonly TourMark[] = [
  { target: at('survey-steps'), label: 'Four steps, in order' },
  { target: at('survey-start'), label: 'Start from a starter' },
  { target: at('survey-preview'), label: 'See it as a reviewer' },
];

export const CYCLE_TOUR: readonly TourMark[] = [
  { target: at('cycle-parts'), label: 'Reviewees and assignments' },
  { target: at('cycle-readiness'), label: 'What is left to do' },
  { target: at('cycle-activate'), label: 'Start when it is ready' },
  { target: at('cycle-stages'), label: 'Where the cycle stands' },
];

export const REPORT_BUILDER_TOUR: readonly TourMark[] = [
  { target: at('builder-pages'), label: 'Pages of the report' },
  { target: at('builder-add'), label: 'Add a block' },
  { target: at('builder-inspect'), label: 'Settings of what is chosen' },
  { target: at('builder-preview'), label: 'Play it through' },
  { target: at('builder-publish'), label: 'Publish to use it' },
];
