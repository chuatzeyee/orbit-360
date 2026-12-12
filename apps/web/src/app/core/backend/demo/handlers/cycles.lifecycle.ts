import {
  ANONYMOUS_GROUP_TYPES,
  CYCLE_DESCRIPTION_MAX_LENGTH,
  CYCLE_MINIMUM_CEILING,
  CYCLE_MINIMUM_FLOOR,
  CYCLE_NAME_MAX_LENGTH,
  CYCLE_PURPOSE_VALUES,
  RATER_GROUP_TYPES,
  type ActivateCycleRequest,
  type CreateCycleRequest,
  type CycleDetail,
  type CycleId,
  type FieldError,
  type IsoDateTime,
} from '@orbit360/contract';
import { cycleConfiguration, cycleDates, cycleState } from '@orbit360/engine';
import { invalid, validationFailed } from '../../answers';
import { DEFAULT_REPORT_TEMPLATE_VERSION_ID } from '../seed/report-templates';
import { write, type WriteContext } from '../context';
import {
  cycleOf,
  cycleRefusal,
  detailOf,
  requireState,
} from '../logic/cycle-reads';
import { readinessOf } from '../logic/cycle-readiness';
import { keptCoachOf } from '../logic/coach';
import { roleAtLeast } from '../logic/people';
import {
  aDate,
  aListOf,
  aNameUpTo,
  anId,
  anObjectOf,
  leftOutOr,
  oneOfThese,
  optionally,
  readBody,
  readNoBody,
  textUpTo,
  type Check,
} from '../logic/request-body';
import { storeResults } from '../logic/results';
import { byName } from '../../query';
import type { ModuleRoutes } from '../registry';
import type { CycleRow, ReadState } from '../state';

/**
 * The life of a cycle: a draft is created, activated once it is ready,
 * closed, and its results released. No cycle moves backwards. Closing
 * computes the results by the engine's rule and stores them already under
 * the minimum; nothing of a result exists before that.
 */

const A_MINIMUM: Check = (value, path, faults) => {
  const inRange =
    Number.isInteger(value) &&
    (value as number) >= CYCLE_MINIMUM_FLOOR &&
    (value as number) <= CYCLE_MINIMUM_CEILING;
  if (!inRange) {
    faults.push({
      path,
      message: `The minimum must be a whole number from ${CYCLE_MINIMUM_FLOOR} to ${CYCLE_MINIMUM_CEILING}.`,
    });
  }
};

const TRUE_OR_FALSE: Check = (value, path, faults) => {
  if (typeof value !== 'boolean') {
    faults.push({ path, message: 'Must be true or false.' });
  }
};

const iso = (moment: Date): IsoDateTime => moment.toISOString() as IsoDateTime;

/** Puts a changed cycle in place of the one it was. */
function put(context: WriteContext, cycle: CycleRow): CycleRow {
  context.state.cycles = context.state.cycles.map((each) =>
    each.id === cycle.id ? cycle : each,
  );
  return cycle;
}

/** Why a questionnaire version cannot be bound to a cycle, or `null` where it is on offer. */
function unavailableReason(state: ReadState, versionId: string) {
  const version = state.surveyVersions.find(({ id }) => id === versionId);
  if (!version) {
    return 'NOT_FOUND' as const;
  }
  const survey = state.surveys.find(({ id }) => id === version.surveyId);
  if (survey?.status === 'ARCHIVED') {
    return 'SURVEY_ARCHIVED' as const;
  }
  return version.withdrawnAt === null ? null : ('VERSION_WITHDRAWN' as const);
}

