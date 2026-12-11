import type { RaterGroupType } from '@orbit360/contract';
import type { Group } from '../../../shared/ui';

/** The Orbit's name for each rater group: its hue, glyph and chip. */
export const GROUP_OF: Readonly<Record<RaterGroupType, Group>> = {
  SELF: 'self',
  MANAGER: 'manager',
  PEER: 'peer',
  DIRECT_REPORT: 'report',
};
