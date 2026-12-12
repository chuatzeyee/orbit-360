import {
  ASSIGNMENT_STATUSES,
  CYCLE_SORT_FIELDS,
  CYCLE_STATUSES,
  RATER_GROUP_TYPES,
  type AddCycleRateesResult,
  type AssignmentGenerationResult,
  type CycleAssignmentSummary,
  type CycleCompletionSummary,
  type CycleDetail,
  type CycleRateeSummary,
  type CycleReportTemplateBinding,
  type CycleSummary,
  type OrgUnitId,
  type Page,
  type PeopleDirectoryOverview,
  type UserId,
} from '@orbit360/contract';
import {
  cycleCompletionMapper,
  cycleGenerationPlan,
  userPersonPlaceRules,
  type cycleAssignmentRules,
} from '@orbit360/engine';
import { Refusal, invalid } from '../../answers';
import {
  PAGING,
  byName,
  byText,
  holds,
  identifier,
  oneOf,
  orderOf,
  pageOf,
  pageWindow,
  readQuery,
  searchText,
  sortingBy,
  trueOrFalse,
} from '../../query';
import {
  assignmentSummaryOf,
  bindingOf,
  groupOrder,
  groupsInUseOf,
  type WireAssignment,
  type WireBinding,
} from '../adapters/cycles';
import { everyRow, pageFrom } from '../adapters/lists';
import { fieldsOf, type Asked, type Built } from '../context';

const cycleId = (asked: Asked) => ({ cycle_id: asked.params['cycleId'] });

const readCycle = (asked: Asked): Promise<CycleDetail> =>
  asked.call<CycleDetail>('cycle', cycleId(asked));

/** Every assignment of the run of the address, whatever its number. */
export const everyAssignment = (
  asked: Asked,
  args: Readonly<Record<string, unknown>> = cycleId(asked),
): Promise<WireAssignment[]> =>
  everyRow<WireAssignment>(asked, 'cycle_assignments', args);

/**
 * The runs of the workspace. A plan bounds them to a few, so all are read
 * and the search, the order and the page are applied here, as the list page
 * asks for them: the database orders by creation only.
 */
export const cycles: Built = async (asked): Promise<Page<CycleSummary>> => {
  const wanted = readQuery(asked.query, {
    ...PAGING,
    ...sortingBy(CYCLE_SORT_FIELDS),
    status: oneOf(CYCLE_STATUSES),
    includeArchived: trueOrFalse,
  });
  if (wanted.status !== undefined && wanted.includeArchived !== undefined) {
    throw invalid(
      'includeArchived',
      'Send either status or includeArchived, not both.',
    );
  }
  const { sort, direction } = orderOf(wanted, {
    sort: 'createdAt',
    direction: 'desc',
  });
  const sign = direction === 'desc' ? -1 : 1;
  const compare = sort === 'name' ? byName : byText;
  const rows = (
    await everyRow<CycleSummary>(
      asked,
      'cycles',
      {},
      wanted.status === undefined
        ? { includeArchived: wanted.includeArchived === true }
        : { status: wanted.status },
    )
  )
    .filter((cycle) => holds(cycle.name, wanted.search))
    .sort(
      (a, b) => sign * compare(a[sort], b[sort]) || sign * byText(a.id, b.id),
    );
  return pageOf(rows, pageWindow(wanted));
};

export const createCycle: Built = (asked) =>
  asked.call('create_cycle', { body: JSON.stringify(asked.body) });

export const cycle: Built = readCycle;

/** What the feedback of a draft cycle is for. Fixed once the cycle starts. */
export const setCyclePurpose: Built = (asked) =>
  asked.call('set_cycle_purpose', {
    ...cycleId(asked),
    purpose: fieldsOf(asked.body)['purpose'],
  });

/** What a person is told before answering in a cycle, and whether they have read it. */
export const cycleNotice: Built = (asked) =>
  asked.call('cycle_notice', cycleId(asked));

export const acknowledgeNotice: Built = (asked) =>
  asked.call('acknowledge_notice', cycleId(asked));

export const cycleReadiness: Built = (asked) =>
  asked.call('cycle_readiness', cycleId(asked));

export const activateCycle: Built = (asked) => {
  const confirmed = fieldsOf(asked.body)['confirmedSmallGroups'];
  if (!Array.isArray(confirmed)) {
    throw invalid('confirmedSmallGroups', 'Must be a list.');
  }
  return asked.call('activate_cycle', {
    ...cycleId(asked),
    confirmed: JSON.stringify(confirmed),
  });
};

export const closeCycle: Built = (asked) =>
  asked.call('close_cycle', cycleId(asked));

export const releaseResults: Built = (asked) =>
  asked.call('release_results', { ...cycleId(asked), released: true });

interface WireRatees {
  readonly items: readonly CycleRateeSummary[];
}

