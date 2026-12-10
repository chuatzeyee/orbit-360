import {
  RBL_LIMITS,
  RBL_OPTIONS,
  type DefinitionProblem,
  type QuestionId,
} from '@orbit360/contract';
import { checkDefinition } from './schema';
import { STANDARD_REPORT_TEMPLATE_DEFINITION as STANDARD_DEFINITION_FOR_TEST } from '../standard-template';

/**
 * The schema of a report template's definition, version 1:
 * the limits of the rule. The rest of the schema's cases are in
 * `schema.spec.ts`.
 */

type Json = Record<string, unknown>;

const QUESTION_A = '0a000000-0000-4000-8000-00000000000a' as QuestionId;

/** A copy of the standard definition with `change` applied to a deep copy. */
function edited(change: (copy: Json) => void): unknown {
  const copy = structuredClone(STANDARD_DEFINITION_FOR_TEST) as unknown as Json;
  change(copy);
  return copy;
}

function scoringOf(copy: Json): Json {
  return copy['scoring'] as Json;
}

function blocksOf(copy: Json): Json[] {
  return copy['blocks'] as Json[];
}

function blockOfKind(copy: Json, kind: string): Json {
  const block = blocksOf(copy).find((b) => b['kind'] === kind);
  if (block === undefined) throw new Error(`no ${kind} block`);
  return block;
}

function problemsOf(
  value: unknown,
  agreed?: readonly string[],
): readonly DefinitionProblem[] {
  const result =
    agreed === undefined
      ? checkDefinition(value)
      : checkDefinition(value, { agreedOptions: agreed as never });
  if (result.ok) return [];
  return result.problems;
}

function pathsOf(
  value: unknown,
  agreed?: readonly string[],
): readonly string[] {
  return problemsOf(value, agreed).map((p) => p.path);
}

const EVERY_OPTION = RBL_OPTIONS;

/** A survey-scoped definition using its own competencies, for weights. */
function withOwnCompetency(copy: Json, weight: number): void {
  scoringOf(copy)['competencies'] = [
    {
      key: 'c1',
      name: 'Leads the team',
      questions: [{ questionId: QUESTION_A, weight }],
      weight: 1,
    },
  ];
}