export const lifecycleRoutes: ModuleRoutes = {
  // Creates a draft. The name is stored without its surrounding spaces and
  // must be free; the questionnaire version must be on offer now.
  'POST /cycles': write('HR_ADMIN', (context): CycleDetail => {
    const { state, me, now, today } = context;
    const request = readBody<CreateCycleRequest>(context.body, {
      name: aNameUpTo(CYCLE_NAME_MAX_LENGTH),
      description: optionally(textUpTo(CYCLE_DESCRIPTION_MAX_LENGTH)),
      surveyVersionId: anId,
      startDate: aDate,
      endDate: aDate,
      raterGroups: aListOf(oneOfThese(RATER_GROUP_TYPES), {
        min: 1,
        distinctBy: (group) => group,
      }),
      minimum: leftOutOr(A_MINIMUM),
      purpose: leftOutOr(oneOfThese(CYCLE_PURPOSE_VALUES)),
      coach: leftOutOr(TRUE_OR_FALSE),
    });
    const configuration = cycleConfiguration.configure(request);
    const faults: FieldError[] = [
      ...(cycleDates.isLater(request.endDate, request.startDate)
        ? []
        : [
            {
              path: 'endDate',
              message: 'The end date must be later than the start date.',
            },
          ]),
      ...(configuration.ok ? [] : configuration.faults),
    ];
    if (!configuration.ok || faults.length > 0) {
      throw validationFailed(faults);
    }
    // The coach is a super administrator's to set, and only where the organisation has switched it on.
    if (request.coach === true) {
      const coach = keptCoachOf(state);
      if (
        !roleAtLeast(me.role, 'SUPER_ADMIN') ||
        !(coach.allowed && coach.on && coach.supportContact)
      ) {
        throw invalid('coach', 'The coach is not switched on for the organisation.');
      }
    }
    const name = request.name.trim();
    if (state.cycles.some((cycle) => byName(cycle.name, name) === 0)) {
      throw cycleRefusal('CYCLE_NAME_TAKEN');
    }
    const reason = unavailableReason(state, request.surveyVersionId);
    if (reason !== null) {
      throw cycleRefusal('CYCLE_SURVEY_VERSION_NOT_AVAILABLE', { reason });
    }
    const cycle: CycleRow = {
      id: context.newId<CycleId>(),
      name,
      description: request.description ?? null,
      status: 'DRAFT',
      startDate: request.startDate,
      endDate: request.endDate,
      surveyVersionId: request.surveyVersionId,
      reportTemplateVersionId: DEFAULT_REPORT_TEMPLATE_VERSION_ID,
      raterGroups: configuration.settings,
      resultsStatus: null,
      resultsComputedAt: null,
      resultsFailureReason: null,
      resultsExcludedAnswerCount: null,
      resultsReleased: false,
      resultsReleaseChangedAt: null,
      resultsReleaseChangedById: null,
      createdAt: iso(now),
      createdById: me.id,
      activatedAt: null,
      activatedById: null,
      closedAt: null,
      closedById: null,
      archivedAt: null,
      archivedById: null,
      reportTemplateFrozenAt: null,
      ...(request.purpose ? { purpose: request.purpose } : {}),
      ...(request.coach === true ? { coach: true } : {}),
    };
    state.cycles = [...state.cycles, cycle];
    context.audit({
      action: 'CYCLE_CREATED',
      entityType: 'CYCLE',
      entityId: cycle.id,
      entityLabel: name,
      facts: {
        startDate: cycle.startDate,
        endDate: cycle.endDate,
        raterGroups: configuration.settings
          .map(({ groupType }) => groupType)
          .join(', '),
        ...(configuration.minimum === null
          ? {}
          : { minimum: configuration.minimum }),
      },
    });
    return detailOf(state, cycle, today);
  }),

  // The tests of the readiness check are applied again: a blocker refuses
  // with the readiness as it stands, and every group that can never be shown
  // must be among those the request confirms.
  'POST /cycles/:cycleId/activate': write(
    'HR_ADMIN',
    (context): CycleDetail => {
      const { state, params, me, now, today } = context;
      const key = (rateeId: string, group: string) => `${rateeId}:${group}`;
      const request = readBody<ActivateCycleRequest>(context.body, {
        confirmedSmallGroups: aListOf(
          anObjectOf({
            rateeId: anId,
            raterGroupType: oneOfThese(ANONYMOUS_GROUP_TYPES),
          }),
          {
            distinctBy: (group) => {
              const named = group as Partial<Record<string, unknown>> | null;
              return key(
                String(named?.['rateeId']),
                String(named?.['raterGroupType']),
              );
            },
          },
        ),
      });
      const cycle = cycleOf(state, params['cycleId']);
      requireState(cycle, cycleState.A_DRAFT_TO_ACTIVATE);
      const readiness = readinessOf(state, cycle, today);
      if (!readiness.canActivate) {
        throw cycleRefusal('CYCLE_NOT_READY', { readiness });
      }
      const confirmed = new Set(
        request.confirmedSmallGroups.map((group) =>
          key(group.rateeId, group.raterGroupType),
        ),
      );
      const smallGroups = readiness.smallGroups.filter(
        (group) => !confirmed.has(key(group.ratee.id, group.raterGroupType)),
      );
      if (smallGroups.length > 0) {
        throw cycleRefusal('CYCLE_SMALL_GROUPS_NOT_CONFIRMED', { smallGroups });
      }
      const active = put(context, {
        ...cycle,
        status: 'ACTIVE',
        activatedAt: iso(now),
        activatedById: me.id,
      });
      context.audit({
        action: 'CYCLE_ACTIVATED',
        entityType: 'CYCLE',
        entityId: cycle.id,
        entityLabel: cycle.name,
      });
      return detailOf(state, active, today);
    },
  ),

  // Closing is accepted on any day and writes no assignment and no answer.
  // The results are computed straight away: there is no queue in a browser.
  'POST /cycles/:cycleId/close': write('HR_ADMIN', (context): CycleDetail => {
    const { state, params, me, now, today } = context;
    readNoBody(context.body);
    const cycle = cycleOf(state, params['cycleId']);
    requireState(cycle, cycleState.AN_ACTIVE_CYCLE);
    put(context, {
      ...cycle,
      status: 'CLOSED',
      closedAt: iso(now),
      closedById: me.id,
      resultsStatus: 'NOT_COMPUTED',
    });
    context.audit({
      action: 'CYCLE_CLOSED',
      entityType: 'CYCLE',
      entityId: cycle.id,
      entityLabel: cycle.name,
    });
    storeResults(state, cycle.id, now);
    return detailOf(state, cycleOf(state, cycle.id), today);
  }),

  // Lets reviewees and their recorded managers read the reports. "Already
  // released" is tested before "not ready".
  'POST /cycles/:cycleId/release-results': write(
    'HR_ADMIN',
    (context): CycleDetail => {
      const { state, params, me, now, today } = context;
      readNoBody(context.body);
      const cycle = cycleOf(state, params['cycleId']);
      requireState(cycle, cycleState.A_CLOSED_CYCLE);
      const refusal = cycleState.refusalOfRelease({
        resultsReleased: cycle.resultsReleased,
        resultsStatus: cycle.resultsStatus,
        resultsComputedAt:
          cycle.resultsComputedAt === null
            ? null
            : new Date(cycle.resultsComputedAt),
      });
      if (refusal === 'CYCLE_RESULTS_ALREADY_RELEASED') {
        throw cycleRefusal(refusal);
      }
      if (refusal === 'CYCLE_RESULTS_NOT_READY') {
        throw cycleRefusal(refusal, {
          resultsStatus: cycle.resultsStatus ?? 'NOT_COMPUTED',
        });
      }
      const released = put(context, {
        ...cycle,
        resultsReleased: true,
        resultsReleaseChangedAt: iso(now),
        resultsReleaseChangedById: me.id,
        reportTemplateFrozenAt: cycle.reportTemplateFrozenAt ?? iso(now),
      });
      context.audit({
        action: 'RESULTS_RELEASED',
        entityType: 'CYCLE',
        entityId: cycle.id,
        entityLabel: cycle.name,
      });
      return detailOf(state, released, today);
    },
  ),
};