const readRatees = (asked: Asked): Promise<WireRatees> =>
  asked.call<WireRatees>('cycle_ratees', cycleId(asked));

/** The reviewees of a run: all are read, then searched, filtered and paged here. */
export const cycleRatees: Built = async (
  asked,
): Promise<Page<CycleRateeSummary>> => {
  const wanted = readQuery(asked.query, {
    ...PAGING,
    search: searchText,
    unitId: identifier<OrgUnitId>(),
  });
  // The entry asked for and every entry below it. A reviewee is known here
  // by the entry beside their name, so the pages offer entries of that level
  // and above.
  const within =
    wanted.unitId === undefined
      ? null
      : userPersonPlaceRules.treeOf(
          wanted.unitId,
          (await asked.call<PeopleDirectoryOverview>('people_overview')).units,
        );
  const rows = (await readRatees(asked)).items
    .filter(({ ratee }) => holds(ratee.displayName, wanted.search))
    .filter(
      ({ ratee }) =>
        within === null || (ratee.unit !== null && within.has(ratee.unit.id)),
    );
  return pageOf(rows, pageWindow(wanted));
};

/**
 * Adds people to a draft's list. The database takes the whole list, so the
 * list as it stands is read first and sent back with the additions; a person
 * already on it is counted and left alone.
 */
export const addCycleRatees: Built = async (
  asked,
): Promise<AddCycleRateesResult> => {
  const userIds = fieldsOf(asked.body)['userIds'];
  if (
    !Array.isArray(userIds) ||
    userIds.length === 0 ||
    userIds.some((id) => typeof id !== 'string')
  ) {
    throw invalid('userIds', 'Name at least one person.');
  }
  const onList = new Set(
    (await readRatees(asked)).items.map(({ ratee }) => ratee.id as string),
  );
  const toAdd = [...new Set(userIds as string[])].filter(
    (id) => !onList.has(id),
  );
  if (toAdd.length > 0) {
    await asked.call('set_cycle_ratees', {
      ...cycleId(asked),
      people: JSON.stringify([...onList, ...toAdd]),
    });
  }
  return {
    addedCount: toAdd.length,
    alreadyOnListCount: userIds.length - toAdd.length,
  };
};

/**
 * The assignments of a run. The database filters and pages; it has no search
 * by name, so a search reads every assignment and is applied here.
 */
export const cycleAssignments: Built = async (
  asked,
): Promise<Page<CycleAssignmentSummary>> => {
  const wanted = readQuery(asked.query, {
    ...PAGING,
    search: searchText,
    rateeId: identifier<UserId>(),
    raterId: identifier<UserId>(),
    raterGroupType: oneOf(RATER_GROUP_TYPES),
    status: oneOf(ASSIGNMENT_STATUSES),
  });
  const { search, page, pageSize, ...filter } = wanted;
  const window = pageWindow({ page, pageSize });
  if (search === undefined) {
    const read = await asked.call<{
      readonly items: readonly WireAssignment[];
      readonly total: number;
    }>('cycle_assignments', {
      ...cycleId(asked),
      filter: JSON.stringify({ ...filter, ...window }),
    });
    return pageFrom(
      { items: read.items.map(assignmentSummaryOf), total: read.total },
      window,
    );
  }
  const rows = (
    await everyRow<WireAssignment>(
      asked,
      'cycle_assignments',
      cycleId(asked),
      filter,
    )
  )
    .filter(
      ({ rater, ratee }) =>
        holds(ratee.displayName, search) || holds(rater.displayName, search),
    )
    .map(assignmentSummaryOf);
  return pageOf(rows, window);
};

/** Adds one assignment and answers with it as the list shows it. */
export const addAssignment: Built = async (
  asked,
): Promise<CycleAssignmentSummary> => {
  const { raterId, rateeId, raterGroupType } = fieldsOf(asked.body);
  const added = await asked.call<{ readonly assignmentIds: readonly string[] }>(
    'add_assignments',
    {
      ...cycleId(asked),
      assignment_rows: JSON.stringify([{ raterId, rateeId, raterGroupType }]),
    },
  );
  const [id] = added.assignmentIds;
  const listed = await asked.call<{ readonly items: readonly WireAssignment[] }>(
    'cycle_assignments',
    {
      ...cycleId(asked),
      filter: JSON.stringify({ raterId, rateeId, page: 1, pageSize: 100 }),
    },
  );
  const found = listed.items.find((each) => each.id === id);
  if (!found) {
    throw new Error('An assignment just added is not listed.');
  }
  return assignmentSummaryOf(found);
};

export const removeAssignment: Built = async (asked) => {
  await asked.call('remove_assignment', {
    ...cycleId(asked),
    assignment_id: asked.params['assignmentId'],
  });
  return null;
};