describe('report template definition schema', () => {
  describe('the limits of the rule', () => {
    const tooMany = <T>(n: number, item: (i: number) => T): T[] =>
      Array.from({ length: n }, (_, i) => item(i));

    it('refuses more than 30 blocks', () => {
      const value = edited((c) => {
        const extra = tooMany(
          RBL_LIMITS.blocks - blocksOf(c).length + 1,
          (i) => ({
            kind: 'TEXT',
            beside: false,
            title: `Note ${i}`,
            text: 'Read this first',
          }),
        );
        blocksOf(c).splice(1, 0, ...extra);
      });
      expect(pathsOf(value, EVERY_OPTION)).toEqual(['blocks']);
    });

    it.each([
      ['an empty title', ''],
      ['a title of 121 characters', 'x'.repeat(RBL_LIMITS.titleLength + 1)],
    ])('refuses %s', (_what, title) => {
      expect(
        pathsOf(edited((c) => (blockOfKind(c, 'SUMMARY')['title'] = title))),
      ).toEqual(['blocks.1.title']);
    });

    it('accepts a title of 120 characters', () => {
      const value = edited(
        (c) =>
          (blockOfKind(c, 'SUMMARY')['title'] = 'x'.repeat(
            RBL_LIMITS.titleLength,
          )),
      );
      expect(checkDefinition(value).ok).toBe(true);
    });

    it('refuses a text block of more than 4,000 characters, and accepts 4,000', () => {
      const textBlock = (text: string) =>
        edited((c) =>
          blocksOf(c).splice(1, 0, {
            kind: 'TEXT',
            beside: false,
            title: 'Note',
            text,
          }),
        );
      expect(pathsOf(textBlock('x'.repeat(RBL_LIMITS.textLength + 1)))).toEqual(
        ['blocks.1.text'],
      );
      expect(
        checkDefinition(textBlock('x'.repeat(RBL_LIMITS.textLength))).ok,
      ).toBe(true);
      expect(pathsOf(textBlock(''))).toEqual(['blocks.1.text']);
    });

    it('refuses more than 40 competencies and a competency name over 120 characters', () => {
      const many = edited((c) => {
        scoringOf(c)['competencies'] = tooMany(
          RBL_LIMITS.competencies + 1,
          (i) => ({
            key: `c${i}`,
            name: `Competency ${i}`,
            questions: [],
            weight: 1,
          }),
        );
      });
      expect(pathsOf(many, EVERY_OPTION)).toEqual(['scoring.competencies']);
      const longName = edited((c) => {
        withOwnCompetency(c, 1);
        ((scoringOf(c)['competencies'] as Json[])[0] as Json)['name'] =
          'x'.repeat(121);
      });
      expect(pathsOf(longName, EVERY_OPTION)).toEqual([
        'scoring.competencies.0.name',
      ]);
    });

    it.each([0, 11, 1.5])('refuses a competency weight of %p', (weight) => {
      const value = edited((c) => {
        withOwnCompetency(c, 1);
        ((scoringOf(c)['competencies'] as Json[])[0] as Json)['weight'] =
          weight;
      });
      expect(pathsOf(value, EVERY_OPTION)).toEqual([
        'scoring.competencies.0.weight',
      ]);
    });

    it.each([0, 11])('refuses N of %p in strengths and areas', (n) => {
      const value = edited((c) =>
        blocksOf(c).splice(1, 0, {
          kind: 'STRENGTHS_AND_AREAS',
          beside: false,
          title: 'Strengths',
          level: 'COMPETENCY',
          selection: { kind: 'HIGHEST_AND_LOWEST', strengths: n, areas: 1 },
        }),
      );
      expect(pathsOf(value, EVERY_OPTION)).toEqual([
        'blocks.1.selection.strengths',
      ]);
    });

    it('refuses a band set of 1 band or of 6, and a band label over 40 characters', () => {
      const withBands = (bands: unknown[]) =>
        edited((c) => {
          c['bandSets'] = [
            {
              key: 's1',
              name: 'Main',
              direction: 'HIGHER_IS_FAVOURABLE',
              bands,
            },
          ];
        });
      const band = (i: number, label = `Band ${i}`) => ({
        label,
        lowerBound: i + 1,
        meaning: 'NEITHER',
      });
      expect(pathsOf(withBands([band(0)]), EVERY_OPTION)).toEqual([
        'bandSets.0.bands',
      ]);
      expect(pathsOf(withBands(tooMany(6, band)), EVERY_OPTION)).toEqual([
        'bandSets.0.bands',
      ]);
      expect(
        pathsOf(withBands([band(0), band(1, 'x'.repeat(41))]), EVERY_OPTION),
      ).toEqual(['bandSets.0.bands.1.label']);
    });

    it('refuses more than 8 band sets and more than 3 band schemes', () => {
      const set = (i: number) => ({
        key: `s${i}`,
        name: `Set ${i}`,
        direction: 'HIGHER_IS_FAVOURABLE',
        bands: [
          { label: 'Low', lowerBound: 1, meaning: 'AREA_TO_DEVELOP' },
          { label: 'High', lowerBound: 4, meaning: 'STRENGTH' },
        ],
      });
      const scheme = (i: number) => ({
        key: `b${i}`,
        name: `Scheme ${i}`,
        defaultBandSetKey: 's0',
        byMap: [],
      });
      expect(
        pathsOf(
          edited((c) => (c['bandSets'] = tooMany(9, set))),
          EVERY_OPTION,
        ),
      ).toEqual(['bandSets']);
      expect(
        pathsOf(
          edited((c) => {
            c['bandSets'] = [set(0)];
            c['bandSchemes'] = tooMany(4, scheme);
          }),
          EVERY_OPTION,
        ),
      ).toEqual(['bandSchemes']);
    });

    it('refuses more than 10 maps and a map name over 120 characters', () => {
      const map = (i: number, name = `Map ${i}`) => ({
        key: `m${i}`,
        name,
        competencyKeys: [],
      });
      expect(
        pathsOf(
          edited((c) => (c['maps'] = tooMany(11, (i) => map(i)))),
          EVERY_OPTION,
        ),
      ).toEqual(['maps']);
      expect(
        pathsOf(
          edited((c) => (c['maps'] = [map(0, 'x'.repeat(121))])),
          EVERY_OPTION,
        ),
      ).toEqual(['maps.0.name']);
    });

    it('refuses more than 12 parts and a part name over 80 characters', () => {
      const part = (i: number, name = `Part ${i}`) => ({
        name,
        firstBlockIndex: 1,
        lastBlockIndex: 1,
      });
      expect(
        pathsOf(edited((c) => (c['parts'] = tooMany(13, (i) => part(i))))),
      ).toEqual(['parts']);
      expect(
        pathsOf(edited((c) => (c['parts'] = [part(0, 'x'.repeat(81))]))),
      ).toEqual(['parts.0.name']);
    });

    it('refuses group labels, the word for others and short labels over their lengths', () => {
      const labels = (label: string, others: string) =>
        edited((c) => {
          c['labels'] = {
            groups: [{ raterGroupType: 'PEER', label }],
            others,
            comments: 'Comments',
          };
        });
      expect(
        pathsOf(labels('x'.repeat(41), 'Colleagues'), EVERY_OPTION),
      ).toEqual(['labels.groups.0.label']);
      expect(pathsOf(labels('Peer', 'x'.repeat(41)), EVERY_OPTION)).toEqual([
        'labels.others',
      ]);
      expect(pathsOf(labels('', 'Colleagues'), EVERY_OPTION)).toEqual([
        'labels.groups.0.label',
      ]);
      expect(
        pathsOf(
          edited(
            (c) =>
              (c['shortLabels'] = [
                { questionId: QUESTION_A, label: 'x'.repeat(121) },
              ]),
          ),
          EVERY_OPTION,
        ),
      ).toEqual(['shortLabels.0.label']);
    });

    describe('no two groups share a label, so an identified group never reads as anonymous', () => {
      const labelled = (
        groups: readonly { raterGroupType: string; label: string }[],
        others = 'Colleagues',
      ) =>
        edited((c) => {
          c['labels'] = { groups, others, comments: 'Remarks' };
        });

      it('accepts a label for every rater group', () => {
        expect(
          pathsOf(
            labelled([
              { raterGroupType: 'SELF', label: 'Self' },
              { raterGroupType: 'MANAGER', label: 'Line lead' },
              { raterGroupType: 'PEER', label: 'Peer' },
              { raterGroupType: 'DIRECT_REPORT', label: 'Team member' },
            ]),
            EVERY_OPTION,
          ),
        ).toEqual([]);
      });

      it('refuses the same group labelled twice', () => {
        expect(
          pathsOf(
            labelled([
              { raterGroupType: 'PEER', label: 'Workmates' },
              { raterGroupType: 'PEER', label: 'Team mates' },
            ]),
            EVERY_OPTION,
          ),
        ).toEqual(['labels.groups.1.raterGroupType']);
      });

      it('refuses two groups with one label, whatever the case and spaces', () => {
        expect(
          pathsOf(
            labelled([
              { raterGroupType: 'PEER', label: 'Line lead' },
              { raterGroupType: 'MANAGER', label: ' line lead ' },
            ]),
            EVERY_OPTION,
          ),
        ).toEqual(['labels.groups.1.label']);
      });

      it('refuses an anonymous group given the name of a group left with its own, such as peers called Self', () => {
        const problems = problemsOf(
          labelled([{ raterGroupType: 'PEER', label: 'Self' }]),
          EVERY_OPTION,
        );
        expect(problems).toEqual([
          {
            path: 'labels.groups.0.label',
            message: expect.stringContaining('must differ'),
          },
        ]);
      });

      it('accepts a group named with another’s product name once that other is relabelled', () => {
        expect(
          pathsOf(
            labelled([
              { raterGroupType: 'MANAGER', label: 'Line lead' },
              { raterGroupType: 'DIRECT_REPORT', label: 'Manager' },
            ]),
            EVERY_OPTION,
          ),
        ).toEqual([]);
      });

      it('refuses the word for others when a group has it', () => {
        expect(
          pathsOf(
            labelled([{ raterGroupType: 'PEER', label: 'Colleagues' }]),
            EVERY_OPTION,
          ),
        ).toEqual(['labels.others']);
        expect(pathsOf(labelled([], 'Peers'), EVERY_OPTION)).toEqual([
          'labels.others',
        ]);
      });
    });

    describe('bands rise with no overlap and are told apart in words', () => {
      const withBands = (
        bands: readonly {
          label: string;
          lowerBound: number;
          meaning: string;
        }[],
      ) =>
        edited((c) => {
          c['bandSets'] = [
            {
              key: 's1',
              name: 'Frequency',
              direction: 'HIGHER_IS_FAVOURABLE',
              bands,
            },
          ];
        });

      it('accepts four bands that meet without a gap, 5.9 and 6.0 in different bands', () => {
        expect(
          pathsOf(
            withBands([
              {
                label: 'Seldom seen',
                lowerBound: 1,
                meaning: 'AREA_TO_DEVELOP',
              },
              { label: 'Sometimes seen', lowerBound: 3, meaning: 'NEITHER' },
              { label: 'Often seen', lowerBound: 6, meaning: 'NEITHER' },
              { label: 'Always seen', lowerBound: 9, meaning: 'STRENGTH' },
            ]),
            EVERY_OPTION,
          ),
        ).toEqual([]);
      });

      it('refuses two bands at one lower bound, so no figure is both a strength and an area to develop', () => {
        const problems = problemsOf(
          withBands([
            { label: 'Strong', lowerBound: 8, meaning: 'STRENGTH' },
            { label: 'Poor', lowerBound: 8, meaning: 'AREA_TO_DEVELOP' },
          ]),
          EVERY_OPTION,
        );
        expect(problems).toEqual([
          {
            path: 'bandSets.0.bands.1.lowerBound',
            message: expect.stringContaining('higher than the band before'),
          },
        ]);
      });

      it('refuses lower bounds that fall', () => {
        expect(
          pathsOf(
            withBands([
              { label: 'High', lowerBound: 7, meaning: 'STRENGTH' },
              { label: 'Low', lowerBound: 1, meaning: 'AREA_TO_DEVELOP' },
            ]),
            EVERY_OPTION,
          ),
        ).toEqual(['bandSets.0.bands.1.lowerBound']);
      });

      it('refuses two bands with one label, whatever the case', () => {
        expect(
          pathsOf(
            withBands([
              { label: 'Strong', lowerBound: 1, meaning: 'NEITHER' },
              { label: 'strong', lowerBound: 7, meaning: 'STRENGTH' },
            ]),
            EVERY_OPTION,
          ),
        ).toEqual(['bandSets.0.bands.1.label']);
      });
    });

    it.each([0, 0.05, 1.25, -1])(
      'refuses a gap threshold of %p',
      (threshold) => {
        expect(
          pathsOf(
            edited((c) => ((c['gap'] as Json)['threshold'] = threshold)),
            EVERY_OPTION,
          ),
        ).toEqual(['gap.threshold']);
      },
    );

    it.each([0.1, 0.3, 0.7, 2.4, 9])(
      'accepts a gap threshold of %p in steps of 0.1',
      (threshold) => {
        expect(
          checkDefinition(
            edited((c) => ((c['gap'] as Json)['threshold'] = threshold)),
            {
              agreedOptions: [...EVERY_OPTION],
            },
          ).ok,
        ).toBe(true);
      },
    );

    it('refuses a definition over 256 KB as sent, naming the whole definition', () => {
      const value = edited((c) => {
        blockOfKind(c, 'SUMMARY')['title'] = 'Summary';
        c['padding'] = 'x'.repeat(RBL_LIMITS.definitionBytes);
      });
      const problems = problemsOf(value);
      expect(problems).toEqual([
        { path: '', message: expect.stringContaining('256 KB') },
      ]);
    });

    it('refuses a question identifier that is not one', () => {
      expect(
        pathsOf(
          edited((c) => (scoringOf(c)['reversedQuestionIds'] = ['not-an-id'])),
          EVERY_OPTION,
        ),
      ).toEqual(['scoring.reversedQuestionIds.0']);
    });

    it('refuses the head with any setting, beside included', () => {
      expect(
        pathsOf(edited((c) => (blockOfKind(c, 'HEAD')['beside'] = false))),
      ).toEqual(['blocks.0.beside']);
    });
  });
});
