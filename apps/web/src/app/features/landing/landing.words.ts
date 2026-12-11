// Every word of the front door, written once. A line set in the display face (`title`,
// `statement`) keeps to the letters, digits, comma, hyphen, full stop and curly quotes
// that face holds; landing.words.spec.ts holds each of them to that, and holds every
// label to the product's rules for one. Nothing here is a figure: the ceilings are read
// from the service and the example's numbers are the report engine's.

export const LANDING_WORDS = {
  hero: {
    label: 'Open source 360 peer review, for organisations in Singapore',
    title: 'Feedback, all the way round',
    lede: 'Each person hears from themselves, their manager, their peers and their direct reports.',
    play: 'Play the example report',
    playNote: 'Example data',
    pause: 'Pause the preview',
    resume: 'Play the preview',
  },
  groups: {
    title: 'Four views of one person',
    items: [
      { tone: 'self', name: 'Self' },
      { tone: 'manager', name: 'Manager' },
      { tone: 'peer', name: 'Peers' },
      { tone: 'report', name: 'Direct reports' },
    ],
  },
  anonymity: {
    title: 'Too few answers, nothing shown',
    lede: 'Each cycle sets a minimum for its anonymous groups, from 3 to 10 people.',
    example: 'Example',
    minimum: (least: number): string => `Minimum ${least}`,
    answered: (count: number): string => `${count} answered`,
    shown: 'Shown',
    notShown: 'Not shown',
  },
  report: {
    title: 'A report that moves',
    caption: 'Example data',
    loading: 'Opening the example report',
    exampleSaid: 'A few pages of the example report',
    sections: 'By section',
    standouts: 'Standouts',
    strength: 'Strength',
    area: 'Area to grow',
    who: 'Who responded',
    pause: 'Pause',
    resume: 'Play',
  },
  builder: {
    title: 'Design the report yourself',
    entrances: 'Entrances',
    turns: 'Page turns',
    canvas:
      'A page of blocks, replayed with the entrance or page turn you choose',
    page: 'A page of your report',
    count: 'entrances for a block',
  },
  organisation: {
    title: 'An address of your own',
    address: 'your-organisation',
    steps: [
      'Register your organisation in Singapore',
      'Add your people',
      'Run a cycle and release the reports',
    ],
  },
  why: {
    title: 'Why choose Orbit',
    reasons: [
      'Anonymity comes first',
      'A report you design',
      'Open source, yours to host',
      'No passwords to keep',
    ],
    limits: 'What the free service allows',
  },
  bar: {
    label: 'Ways in',
    signIn: 'Sign in',
    register: 'Register',
    registerLong: 'Register an organisation',
  },
  closing: {
    title: 'Ready when your people are',
  },
} as const;

/** The names the builder's motion choices are shown by: its entrances and its page turns, in its own order. */
export const MOTION_NAMES = {
  entrances: {
    RISE: 'Rise',
    FADE: 'Fade',
    WORDS: 'Words',
    TICKS: 'Ticks',
    DRAW: 'Draw',
    COUNT_UP: 'Count up',
    BARS_GROW: 'Bars grow',
  },
  turns: { RISE: 'Rise', WIPE: 'Wipe', SPLIT: 'Split', CUT: 'Cut' },
} as const;

/** The lines set in the display face. */
export function displayLines(): readonly string[] {
  const w = LANDING_WORDS;
  return [
    w.hero.title,
    w.groups.title,
    w.anonymity.title,
    w.report.title,
    w.builder.title,
    w.builder.page,
    w.organisation.title,
    w.why.title,
    w.closing.title,
  ];
}