interface GenerationInputs {
  readonly status: string;
  readonly raterGroups: readonly cycleAssignmentRules.Candidate['raterGroupType'][];
  readonly rateeIds: readonly string[];
  readonly people: readonly {
    readonly id: string;
    readonly isActive: boolean;
    readonly managerId: string | null;
  }[];
  readonly assignments: readonly cycleAssignmentRules.ExistingAssignment[];
}

/**
 * The self, manager and direct-report assignments of a draft, planned by the
 * engine from the reporting line as it stands and then written: what no
 * longer holds is removed first, so that a pair whose relationship changed is
 * free before its new assignment is added. Peers are the administrator's
 * choice: none is made and none is removed.
 *
 * The writes are separate calls. If one fails, the run keeps what was
 * written before it and the page reads the list again.
 */
export const generateAssignments: Built = async (
  asked,
): Promise<AssignmentGenerationResult> => {
  const inputs = await asked.call<GenerationInputs>(
    'generation_inputs',
    cycleId(asked),
  );
  if (inputs.status !== 'DRAFT') {
    throw new Refusal(
      'CYCLE_NOT_DRAFT',
      'This can be changed only while the cycle is a draft.',
      { status: inputs.status },
    );
  }
  if (inputs.rateeIds.length === 0) {
    throw new Refusal('CYCLE_HAS_NO_RATEES', 'The cycle has no reviewees yet.');
  }
  const plan = cycleGenerationPlan.planGeneration({
    groupsInUse: new Set(inputs.raterGroups),
    rateeIds: inputs.rateeIds,
    people: new Map(
      inputs.people.map(({ id, isActive, managerId }) => [
        id,
        { isActive, managerId },
      ]),
    ),
    existing: inputs.assignments,
  });
  for (const { id } of plan.toRemove) {
    await asked.call('remove_assignment', {
      ...cycleId(asked),
      assignment_id: id,
    });
  }
  if (plan.toCreate.length > 0) {
    await asked.call('add_assignments', {
      ...cycleId(asked),
      assignment_rows: JSON.stringify(plan.toCreate),
    });
  }
  const invalidIds = new Map(
    plan.invalid.map(({ assignment, reasons }) => [assignment.id, reasons]),
  );
  const listed =
    invalidIds.size === 0 ? [] : await everyAssignment(asked);
  return {
    groups: plan.groups,
    rateesWithoutManagerCount: plan.rateesWithoutManagerCount,
    invalidAssignments: listed
      .filter(({ id }) => invalidIds.has(id))
      .map((each) => ({
        assignment: assignmentSummaryOf(each),
        reasons: invalidIds.get(each.id) ?? [],
      }))
      .sort(
        (a, b) =>
          byName(a.assignment.ratee.displayName, b.assignment.ratee.displayName) ||
          byName(a.assignment.rater.displayName, b.assignment.rater.displayName) ||
          byText(a.assignment.id, b.assignment.id),
      ),
  };
};

/**
 * Who has taken part, never what they said: folded by the engine from the
 * status of every assignment, exactly as the figures are folded everywhere
 * else, so that a group under its minimum is counted by the one rule.
 */
export const cycleCompletion: Built = async (
  asked,
): Promise<CycleCompletionSummary> => {
  const read = await readCycle(asked);
  const assignments = await everyAssignment(asked);
  return cycleCompletionMapper.toCycleCompletionSummary(
    read.status,
    groupsInUseOf(read),
    assignments
      .sort(
        (a, b) => groupOrder(a.raterGroupType) - groupOrder(b.raterGroupType),
      )
      .map(({ ratee, raterGroupType, status }) => ({
        rateeId: ratee.id,
        raterGroupType,
        status,
        count: 1,
      })),
  );
};

const readBinding = async (
  asked: Asked,
): Promise<CycleReportTemplateBinding> =>
  bindingOf(
    asked.params['cycleId'],
    await asked.call<WireBinding>('cycle_template', cycleId(asked)),
    asked.now,
  );

export const cycleTemplate: Built = readBinding;

/**
 * Binds a draft run to a template version. The version the administrator
 * saw bound is compared first, so that a change made by someone else in the
 * meantime is not silently replaced.
 */
export const bindTemplate: Built = async (
  asked,
): Promise<CycleReportTemplateBinding> => {
  const { templateVersionId, expectedCurrentVersionId } = fieldsOf(asked.body);
  if (typeof templateVersionId !== 'string') {
    throw invalid('templateVersionId', 'Choose a version of a template.');
  }
  const current = await readBinding(asked);
  if (current.templateVersionId !== expectedCurrentVersionId) {
    throw new Refusal(
      'CYCLE_REPORT_TEMPLATE_STALE',
      'Someone else changed this cycle’s report template since you opened it.',
    );
  }
  if (current.templateVersionId === templateVersionId) {
    return current;
  }
  return bindingOf(
    asked.params['cycleId'],
    await asked.call<WireBinding>('bind_template', {
      ...cycleId(asked),
      version_id: templateVersionId,
    }),
    asked.now,
  );
};
