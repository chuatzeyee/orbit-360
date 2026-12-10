import {
  ANONYMOUS_GROUP_TYPES,
  CYCLE_MINIMUM_CEILING,
  CYCLE_MINIMUM_DEFAULT,
  CYCLE_MINIMUM_FLOOR,
  RATER_GROUP_TYPES,
  isRaterGroupType,
  type FieldError,
  type RaterGroupType,
} from '@orbit360/contract';

/**
 * The rater groups a cycle uses and its one minimum, as pure rules. Whether a group is identified or anonymous
 * follows from the group and is no setting; the minimum is held by each
 * anonymous group the cycle uses and nowhere else.
 */

/** One row of `cycle_rater_groups`, as this feature holds it. */
export interface RaterGroupSetting {
  readonly groupType: RaterGroupType;
  readonly isAnonymous: boolean;
  /** The minimum of an anonymous group; `null` for an identified one. */
  readonly minResponses: number | null;
}

/** A rater group a cycle uses, with its minimum where it is anonymous: what the counts of a group are judged against. */
export interface GroupInUse {
  readonly raterGroupType: RaterGroupType;
  readonly minimum: number | null;
}

/** What a request says about the groups and the minimum, before anything is trusted. */
export interface ConfigurationRequest {
  /** The whole set of groups the cycle is to use; left out of a change, the stored groups stay. */
  readonly raterGroups?: unknown;
  /** Left out, the stored value stays, or the default where there is none. */
  readonly minimum?: unknown;
}

export type Configuration =
  | {
      readonly ok: true;
      /** The settings the cycle is to hold, in the fixed order. */
      readonly settings: readonly RaterGroupSetting[];
      /** The stored groups the cycle no longer uses. */
      readonly removed: readonly RaterGroupType[];
      /** The one minimum of the anonymous groups; `null` where the cycle uses none. */
      readonly minimum: number | null;
    }
  | { readonly ok: false; readonly faults: readonly FieldError[] };

const isAnonymousGroup = (groupType: RaterGroupType): boolean =>
  (ANONYMOUS_GROUP_TYPES as readonly RaterGroupType[]).includes(groupType);

/** Items in the fixed order of the rater groups: self, manager, peer, direct report. */
export function inFixedOrder<T>(
  items: readonly T[],
  groupOf: (item: T) => RaterGroupType,
): T[] {
  return [...items].sort(
    (a, b) =>
      RATER_GROUP_TYPES.indexOf(groupOf(a)) -
      RATER_GROUP_TYPES.indexOf(groupOf(b)),
  );
}

/**
 * The settings a cycle is to hold, from a request and, for a change, from
 * what is stored; or every field at fault.
 */
export function configure(
  request: ConfigurationRequest,
  stored: readonly RaterGroupSetting[] = [],
): Configuration {
  const groupsFault = faultInGroups(request.raterGroups, stored.length > 0);
  const groups = groupsFault
    ? []
    : ((request.raterGroups as readonly RaterGroupType[] | undefined) ??
      stored.map((setting) => setting.groupType));
  const usesAnonymousGroup = groups.some(isAnonymousGroup);
  const minimumFault = faultInMinimum(
    request.minimum,
    usesAnonymousGroup || groupsFault !== null,
  );
  const faults = [groupsFault, minimumFault].filter(
    (fault): fault is FieldError => fault !== null,
  );
  if (faults.length > 0) {
    return { ok: false, faults };
  }

  const value =
    (request.minimum as number | undefined) ??
    stored.find((setting) => setting.minResponses !== null)?.minResponses ??
    CYCLE_MINIMUM_DEFAULT;
  const settings = inFixedOrder(groups, (groupType) => groupType).map(
    (groupType) => ({
      groupType,
      isAnonymous: isAnonymousGroup(groupType),
      minResponses: isAnonymousGroup(groupType) ? value : null,
    }),
  );
  return {
    ok: true,
    settings,
    removed: stored
      .map((setting) => setting.groupType)
      .filter((groupType) => !groups.includes(groupType)),
    minimum: usesAnonymousGroup ? value : null,
  };
}

function faultInGroups(
  raterGroups: unknown,
  mayBeLeftOut: boolean,
): FieldError | null {
  const fault = (message: string) => ({ path: 'raterGroups', message });
  if (raterGroups === undefined && mayBeLeftOut) {
    return null;
  }
  if (!Array.isArray(raterGroups) || raterGroups.length === 0) {
    return fault('A cycle needs at least one rater group.');
  }
  if (!raterGroups.every(isRaterGroupType)) {
    return fault(
      `Each rater group must be one of ${RATER_GROUP_TYPES.join(', ')}.`,
    );
  }
  if (new Set(raterGroups).size !== raterGroups.length) {
    return fault('Each rater group may be named once.');
  }
  return null;
}

function faultInMinimum(
  minimum: unknown,
  hasSomewhereToHoldIt: boolean,
): FieldError | null {
  const fault = (message: string) => ({ path: 'minimum', message });
  if (minimum === undefined) {
    return null;
  }
  const inRange =
    typeof minimum === 'number' &&
    Number.isInteger(minimum) &&
    minimum >= CYCLE_MINIMUM_FLOOR &&
    minimum <= CYCLE_MINIMUM_CEILING;
  if (!inRange) {
    return fault(
      `The minimum must be a whole number from ${CYCLE_MINIMUM_FLOOR} to ${CYCLE_MINIMUM_CEILING}.`,
    );
  }
  return hasSomewhereToHoldIt
    ? null
    : fault(
        'A minimum can be set only where the cycle uses the peer or the direct-report group.',
      );
}
