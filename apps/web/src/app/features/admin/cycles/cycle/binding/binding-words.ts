import type { IsoDateTime } from '@orbit360/contract';
import { formatDate } from '../../../../../shared/ui';

/**
 * What the report template card and its dialog say.
 * The freeze is lifted for now: the binding may change
 * after results are released, so the card never says it is fixed. Results already
 * computed keep the template they were built with until they are computed again on
 * the cycle's results page.
 */
export const BINDING = {
  heading: 'Report template',
  template: 'Template',
  version: 'Version',
  loading: 'Loading the report template',
  loadFailed: 'The report template of this cycle could not be loaded.',
  standard: (name: string): string =>
    `${name}, the report every cycle starts with`,
  versionLine: (n: number): string => `Version ${n}`,
  canChange:
    'Reports of this cycle are built with this template. You can change it at any time.',
  change: 'Change template',
  question: 'Change the report template?',
  back: 'Keep this template',
  lead: 'Reports of this cycle will be built with the template you choose. No results are worked out again, and you can change it again at any time.',
  templateField: 'Template',
  versionField: 'Version',
  inUse: (name: string): string => `${name} (in use now)`,
  loadingChoices: 'Loading templates',
  loadingVersions: 'Loading versions',
  noVersion: 'No version on offer',
  versionOf: (n: number, at: IsoDateTime): string =>
    `Version ${n}, published ${formatDate(at)}`,
  choicesFailed: 'The templates could not be loaded.',
  sameVersion: {
    title: 'This is the version this cycle uses now.',
    next: 'Choose another template or version to change it.',
  },
  confirmLead: (cycleVersion: number): string =>
    `This version was checked against another version of the survey than this cycle’s, version ${cycleVersion}. These questions it names have changed wording, type or scale since:`,
  confirmBox:
    'I have checked these questions and the template still reads them as intended',
  confirmMissing: 'Tick the box to confirm you have checked these questions.',
  doesNotFit: {
    title: 'This version does not fit this cycle.',
    next: 'Choose another version or template, or change the template so that it fits.',
  },
  changed: (name: string, n: number): string =>
    `Reports of this cycle are now built with ${name}, version ${n}.`,
  changedNext: 'No results were worked out again.',
  /** The one sentence after a change on a cycle whose results exist; the link is its last words. */
  keptUntil:
    'The results keep the template they were built with until an administrator computes again on the',
  resultsPage: 'cycle’s results page.',
  /** For the code the contract keeps, though the server no longer raises it. */
  frozen: {
    title: 'The template was not changed: the server reports it as fixed.',
    next: 'Try again. If it keeps happening, ask for help.',
  },
  stale: {
    title:
      'Someone else changed this cycle’s template since you opened the page.',
    next: 'The page now shows their choice. Change it again if you still need to.',
  },
} as const;
