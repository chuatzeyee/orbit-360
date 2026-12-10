// How the people pages draw a person's role and account: an icon and a hue per role, so that a role reads at a glance and is never
// colour alone (the word goes with it).

import type { UserRole } from '@orbit360/contract';
import type { IconName, Tone } from '../../../shared/ui';

/** A role chip: its icon and its hue. */
export interface RoleLook {
  readonly icon: IconName;
  readonly tone: Tone;
}

export const ROLE_LOOK: Readonly<Record<UserRole, RoleLook>> = {
  SUPER_ADMIN: { icon: 'shield', tone: 'iris' },
  HR_ADMIN: { icon: 'person-role', tone: 'orchid' },
  MANAGER: { icon: 'group-manager', tone: 'royal' },
  STAFF: { icon: 'person', tone: 'slate' },
};

/** The CSS custom properties that give a chip or a tile its hue. */
export function toneStyle(tone: Tone): Record<string, string> {
  return { '--tw': `var(--${tone}-wash)`, '--td': `var(--${tone}-deep)` };
}
