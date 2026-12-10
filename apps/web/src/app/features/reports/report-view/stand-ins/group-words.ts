//
// The names of the rater groups as a report says them. A group is always named in
// words, in the plural, and in the order self, manager, peers, direct reports.
import type {
  AnonymousGroupType,
  OtherGroupType,
  RaterGroupType,
} from '@orbit360/contract';

/** As a heading: over a column, beside a line, above a group's comments. */
export const GROUP_NAME: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'Self',
  MANAGER: 'Manager',
  PEER: 'Peers',
  DIRECT_REPORT: 'Direct reports',
};

/** Inside a sentence: "fewer than three peers", "the manager and direct reports". */
export const GROUP_IN_A_SENTENCE: Readonly<Record<OtherGroupType, string>> = {
  MANAGER: 'the manager',
  PEER: 'peers',
  DIRECT_REPORT: 'direct reports',
};

/** Whose answers: "Peers' answers cover one of the two questions." */
export const GROUP_POSSESSIVE: Readonly<Record<OtherGroupType, string>> = {
  MANAGER: "The manager's",
  PEER: "Peers'",
  DIRECT_REPORT: "Direct reports'",
};

export function isAnonymous(
  group: RaterGroupType,
): group is AnonymousGroupType {
  return group === 'PEER' || group === 'DIRECT_REPORT';
}
