import type { GroupLabels, RaterGroupType } from '@orbit360/contract';
import { GROUP_NAME } from '../stand-ins/group-words';

/**
 * A rater group's name as a report under a template says it:
 * the template's label where it sets one, the product's name otherwise. Only
 * what is shown changes; the wire keeps the product's group types.
 */
export function groupLabel(
  labels: GroupLabels | null,
  type: RaterGroupType,
): string {
  const set = labels?.groups.find((entry) => entry.raterGroupType === type);
  return set?.label ?? GROUP_NAME[type];
}
