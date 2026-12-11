import {
  ORG_UNIT_CODE_MAX_LENGTH,
  ORG_UNIT_CODE_PATTERN,
  ORG_UNIT_LEVELS,
  ORG_UNIT_NAME_MAX_LENGTH,
  orgUnitLabel,
  type AddOrgUnitRequest,
  type AuditValue,
  type ChangeOrgUnitRequest,
  type IsoDateTime,
  type OrgUnit,
  type OrgUnitId,
  type OrgUnitLevel,
  type OrganisationList,
} from '@orbit360/contract';
import { organisationOrgUnitMapper } from '@orbit360/engine';
import { invalid, notFound, refuse } from '../../answers';
import { read, write } from '../context';
import {
  anId,
  nullOr,
  oneOfThese,
  readBody,
  readNoBody,
  type Check,
} from '../logic/request-body';
import { byName, byText } from '../../query';
import type { ModuleRoutes } from '../registry';
import type { OrgUnitRow, ReadState } from '../state';
import { rowOf, withRow, withoutRow } from '../store';

/**
 * The organisation list: Divisions, the Branches within each and the Units
 * within each Branch. An entry never changes level or parent; one that
 * people or entries below it use is retired, never removed.
 */

/** The level a parent must be of, for each level. */
const PARENT_LEVEL: Readonly<Record<OrgUnitLevel, OrgUnitLevel | null>> = {
  DIVISION: null,
  BRANCH: 'DIVISION',
  UNIT: 'BRANCH',
};

const CHOOSE_PARENT: Readonly<Record<OrgUnitLevel, string>> = {
  DIVISION: 'A Division has no parent.',
  BRANCH: 'Choose a Division.',
  UNIT: 'Choose a Branch.',
};

const NO_CONTROL_CHARACTER = /^\P{Cc}*$/u;

/** A name: 1 to 100 characters once trimmed, with no control character. */
const aName: Check = (value, path, faults) => {
  const name = typeof value === 'string' ? value.trim() : null;
  if (
    name === null ||
    name.length < 1 ||
    name.length > ORG_UNIT_NAME_MAX_LENGTH
  ) {
    faults.push({
      path,
      message: `Must be 1 to ${ORG_UNIT_NAME_MAX_LENGTH} characters.`,
    });
  } else if (!NO_CONTROL_CHARACTER.test(name)) {
    faults.push({
      path,
      message: 'Must not hold a line break or other control character.',
    });
  }
};

/** A code: 1 to 20 letters, digits, `&` or `-`, once trimmed. */
const aCode: Check = (value, path, faults) => {
  const code = typeof value === 'string' ? value.trim() : null;
  if (
    code === null ||
    code.length < 1 ||
    code.length > ORG_UNIT_CODE_MAX_LENGTH
  ) {
    faults.push({
      path,
      message: `Must be 1 to ${ORG_UNIT_CODE_MAX_LENGTH} characters.`,
    });
  } else if (!ORG_UNIT_CODE_PATTERN.test(code)) {
    faults.push({ path, message: 'Use letters, digits, & and - only.' });
  }
};

const aYesOrNo: Check = (value, path, faults) => {
  if (typeof value !== 'boolean') {
    faults.push({ path, message: 'Must be true or false.' });
  }
};

/** An entry as the engine's mapper reads it: with how many people and entries use it. */
function recordOf(
  state: ReadState,
  entry: OrgUnitRow,
): organisationOrgUnitMapper.OrgUnitRecord {
  const holding = (field: 'divisionId' | 'branchId' | 'unitId'): number =>
    state.users.filter((user) => user[field] === entry.id).length;
  return {
    ...entry,
    updatedAt: new Date(entry.updatedAt),
    _count: {
      divisionOf: holding('divisionId'),
      branchOf: holding('branchId'),
      unitOf: holding('unitId'),
      children: state.orgUnits.filter(({ parentId }) => parentId === entry.id)
        .length,
    },
  };
}

const answerOf = (state: ReadState, entry: OrgUnitRow): OrgUnit =>
  organisationOrgUnitMapper.toOrgUnit(recordOf(state, entry));

function entryOf(state: ReadState, id: string): OrgUnitRow {
  const entry = rowOf(state.orgUnits, id);
  if (!entry) {
    throw notFound();
  }
  return entry;
}

/** A Division has no parent; any other entry has an active one of the level above. */
function checkParent(
  state: ReadState,
  level: OrgUnitLevel,
  parentId: string | null,
): void {
  const wanted = PARENT_LEVEL[level];
  const parent =
    parentId === null ? undefined : rowOf(state.orgUnits, parentId);
  const fits =
    wanted === null
      ? parentId === null
      : parent?.level === wanted && parent.isActive;
  if (!fits) {
    throw invalid('parentId', CHOOSE_PARENT[level]);
  }
}

