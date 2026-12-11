// What the example report says, written here so that the front door waits for nothing:
// the report engine is fetched only when the example is played. No figure, count or word
// of it is this file's own; example.data.spec.ts holds every one of them equal to what
// the engine makes of its example.

export interface ExampleSection {
  readonly name: string;
  readonly figure: string;
  /** How far along the scale the figure stands, 0 to 1. */
  readonly share: number;
}

export interface ExampleGroup {
  readonly type: 'SELF' | 'MANAGER' | 'PEER' | 'DIRECT_REPORT';
  readonly label: string;
  readonly shown: boolean;
  readonly detail: string;
}

export const EXAMPLE_FACTS = {
  overall: {
    title: 'How others rated',
    figure: '3.2',
    outOf: 'out of 5',
    self: { label: 'Self', figure: '4.3' },
    difference: '1.1 others lower',
  },
  sections: [
    { name: 'Communication', figure: '4.0', share: 0.75 },
    { name: 'Planning', figure: '3.0', share: 0.5 },
    { name: 'Teamwork', figure: '4.0', share: 0.75 },
    { name: 'Delivery', figure: '2.0', share: 0.25 },
    { name: 'Growth', figure: '3.0', share: 0.5 },
  ] as readonly ExampleSection[],
  groups: [
    { type: 'SELF', label: 'Self', shown: true, detail: '1 response' },
    { type: 'MANAGER', label: 'Manager', shown: true, detail: '1 response' },
    { type: 'PEER', label: 'Peers', shown: false, detail: 'Not shown' },
    {
      type: 'DIRECT_REPORT',
      label: 'Direct reports',
      shown: true,
      detail: '3 responses',
    },
  ] as readonly ExampleGroup[],
  strength: 'Communication',
  area: 'Delivery',
} as const;

/** The figure the example gives a section. */
export const exampleFigureOf = (name: string): string =>
  EXAMPLE_FACTS.sections.find((section) => section.name === name)?.figure ?? '';
