// The example the anonymity figure draws: the report engine's own five-section example,
// in which three direct reports answered and two peers did, against a minimum of three.
// anonymity.data.spec.ts holds these to what the example's report itself says: the
// minimum, the three direct reports, and that peers are not shown for being too few.
// How many peers answered is exactly what a report never says, so the two is the
// example cycle's own (example-sections.ts in the engine), written here by hand.

/** The least a group needs before anything of it is shown, in the example. */
export const EXAMPLE_MINIMUM = 3;

export const EXAMPLE_GROUPS: readonly {
  readonly type: 'DIRECT_REPORT' | 'PEER';
  readonly name: string;
  readonly answered: number;
}[] = [
  { type: 'DIRECT_REPORT', name: 'Direct reports', answered: 3 },
  { type: 'PEER', name: 'Peers', answered: 2 },
];
