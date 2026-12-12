import type { IconName } from '../../shared/ui';
import type { SetupPlace, SetupStepKey } from './setup-progress';

/**
 * The words of the set-up. Titles are set in the display face, so they keep
 * to its characters: letters, digits, the comma, the hyphen and the full stop.
 */
export const SETUP_TITLES: Readonly<Record<SetupPlace, string>> = {
  welcome: 'Welcome',
  protection: 'Data protection',
  structure: 'Your structure',
  people: 'Your people',
  survey: 'First survey',
  cycle: 'First cycle',
  finish: 'All set',
};

/** A step as the checklist and the ring name it: one or two words. */
export const SETUP_NAMES: Readonly<Record<SetupStepKey, string>> = {
  protection: 'Data protection',
  structure: 'Structure',
  people: 'People',
  survey: 'Survey',
  cycle: 'Cycle',
};

export const SETUP_ICONS: Readonly<Record<SetupStepKey, IconName>> = {
  protection: 'shield',
  structure: 'department',
  people: 'people',
  survey: 'survey',
  cycle: 'cycle',
};

/** What the last screen offers for a step still open. */
export const SETUP_ACTS: Readonly<Record<SetupStepKey, string>> = {
  protection: 'Settle data protection',
  structure: 'Set the structure',
  people: 'Add people',
  survey: 'Choose a survey',
  cycle: 'Create a cycle',
};

export const SETUP = {
  title: 'Set up',
  leave: 'Leave',
  back: 'Back',
  skip: 'Skip',
  later: 'Later',
  start: 'Start',
  go: 'Continue',
  home: 'Home',
  open: (name: string): string => `Open ${name}`,
  step: (at: number, of: number): string => `Step ${at} of ${of}`,
  done: 'Done',
  skipped: 'Skipped',
  toDo: 'To do',
  resume: 'Continue',
  putAway: 'Dismiss',
  count: (done: number, of: number): string => `${done} of ${of}`,
  /** The last screen's title while something is open: how far the set-up is. */
  sofar: (done: number, of: number): string => `${done} of ${of} done`,
  failed: 'That did not go through. Try again.',
  unreachable: 'Orbit could not be reached. Check your connection and try again.',
} as const;

/** What went wrong, in a sentence: the server's own where it gave one. */
export function saidOf(error: unknown): string {
  const answered = (error as { answered?: unknown } | null)?.answered === true;
  const message = (error as { message?: unknown } | null)?.message;
  if (!answered) {
    return SETUP.unreachable;
  }
  return typeof message === 'string' && message !== '' ? message : SETUP.failed;
}
