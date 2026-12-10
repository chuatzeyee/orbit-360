import type { RaterGroupType } from '@orbit360/contract';
import type { IconName } from '../../../shared/ui';

/** Each rater group's glyph. */
export const GROUP_GLYPH: Readonly<Record<RaterGroupType, IconName>> = {
  SELF: 'group-self',
  MANAGER: 'group-manager',
  PEER: 'group-peer',
  DIRECT_REPORT: 'group-report',
};
