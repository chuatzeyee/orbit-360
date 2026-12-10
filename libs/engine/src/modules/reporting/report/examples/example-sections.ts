import type { StoredAnswer } from '../../results/answers';
import {
  cycleId,
  definitionOf,
  exampleCycle,
  rated,
  ratingQuestion,
  submitted,
  textQuestion,
  versionId,
  wrote,
  type ExampleCycle,
  type PersonName,
} from './example-cycles';

/**
 * A sample with enough in it to judge a design on: sections of three
 * rating questions each, two text questions, the manager and three direct
 * reports shown, and two peers, who are under their minimum of three. Every
 * person in it is one of the example people, and every answer is made up.
 */

const SECTIONS: readonly (readonly [string, readonly string[]])[] = [
  [
    'Communication',
    ['Communicates clearly', 'Listens well', 'Keeps people informed'],
  ],
  [
    'Planning',
    ['Plans ahead', 'Sets clear priorities', 'Keeps to what was agreed'],
  ],
  [
    'Teamwork',
    [
      'Works well with others',
      'Shares what they know',
      'Asks for help in time',
    ],
  ],
  [
    'Delivery',
    [
      'Finishes what they start',
      'Meets the standard asked',
      'Deals with setbacks',
    ],
  ],
  [
    'Growth',
    ['Gives useful feedback', 'Develops others', 'Learns from mistakes'],
  ],
  [
    'Judgement',
    ['Decides in good time', 'Weighs the evidence', 'Explains decisions'],
  ],
  [
    'Ownership',
    ['Takes responsibility', 'Follows things through', 'Raises problems early'],
  ],
  [
    'Openness',
    [
      'Welcomes other views',
      'Admits what they do not know',
      'Changes course when wrong',
    ],
  ],
];

/** How far each section sits above or below the middle, so that the sections differ. */
const LEAN = [1, 0, 1, -1, 0, -1, 0, 1];

const within = (value: number): number => Math.min(5, Math.max(1, value));

/** One rater's ratings of every question: the section's lean, and a step that differs by rater and question. */
function ratings(
  rater: number,
  sections: number,
  self = false,
): StoredAnswer[] {
  return SECTIONS.slice(0, sections).flatMap(([, titles], section) =>
    titles.map((_, index) => {
      const n = section * 3 + index + 1;
      return rated(
        n,
        self
          ? within(4 - LEAN[section] + (n % 2))
          : within(3 + LEAN[section] + ((n * 2 + rater) % 3) - 1),
      );
    }),
  );
}

export function sectionsCycle(sections: number): ExampleCycle {
  const more = sections * 3 + 1;
  const stop = more + 1;
  const all = (
    rater: PersonName,
    group: Parameters<typeof submitted>[2],
    n: number,
    ...said: StoredAnswer[]
  ) =>
    submitted(rater, 'aisha', group, ...ratings(n, sections, n === 0), ...said);
  return exampleCycle({
    id: cycleId(sections),
    name: sections > 5 ? 'A long questionnaire' : 'Five sections',
    surveyVersionId: versionId(sections),
    definition: definitionOf([
      ...SECTIONS.slice(0, sections).flatMap(([category, titles], section) =>
        titles.map((title, index) =>
          ratingQuestion(section * 3 + index + 1, { title, category }),
        ),
      ),
      textQuestion(more, {
        title: 'What should this person do more of?',
        category: SECTIONS[0][0],
      }),
      textQuestion(stop, {
        title: 'What should this person do less of?',
        category: SECTIONS[0][0],
      }),
    ]),
    ratees: ['aisha'],
    assignments: [
      all('aisha', 'SELF', 0, wrote(more, 'I should delegate more.')),
      all(
        'farah',
        'MANAGER',
        1,
        wrote(more, 'Share plans with the team earlier.'),
        wrote(stop, 'Taking on work that others could do.'),
      ),
      // Two peers: under the minimum of three, so never shown.
      all('imran', 'PEER', 2, wrote(more, 'A peer wrote this, never shown.')),
      all('jodie', 'PEER', 3),
      all('ben', 'DIRECT_REPORT', 4, wrote(more, 'More time in one-to-ones.')),
      all(
        'chet',
        'DIRECT_REPORT',
        5,
        wrote(more, 'Explain decisions when they change.'),
        wrote(stop, 'Moving deadlines at short notice.'),
      ),
      all(
        'devi',
        'DIRECT_REPORT',
        6,
        wrote(more, 'Say no to more requests.'),
        wrote(stop, 'Long meetings without an agenda.'),
      ),
    ],
  });
}
