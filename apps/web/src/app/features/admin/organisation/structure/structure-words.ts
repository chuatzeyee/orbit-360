// Every word the structure editor says of its own. The names of the levels
// are the organisation's: what is typed here.

import type { OrgLevelNameProblem } from '@orbit360/contract';
import { counted } from '../../users/stand-ins';

export const STRUCTURE = {
  title: 'Structure',
  name: 'Name',
  plural: 'Plural',
  level: (at: number): string => `Level ${at}`,
  levels: 'Levels',
  /** Where a level now stands, said once to a reader who cannot see it move: "Lab, 2 of 4". */
  stands: (name: string, at: number, of: number): string =>
    `${name.trim() || STRUCTURE.level(at)}, ${at} of ${of}`,
  removed: (name: string, at: number): string =>
    `${name.trim() || STRUCTURE.level(at)} removed`,
  addLevel: 'Add level',
  remove: 'Remove',
  moveUp: 'Move up',
  moveDown: 'Move down',
  /** A button that names what it acts on, for a reader who cannot see the row. */
  act: (verb: string, name: string, at: number): string =>
    `${verb} ${name.trim() || STRUCTURE.level(at)}`,
  nameLevel: 'Show beside names',
  nobody: 'None',
  save: 'Save',
  saved: 'Structure saved',
  shape: 'Start from',
  shapes: {
    NONE: 'No levels',
    TWO: 'Two levels',
    FOUR: 'Four levels',
  },
  problem: {
    REQUIRED: () => 'Enter a name.',
    TOO_LONG: (most: number) => `Use no more than ${most} characters.`,
    NOT_ALLOWED: () => "Use letters, digits, spaces, & ' / or - only.",
  } satisfies Record<OrgLevelNameProblem, (most: number) => string>,
  taken: 'Another level has this name.',
  loading: 'Loading the structure',
  loadFailed: 'The structure could not be loaded.',
  tryAgain: 'Try again',
  failed: 'The structure could not be saved.',
  stale: 'Someone else changed the structure.',
  loadLatest: 'Load the latest',
  keep: 'Keep it',
  cancel: 'Cancel',
  removeHeading: (plural: string): string => `Remove ${plural}?`,
  /**
   * What removing a level that holds entries does, in the organisation's own
   * words: "12 Labs go, 40 people move up to their Practice area. This
   * cannot be undone." Nothing is said of people where there are none.
   */
  removeSentence: (
    level: { readonly singular: string; readonly plural: string },
    units: number,
    people: number,
    above: string | null,
  ): string => {
    const go = `${counted(units, level.singular, level.plural)} ${units === 1 ? 'goes' : 'go'}`;
    const who = counted(people, 'person', 'people');
    const moved =
      people === 0
        ? ''
        : above === null
          ? `, ${who} ${people === 1 ? 'is' : 'are'} left without ${article(level.singular)} ${level.singular}`
          : `, ${who} ${people === 1 ? 'moves' : 'move'} up to their ${above}`;
    return `${go}${moved}. This cannot be undone.`;
  },
  /** The entries that would share a name under one parent once the level above them has gone. */
  clash: (names: readonly string[], below: string | null): string => {
    const list = new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(names);
    const what = below ?? 'entries';
    return names.length === 1
      ? `${list} would be the name of two ${what}. Rename one first.`
      : `${list} would each be the name of two ${what}. Rename one of each first.`;
  },
  fillHeading: 'Add the new level?',
  /**
   * What a new level above existing entries adds, so that each of them has
   * somewhere to sit: "1 Country is added, named after the organisation.",
   * "3 Regions are added, each named after its Country."
   */
  fillSentence: (
    units: number,
    level: { readonly singular: string; readonly plural: string } | null,
    above: string | null,
  ): string => {
    const added = level
      ? `${counted(units, level.singular, level.plural)} ${units === 1 ? 'is' : 'are'} added`
      : `${counted(units, 'entry is', 'entries are')} added`;
    const named =
      level === null
        ? units === 1
          ? 'named after the one above it'
          : 'each named after the one above it'
        : above === null
          ? 'named after the organisation'
          : units === 1
            ? `named after its ${above}`
            : `each named after its ${above}`;
    return `${added}, ${named}.`;
  },
  fillConfirm: 'Add',
} as const;

/** "a Division", "an Office". */
function article(word: string): string {
  return /^[aeiou]/i.test(word.trim()) ? 'an' : 'a';
}