/** No other entry under the same parent has the name or the code, in any letter case. The name is judged first. */
function checkFree(
  state: ReadState,
  parentId: string | null,
  entry: { readonly name: string; readonly code: string },
  exceptId?: string,
): void {
  const same = (a: string, b: string): boolean =>
    a.toLocaleLowerCase() === b.toLocaleLowerCase();
  const others = state.orgUnits.filter(
    (other) => other.parentId === parentId && other.id !== exceptId,
  );
  if (others.some((other) => same(other.name, entry.name))) {
    throw refuse(
      'ORG_UNIT_TAKEN',
      'Another entry here already has that name.',
      {
        field: 'name',
      },
    );
  }
  if (others.some((other) => same(other.code, entry.code))) {
    throw refuse(
      'ORG_UNIT_TAKEN',
      'Another entry here already has that code.',
      {
        field: 'code',
      },
    );
  }
}

/** Where an entry sits, as every audit entry of the list records it. A Division has no parent, so records none. */
const placeFacts = (entry: OrgUnitRow): Record<string, AuditValue> => ({
  level: entry.level,
  ...(entry.parentId === null ? {} : { parentId: entry.parentId }),
});

export const organisationRoutes: ModuleRoutes = {
  'GET /organisation/units': read('HR_ADMIN', ({ state }): OrganisationList => {
    const byTheirNames = [...state.orgUnits].sort(
      (a, b) => byName(a.name, b.name) || byText(a.id, b.id),
    );
    return {
      items: organisationOrgUnitMapper
        .inListOrder(byTheirNames)
        .map((entry) => answerOf(state, entry)),
    };
  }),

  'POST /organisation/units': write('HR_ADMIN', (context): OrgUnit => {
    const { state, now } = context;
    const request = readBody<AddOrgUnitRequest>(context.body, {
      level: oneOfThese(ORG_UNIT_LEVELS),
      parentId: nullOr(anId),
      name: aName,
      code: aCode,
    });
    const name = request.name.trim();
    const code = request.code.trim();
    checkParent(state, request.level, request.parentId);
    checkFree(state, request.parentId, { name, code });
    const entry: OrgUnitRow = {
      id: context.newId<OrgUnitId>(),
      level: request.level,
      name,
      code,
      parentId: request.parentId,
      externalId: null,
      isActive: true,
      updatedAt: now.toISOString() as IsoDateTime,
    };
    state.orgUnits = withRow(state.orgUnits, entry);
    context.audit({
      action: 'ORG_UNIT_ADDED',
      entityType: 'ORG_UNIT',
      entityId: entry.id,
      entityLabel: orgUnitLabel(entry),
      facts: { ...placeFacts(entry), name, code },
    });
    return answerOf(state, entry);
  }),

  'PATCH /organisation/units/:id': write('HR_ADMIN', (context): OrgUnit => {
    const { state, params, now } = context;
    const request = readBody<ChangeOrgUnitRequest>(context.body, {
      name: aName,
      code: aCode,
      isActive: aYesOrNo,
    });
    const before = entryOf(state, params['id']);
    const wanted = {
      name: request.name.trim(),
      code: request.code.trim(),
      isActive: request.isActive,
    };
    const changed = (['name', 'code', 'isActive'] as const).filter(
      (field) => before[field] !== wanted[field],
    );
    if (changed.length === 0) {
      return answerOf(state, before);
    }
    checkFree(state, before.parentId, wanted, before.id);
    const after: OrgUnitRow = {
      ...before,
      ...wanted,
      updatedAt: now.toISOString() as IsoDateTime,
    };
    state.orgUnits = withRow(state.orgUnits, after);
    context.audit({
      action: 'ORG_UNIT_CHANGED',
      entityType: 'ORG_UNIT',
      entityId: after.id,
      entityLabel: orgUnitLabel(after),
      facts: {
        ...placeFacts(before),
        ...Object.fromEntries(
          changed.flatMap((field) => [
            [`${field}Before`, before[field]],
            [`${field}After`, wanted[field]],
          ]),
        ),
      },
    });
    return answerOf(state, after);
  }),

  'DELETE /organisation/units/:id': write('HR_ADMIN', (context): null => {
    const { state, params } = context;
    readNoBody(context.body);
    const entry = entryOf(state, params['id']);
    const { _count: uses } = recordOf(state, entry);
    if (uses.divisionOf + uses.branchOf + uses.unitOf + uses.children > 0) {
      throw refuse(
        'ORG_UNIT_IN_USE',
        'People or entries below it use this entry. Retire it instead.',
      );
    }
    state.orgUnits = withoutRow(state.orgUnits, entry.id);
    context.audit({
      action: 'ORG_UNIT_REMOVED',
      entityType: 'ORG_UNIT',
      entityId: entry.id,
      entityLabel: orgUnitLabel(entry),
      facts: { ...placeFacts(entry), name: entry.name, code: entry.code },
    });
    return null;
  }),
};
