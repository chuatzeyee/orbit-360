import {
  ORG_UNIT_CODE_MAX_LENGTH,
  ORG_UNIT_CODE_PATTERN,
  ORG_UNIT_NAME_MAX_LENGTH,
  orgUnitLabel,
  structureWords,
  type AddOrgUnitRequest,
  type AuditValue,
  type ChangeOrgUnitRequest,
  type FieldError,
  type IsoDateTime,
  type OrgLevel,
  type OrgLevelId,
  type OrgStructureDetail,
  type OrgUnit,
  type OrgUnitId,
  type OrganisationList,
  type RemoveOrgLevelRequest,
  type SaveOrgLevelsRequest,
} from '@orbit360/contract';
import {
  organisationOrgUnitMapper,
  organisationStructureRules,
  userPersonPlaceRules,
} from '@orbit360/engine';
import { invalid, notFound, refuse, validationFailed } from '../../answers';
import { read, write, type WriteContext } from '../context';
import { anId, nullOr, readBody, readNoBody, type Check } from '../logic/request-body';
import { byName, byText } from '../../query';
import type { ModuleRoutes } from '../registry';
import type { OrgUnitRow, ReadState } from '../state';
import { rowOf, withRow, withoutRow } from '../store';
import { siteSettingsOf } from './site-settings';

/**
 * The organisation list and the structure it hangs on: the organisation's
 * own levels, the entries of each inside an entry of the level above. An
 * entry never changes level or parent outside a change of the structure; one
 * that people or entries below it use is retired, never removed.
 */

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

