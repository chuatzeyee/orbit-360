import {
  RATER_GROUP_TYPES,
  type AssignmentStatus,
  type CycleAssignmentSummary,
  type CycleDetail,
  type CycleReportTemplateBinding,
  type DirectoryPersonRef,
  type IsoDateTime,
  type RaterGroupType,
} from '@orbit360/contract';
import type { cycleConfiguration } from '@orbit360/engine';

/** An assignment as the database lists it: who reviews whom, in which group, and how far it is. */
export interface WireAssignment {
  readonly id: string;
  readonly rater: DirectoryPersonRef;
  readonly ratee: DirectoryPersonRef;
  readonly raterGroupType: RaterGroupType;
  readonly status: AssignmentStatus;
}

/** The platform has no form for several reviewees, so no assignment is in a review session. */
export function assignmentSummaryOf(
  wire: WireAssignment,
): CycleAssignmentSummary {
  return { ...wire, reviewSessionId: null } as CycleAssignmentSummary;
}

export const groupOrder = (group: RaterGroupType): number =>
  RATER_GROUP_TYPES.indexOf(group);

/** The groups a run uses with the minimum of each, as the engine's rules read them. */
export function groupsInUseOf(
  cycle: Pick<CycleDetail, 'raterGroups'>,
): cycleConfiguration.GroupInUse[] {
  return cycle.raterGroups.map(({ raterGroupType, minimum }) => ({
    raterGroupType,
    minimum,
  }));
}

/** What the database answers for a run's binding. */
export interface WireBinding {
  readonly template: {
    readonly id: string;
    readonly name: string;
    readonly isStandard: boolean;
  };
  readonly version: { readonly id: string; readonly versionNumber: number };
  readonly isFrozen: boolean;
}

/**
 * The binding as the contract has it. The database says whether the binding
 * is frozen and not when it froze; the moment given is the moment of the
 * read, which the page shows nowhere.
 */
export function bindingOf(
  cycleId: string,
  wire: WireBinding,
  now: Date,
): CycleReportTemplateBinding {
  return {
    cycleId,
    templateId: wire.template.id,
    templateName: wire.template.name,
    templateVersionId: wire.version.id,
    versionNumber: wire.version.versionNumber,
    isStandard: wire.template.isStandard,
    frozenAt: wire.isFrozen ? (now.toISOString() as IsoDateTime) : null,
  } as CycleReportTemplateBinding;
}
