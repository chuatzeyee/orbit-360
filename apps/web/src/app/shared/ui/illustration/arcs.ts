// The geometry of the Orbit: four arcs of 64
// degrees with 26-degree gaps, self at 12 o'clock, then manager, peers and direct
// reports clockwise, each in its group's hue. Arcs are paths with pathLength 64, so a
// dash pattern is counted in degrees and a dotted (withheld) arc stays inside its own
// quarter.

export type Group = 'self' | 'manager' | 'peer' | 'report';

export const GROUPS: readonly Group[] = ['self', 'manager', 'peer', 'report'];

/** Where each group's quarter is centred, in degrees clockwise from 12 o'clock. */
const CENTRE: Record<Group, number> = {
  self: 0,
  manager: 90,
  peer: 180,
  report: 270,
};

/** Half the sweep of an arc. */
export const HALF_ARC = 32;

/** The base colour of each group. */
export const GROUP_HUE: Record<Group, string> = {
  self: 'var(--group-self)',
  manager: 'var(--group-manager)',
  peer: 'var(--group-peer)',
  report: 'var(--group-report)',
};

/** The words of a group, as the product says them. */
export const GROUP_WORDS: Record<Group, string> = {
  self: 'Self',
  manager: 'Manager',
  peer: 'Peers',
  report: 'Direct reports',
};

/** The glyph of each group (table 3.3). */
export const GROUP_ICON = {
  self: 'group-self',
  manager: 'group-manager',
  peer: 'group-peer',
  report: 'group-report',
} as const satisfies Record<Group, string>;

function point(cx: number, cy: number, r: number, degrees: number): string {
  const radians = (degrees * Math.PI) / 180;
  const x = cx + r * Math.sin(radians);
  const y = cy - r * Math.cos(radians);
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

/** An SVG path for a clockwise arc from `from` to `to` degrees (0 is 12 o'clock). */
export function arcPath(
  cx: number,
  cy: number,
  r: number,
  from: number,
  to: number,
): string {
  const large = to - from > 180 ? 1 : 0;
  return `M ${point(cx, cy, r, from)} A ${r} ${r} 0 ${large} 1 ${point(cx, cy, r, to)}`;
}

/** The path of a group's arc, or of the first `share` (0 to 1) of it. */
export function groupArc(
  group: Group,
  cx: number,
  cy: number,
  r: number,
  share = 1,
): string {
  const start = CENTRE[group] - HALF_ARC;
  const sweep = 2 * HALF_ARC * Math.min(1, Math.max(0, share));
  return arcPath(cx, cy, r, start, start + Math.max(sweep, 0.01));
}

/** Where to put a mark at the middle of a group's arc. */
export function arcMiddle(
  group: Group,
  cx: number,
  cy: number,
  r: number,
): { x: number; y: number } {
  const radians = (CENTRE[group] * Math.PI) / 180;
  return { x: cx + r * Math.sin(radians), y: cy - r * Math.cos(radians) };
}
