import {
  CYCLE_MINIMUM_FLOOR,
  RATER_GROUP_TYPES,
  isRaterGroupType,
  type AnonymousGroupType,
  type IdentifiedGroupType,
} from '@orbit360/contract';
import { ComputationRefused, REASONS } from './failure-reasons';

/** One row of `cycle_rater_groups`, as stored. */
export interface GroupSetting {
  readonly groupType: string;
  readonly isAnonymous: boolean;
  readonly minResponses: number | null;
}

/** A rater group the cycle uses, once its row has passed the check. */
export type CheckedGroup =
  | { readonly raterGroupType: IdentifiedGroupType }
  | { readonly raterGroupType: AnonymousGroupType; readonly minimum: number };

/**
 * refuses a cycle whose rater-group rows break the anonymity
 * rule, before anything is read from `responses`. Self and manager are
 * identified, peers and direct reports are anonymous with a whole-number
 * minimum of 3 or more, and no setting can change which is which. The groups
 * are returned in the fixed order, each anonymous one with the cycle's own
 * minimum, which is the only minimum the computation applies.
 */
export function checkSettings(rows: readonly GroupSetting[]): CheckedGroup[] {
  const checked = rows.map((row): CheckedGroup => {
    const group = row.groupType;
    if (!isRaterGroupType(group)) {
      throw new ComputationRefused(REASONS.unknownGroup);
    }
    if (group === 'SELF' || group === 'MANAGER') {
      if (row.isAnonymous) {
        throw new ComputationRefused(REASONS.recordedAsAnonymous(group));
      }
      return { raterGroupType: group };
    }
    if (!row.isAnonymous) {
      throw new ComputationRefused(REASONS.recordedAsIdentified(group));
    }
    const minimum = row.minResponses;
    if (
      minimum === null ||
      !Number.isInteger(minimum) ||
      minimum < CYCLE_MINIMUM_FLOOR
    ) {
      throw new ComputationRefused(REASONS.minimumTooLow(group));
    }
    return { raterGroupType: group, minimum };
  });
  return [...checked].sort(
    (a, b) =>
      RATER_GROUP_TYPES.indexOf(a.raterGroupType) -
      RATER_GROUP_TYPES.indexOf(b.raterGroupType),
  );
}
