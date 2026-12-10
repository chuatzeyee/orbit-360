import {
  ORG_UNIT_CODE_MAX_LENGTH,
  ORG_UNIT_CODE_PATTERN,
  ORG_UNIT_NAME_MAX_LENGTH,
  type OrgUnit,
  type OrgUnitLevel,
} from '@orbit360/contract';
import { ORGANISATION } from './organisation-words';

// The organisation list as the page draws it: Divisions, each holding
// its Branches, each holding its Units, in the order the route sends them. Pure
// functions; the server decides what may be stored, this only spares a round trip
// for what is plainly missing or malformed.

/** An entry with what sits directly below it. */
export interface OrgNode {
  readonly unit: OrgUnit;
  readonly children: readonly OrgNode[];
}

/** The level of the entries below an entry of this level; null below a Unit. */
export const LEVEL_BELOW: Readonly<Record<OrgUnitLevel, OrgUnitLevel | null>> =
  {
    DIVISION: 'BRANCH',
    BRANCH: 'UNIT',
    UNIT: null,
  };

/** The list as a tree, keeping the server's order at every level. */
export function treeOf(units: readonly OrgUnit[]): readonly OrgNode[] {
  const below = (parent: OrgUnit): readonly OrgNode[] =>
    units
      .filter((unit) => unit.parentId === parent.id)
      .map((unit) => ({ unit, children: below(unit) }));
  return units
    .filter((unit) => unit.level === 'DIVISION')
    .map((unit) => ({ unit, children: below(unit) }));
}

/** An entry nobody holds and nothing sits below may be removed. */
export function canRemove(unit: OrgUnit): boolean {
  return unit.peopleCount === 0 && unit.childCount === 0;
}

/** A name and a code as typed. */
export interface OrgDraft {
  readonly name: string;
  readonly code: string;
}

export type DraftField = keyof OrgDraft;

/** What is plainly wrong with a draft before it is sent, each beside its field. */
export function draftProblems(
  draft: OrgDraft,
): Partial<Record<DraftField, string>> {
  const name = draft.name.trim();
  const code = draft.code.trim();
  return {
    ...(name === ''
      ? { name: ORGANISATION.required.name }
      : name.length > ORG_UNIT_NAME_MAX_LENGTH
        ? { name: ORGANISATION.tooLong(ORG_UNIT_NAME_MAX_LENGTH) }
        : {}),
    ...(code === ''
      ? { code: ORGANISATION.required.code }
      : code.length > ORG_UNIT_CODE_MAX_LENGTH
        ? { code: ORGANISATION.tooLong(ORG_UNIT_CODE_MAX_LENGTH) }
        : !ORG_UNIT_CODE_PATTERN.test(code)
          ? { code: ORGANISATION.codeInvalid }
          : {}),
  };
}

/** A draft as it is sent: spaces at either end removed. */
export function cleaned(draft: OrgDraft): OrgDraft {
  return { name: draft.name.trim(), code: draft.code.trim() };
}