/** An entry as the engine's mapper reads it: with how many people hold it or one below it, and how many entries sit under it. */
function recordOf(
  state: ReadState,
  entry: OrgUnitRow,
): organisationOrgUnitMapper.OrgUnitRecord {
  const within = userPersonPlaceRules.treeOf(entry.id, state.orgUnits);
  return {
    ...entry,
    updatedAt: new Date(entry.updatedAt),
    _count: {
      people: state.users.filter(
        ({ unitId }) => unitId !== null && within.has(unitId),
      ).length,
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

/** An entry of the top level has no parent; any other has an active one of the level above. The level is one of the structure. */
function checkPlace(
  state: ReadState,
  levelId: string,
  parentId: string | null,
): OrgLevel {
  const words = structureWords(state.structure);
  const level = words.level(levelId as OrgLevelId);
  if (level === null) {
    throw invalid('levelId', 'Choose a level of the organisation.');
  }
  const above = words.above(level.id);
  const parent =
    parentId === null ? undefined : rowOf(state.orgUnits, parentId);
  const fits =
    above === null
      ? parentId === null
      : parent?.levelId === above.id && parent.isActive;
  if (!fits) {
    throw invalid(
      'parentId',
      above === null
        ? `A ${level.singular} has no parent.`
        : `Choose a ${above.singular}.`,
    );
  }
  return level;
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

/** Where an entry sits, as every audit entry of the list records it: its level in the organisation's own word, and its parent where it has one. */
const placeFacts = (
  state: ReadState,
  entry: OrgUnitRow,
): Record<string, AuditValue> => ({
  level: structureWords(state.structure).level(entry.levelId)?.singular ?? '',
  ...(entry.parentId === null ? {} : { parentId: entry.parentId }),
});

/** The structure with what each level holds. */
function structureOf(state: ReadState): OrgStructureDetail {
  const counts = organisationStructureRules.levelCounts(storedOf(state));
  return {
    ...state.structure,
    levels: state.structure.levels.map((level) => ({
      ...level,
      ...(counts.get(level.id) ?? { unitCount: 0, peopleCount: 0 }),
    })),
  };
}

const storedOf = (state: ReadState): organisationStructureRules.StoredStructure => ({
  ...state.structure,
  units: state.orgUnits,
  people: state.users,
});

/** Turns a refusal of the engine's rules into the one the wire carries. */
function refused(refusal: organisationStructureRules.StructureRefusal): Error {
  switch (refusal.code) {
    case 'VALIDATION_FAILED':
      return invalid(refusal.path, refusal.message);
    case 'NOT_FOUND':
      return notFound();
    case 'LIMIT':
      // The demonstration has no ceiling; the rule is given none to reach.
      return invalid('levels', 'The organisation list is full.');
    case 'ORG_LEVEL_FIXED':
      return refuse(refusal.code, refusal.message);
    case 'ORG_STRUCTURE_STALE':
      return refuse(refusal.code, refusal.message, refusal.details);
    case 'ORG_LEVEL_TAKEN':
      return refuse(refusal.code, refusal.message, refusal.details);
    case 'ORG_LEVEL_IN_USE':
      return refuse(refusal.code, refusal.message, refusal.details);
    case 'ORG_LEVEL_NEEDS_FILL':
      return refuse(refusal.code, refusal.message, refusal.details);
    case 'ORG_LEVEL_CLASH':
      return refuse(refusal.code, refusal.message, refusal.details);
  }
}

/** Puts what a change of the structure left in place of what was stored. */
function store(
  context: WriteContext,
  change: organisationStructureRules.StructureChange,
): void {
  const { state, now } = context;
  const at = now.toISOString() as IsoDateTime;
  const before = new Map(state.orgUnits.map((unit) => [unit.id, unit]));
  const { levels, nameLevelId, editCounter } = change.state;
  state.structure = { levels, nameLevelId, editCounter };
  state.orgUnits = change.state.units.map((unit): OrgUnitRow => {
    const was = before.get(unit.id as OrgUnitId);
    return was && was.parentId === unit.parentId
      ? was
      : {
          id: unit.id as OrgUnitId,
          levelId: unit.levelId as OrgLevelId,
          name: unit.name,
          code: unit.code,
          parentId: unit.parentId as OrgUnitId | null,
          externalId: was?.externalId ?? null,
          isActive: unit.isActive,
          updatedAt: at,
        };
  });
  const unitOf = new Map(change.state.people.map(({ id, unitId }) => [id, unitId]));
  state.users = state.users.map((user) =>
    unitOf.get(user.id) === user.unitId
      ? user
      : {
          ...user,
          unitId: (unitOf.get(user.id) ?? null) as OrgUnitId | null,
          updatedAt: at,
        },
  );
}

const aCounter: Check = (value, path, faults) => {
  if (!Number.isInteger(value) || (value as number) < 0) {
    faults.push({ path, message: 'Must be a whole number, 0 or more.' });
  }
};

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
      levelId: anId,
      parentId: nullOr(anId),
      name: aName,
      code: aCode,
    });
    const name = request.name.trim();
    const code = request.code.trim();
    checkPlace(state, request.levelId, request.parentId);
    checkFree(state, request.parentId, { name, code });
    const entry: OrgUnitRow = {
      id: context.newId<OrgUnitId>(),
      levelId: request.levelId,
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
      facts: { ...placeFacts(state, entry), name, code },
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
        ...placeFacts(state, before),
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
    if (uses.people + uses.children > 0) {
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
      facts: { ...placeFacts(state, entry), name: entry.name, code: entry.code },
    });
    return null;
  }),

  'GET /organisation/structure': read(
    'HR_ADMIN',
    ({ state }): OrgStructureDetail => structureOf(state),
  ),

  'PUT /organisation/structure': write(
    'SUPER_ADMIN',
    (context): OrgStructureDetail => {
      const { state } = context;
      const body = (context.body ?? {}) as Partial<SaveOrgLevelsRequest>;
      const levels = Array.isArray(body.levels) ? body.levels : null;
      if (
        levels === null ||
        levels.some(
          (level) =>
            typeof level !== 'object' ||
            level === null ||
            typeof level.singular !== 'string' ||
            typeof level.plural !== 'string' ||
            (level.id !== null && typeof level.id !== 'string'),
        )
      ) {
        throw invalid('levels', 'Send the levels, each with its two words.');
      }
      const faults: FieldError[] = [];
      aCounter(body.editCounter, 'editCounter', faults);
      if (body.fill !== undefined && body.fill !== 'CARRY') {
        faults.push({ path: 'fill', message: 'Must be CARRY, or left out.' });
      }
      if (faults.length > 0) {
        throw validationFailed(faults);
      }
      let made = 0;
      const outcome = organisationStructureRules.saveLevels(
        storedOf(state),
        { ...body, levels, editCounter: body.editCounter as number },
        {
          organisationName: siteSettingsOf(state, context.now).companyName,
          unitsMost: Number.MAX_SAFE_INTEGER,
          newLevelId: () => context.newId<OrgLevelId>(),
          newUnitId: () => {
            made += 1;
            return context.newId<OrgUnitId>();
          },
        },
      );
      if (!outcome.ok) {
        throw refused(outcome.refusal);
      }
      if (outcome.changed) {
        store(context, outcome);
        context.audit({
          action: 'ORG_STRUCTURE_CHANGED',
          entityType: 'ORG_UNIT',
          entityLabel: 'Structure',
          facts: {
            levels: outcome.state.levels
              .map(({ singular }) => singular)
              .join(', '),
            unitsAdded: made,
          },
        });
      }
      return structureOf(state);
    },
  ),

  'POST /organisation/structure/levels/:id/remove': write(
    'SUPER_ADMIN',
    (context): OrgStructureDetail => {
      const { state, params } = context;
      const { editCounter } = readBody<RemoveOrgLevelRequest>(context.body, {
        editCounter: aCounter,
      });
      const level = structureWords(state.structure).level(
        params['id'] as OrgLevelId,
      );
      const outcome = organisationStructureRules.removeLevel(
        storedOf(state),
        params['id'],
        editCounter,
      );
      if (!outcome.ok) {
        throw refused(outcome.refusal);
      }
      store(context, outcome);
      context.audit({
        action: 'ORG_LEVEL_REMOVED',
        entityType: 'ORG_UNIT',
        entityLabel: 'Structure',
        facts: {
          level: level?.singular ?? '',
          unitsRemoved: outcome.unitsRemoved.length,
          unitsMoved: outcome.unitsMoved,
          peopleMoved: outcome.peopleMoved,
        },
      });
      return structureOf(state);
    },
  ),
};
