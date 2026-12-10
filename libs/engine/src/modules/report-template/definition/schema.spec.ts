import {
  RBL_AGREED_OPTIONS,
  RBL_OPTIONS,
  type DefinitionProblem,
  type QuestionId,
  type RblOption,
  type ReportTemplateDefinition,
} from '@orbit360/contract';
import {
  REPORT_TEMPLATE_DEFINITION_SCHEMA,
  checkDefinition,
  optionsUsedBy,
} from './schema';
import { STANDARD_REPORT_TEMPLATE_DEFINITION as STANDARD_DEFINITION_FOR_TEST } from '../standard-template';

/**
 * The schema of a report template's definition, version 1. The
 * limits of the rule are in `schema.limits.spec.ts`.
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
/** The standard's options only: the gate tested apart from what is agreed today. */
const STANDARD_ONLY = ['POOLED', 'SAME_AS_COMPETENCY', 'NATIVE'] as const;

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
  describe('the standard definition', () => {
    it('is accepted as it stands, and returned equal', () => {
      const result = checkDefinition(STANDARD_DEFINITION_FOR_TEST);
      expect(result).toEqual({
        ok: true,
        definition: STANDARD_DEFINITION_FOR_TEST,
      });
    });

    it('uses only the agreed options', () => {
      expect(optionsUsedBy(STANDARD_DEFINITION_FOR_TEST)).toEqual([
        'POOLED',
        'SAME_AS_COMPETENCY',
        'NATIVE',
      ]);
    });

    it('is held to the contract type by the compiler', () => {
      const parsed: ReportTemplateDefinition =
        REPORT_TEMPLATE_DEFINITION_SCHEMA.parse(STANDARD_DEFINITION_FOR_TEST);
      expect(parsed.schemaVersion).toBe(1);
    });
  });

  describe('a draft with faults is refused naming each field', () => {
    it('refuses a field the schema does not have', () => {
      const problems = problemsOf(edited((c) => (c['colour'] = 'red')));
      expect(problems).toEqual([
        { path: 'colour', message: expect.stringContaining('"colour"') },
      ]);
    });

    it('refuses a field the schema does not have inside a block', () => {
      expect(
        pathsOf(edited((c) => (blockOfKind(c, 'SPREAD')['width'] = 3))),
      ).toEqual(['blocks.7.width']);
    });

    it('refuses a block kind that does not exist', () => {
      const problems = problemsOf(
        edited((c) =>
          blocksOf(c).splice(1, 0, { kind: 'LEAGUE_TABLE', beside: false }),
        ),
      );
      expect(problems).toEqual([
        {
          path: 'blocks.1.kind',
          message: expect.stringContaining('"LEAGUE_TABLE"'),
        },
      ]);
    });

    it('refuses a question weight of 0', () => {
      expect(
        pathsOf(
          edited((c) => withOwnCompetency(c, 0)),
          EVERY_OPTION,
        ),
      ).toEqual(['scoring.competencies.0.questions.0.weight']);
    });

    it('refuses a group weight of 0', () => {
      const value = edited((c) => {
        scoringOf(c)['combineGroups'] = 'GROUP_WEIGHTED';
        scoringOf(c)['groupWeights'] = [
          { raterGroupType: 'MANAGER', weight: 0 },
        ];
      });
      expect(pathsOf(value, EVERY_OPTION)).toEqual([
        'scoring.groupWeights.0.weight',
      ]);
    });

    it('refuses a decimal place count of 3', () => {
      const problems = problemsOf(
        edited((c) => ((c['display'] as Json)['decimalPlaces'] = 3)),
        EVERY_OPTION,
      );
      expect(problems).toEqual([
        {
          path: 'display.decimalPlaces',
          message: expect.stringContaining('0, 1 or 2'),
        },
      ]);
    });

    it('names every one of the four faults of one draft at once', () => {
      const value = edited((c) => {
        c['colour'] = 'red';
        blocksOf(c).splice(1, 0, { kind: 'LEAGUE_TABLE', beside: false });
        withOwnCompetency(c, 0);
        (c['display'] as Json)['decimalPlaces'] = 3;
      });
      expect([...pathsOf(value)].sort()).toEqual(
        [
          'blocks.1.kind',
          'colour',
          'display.decimalPlaces',
          'scoring.competencies.0.questions.0.weight',
        ].sort(),
      );
    });

    it('refuses a value of the wrong kind by name', () => {
      expect(
        pathsOf(edited((c) => ((c['gap'] as Json)['threshold'] = '1.0'))),
      ).toEqual(['gap.threshold']);
    });

    it('refuses a schema version other than 1', () => {
      expect(pathsOf(edited((c) => (c['schemaVersion'] = 2)))).toEqual([
        'schemaVersion',
      ]);
    });

    it('refuses a value that is not a definition at all', () => {
      for (const value of [null, undefined, 'standard', 3, []]) {
        expect(checkDefinition(value).ok).toBe(false);
      }
    });

    it('never says score, grade or rank in a message', () => {
      const value = edited((c) => {
        c['colour'] = 'red';
        blocksOf(c).splice(1, 0, { kind: 'LEAGUE_TABLE', beside: false });
        withOwnCompetency(c, 0);
        (c['display'] as Json)['decimalPlaces'] = 3;
        (c['minimums'] as Json)['figures'] = 2;
        scoringOf(c)['combineGroups'] = 'GROUP_EQUAL';
      });
      const messages = problemsOf(value).map((p) => p.message);
      expect(messages.length).toBeGreaterThan(0);
      for (const message of messages) {
        expect(message).not.toMatch(/score|grade|rank/i);
        expect(message).not.toMatch(/[–—]/);
      }
    });
  });

  describe('no field can weaken anonymity', () => {
    const attempts: ReadonlyArray<
      readonly [string, string, (c: Json) => void]
    > = [
      [
        'lower a minimum',
        'minimums.cycleMinimum',
        (c) => ((c['minimums'] as Json)['cycleMinimum'] = 1),
      ],
      [
        'switch the minimum off',
        'minimums.ignoreCycleMinimum',
        (c) => ((c['minimums'] as Json)['ignoreCycleMinimum'] = true),
      ],
      [
        'make the peer group identified',
        'scoring.identifiedGroups',
        (c) => (scoringOf(c)['identifiedGroups'] = ['PEER']),
      ],
      [
        'make the direct reports identified through a label',
        'labels.groups.0.anonymous',
        (c) =>
          (c['labels'] = {
            groups: [
              {
                raterGroupType: 'DIRECT_REPORT',
                label: 'Team member',
                anonymous: false,
              },
            ],
            others: 'Colleagues',
            comments: 'Comments',
          }),
      ],
      [
        'pool the comments of different groups',
        'blocks.9.poolGroups',
        (c) => (blockOfKind(c, 'COMMENTS')['poolGroups'] = true),
      ],
      [
        'count the answers of different questions together',
        'blocks.9.combineQuestions',
        (c) => (blockOfKind(c, 'COMMENTS')['combineQuestions'] = true),
      ],
      [
        'count the comments of all groups as one',
        'blocks.4.totalCommentCount',
        (c) => (blockOfKind(c, 'WHO_RESPONDED')['totalCommentCount'] = true),
      ],
      [
        'name the raters of a comment',
        'blocks.9.showRaterNames',
        (c) => (blockOfKind(c, 'COMMENTS')['showRaterNames'] = true),
      ],
      [
        'name a rater of a group',
        'blocks.4.raterNames',
        (c) => (blockOfKind(c, 'WHO_RESPONDED')['raterNames'] = true),
      ],
      [
        'vary a block by reader',
        'blocks.1.readers',
        (c) => (blockOfKind(c, 'SUMMARY')['readers'] = ['MANAGER']),
      ],
      [
        'vary the whole report by reader',
        'byReader',
        (c) => (c['byReader'] = { MANAGER: { blocks: [] } }),
      ],
      [
        'compute a figure across all raters',
        'scoring.allRaters',
        (c) => (scoringOf(c)['allRaters'] = true),
      ],
      [
        'put self inside others',
        'scoring.includeSelf',
        (c) => (scoringOf(c)['includeSelf'] = true),
      ],
      [
        'show a withheld group',
        'scoring.showWithheld',
        (c) => (scoringOf(c)['showWithheld'] = true),
      ],
    ];

    it.each(attempts)('refuses a field to %s (%s)', (_what, path, change) => {
      const problems = problemsOf(edited(change), EVERY_OPTION);
      expect(problems.map((p) => p.path)).toEqual([path]);
    });

    it('refuses self as a group of others, even with every option agreed', () => {
      const value = edited(
        (c) => (scoringOf(c)['othersGroups'] = ['SELF', 'MANAGER', 'PEER']),
      );
      expect(pathsOf(value, EVERY_OPTION)).toEqual(['scoring.othersGroups.0']);
    });

    it('refuses an empty set of others', () => {
      const value = edited((c) => (scoringOf(c)['othersGroups'] = []));
      expect(pathsOf(value, EVERY_OPTION)).toEqual(['scoring.othersGroups']);
    });

    it('refuses a group named twice in others', () => {
      const value = edited(
        (c) => (scoringOf(c)['othersGroups'] = ['PEER', 'PEER']),
      );
      expect(pathsOf(value, EVERY_OPTION)).toEqual(['scoring.othersGroups']);
    });

    it('refuses a weight for self', () => {
      const value = edited((c) => {
        scoringOf(c)['combineGroups'] = 'GROUP_WEIGHTED';
        scoringOf(c)['groupWeights'] = [{ raterGroupType: 'SELF', weight: 1 }];
      });
      expect(pathsOf(value, EVERY_OPTION)).toEqual([
        'scoring.groupWeights.0.raterGroupType',
      ]);
    });
  });

  describe('a template minimum is never below 3', () => {
    it('refuses a minimum for figures of 2, saying the lowest is 3', () => {
      const problems = problemsOf(
        edited((c) => ((c['minimums'] as Json)['figures'] = 2)),
        EVERY_OPTION,
      );
      expect(problems).toEqual([
        {
          path: 'minimums.figures',
          message: expect.stringContaining('at least 3'),
        },
      ]);
    });

    it.each([0, 1, 2, -3, 21, 3.5])(
      'refuses a minimum for figures of %p',
      (figures) => {
        expect(
          pathsOf(
            edited((c) => ((c['minimums'] as Json)['figures'] = figures)),
            EVERY_OPTION,
          ),
        ).toEqual(['minimums.figures']);
      },
    );

    it.each([2, 21])('refuses a minimum for comments of %p', (comments) => {
      expect(
        pathsOf(
          edited((c) => ((c['minimums'] as Json)['comments'] = comments)),
          EVERY_OPTION,
        ),
      ).toEqual(['minimums.comments']);
    });

    it.each([3, 4, 20])(
      'accepts a minimum for figures of %p once is agreed',
      (figures) => {
        const value = edited(
          (c) => ((c['minimums'] as Json)['figures'] = figures),
        );
        expect(
          checkDefinition(value, { agreedOptions: [...EVERY_OPTION] }).ok,
        ).toBe(true);
      },
    );
  });

  describe('the RBL_AGREED_OPTIONS gate', () => {
    const gated: ReadonlyArray<readonly [string, string, (c: Json) => void]> = [
      [
        'GROUP_EQUAL',
        'scoring.combineGroups',
        (c) => (scoringOf(c)['combineGroups'] = 'GROUP_EQUAL'),
      ],
      [
        'GROUP_WEIGHTED',
        'scoring.combineGroups',
        (c) => {
          scoringOf(c)['combineGroups'] = 'GROUP_WEIGHTED';
          scoringOf(c)['groupWeights'] = [
            { raterGroupType: 'MANAGER', weight: 2 },
          ];
        },
      ],
      [
        'OTHERS_GROUPS_CHOSEN',
        'scoring.othersGroups',
        (c) => (scoringOf(c)['othersGroups'] = ['DIRECT_REPORT']),
      ],
      [
        'QUESTION_MEAN',
        'scoring.withinCompetency',
        (c) => (scoringOf(c)['withinCompetency'] = 'QUESTION_MEAN'),
      ],
      [
        'COMPETENCY_MEAN',
        'scoring.overall',
        (c) => (scoringOf(c)['overall'] = 'COMPETENCY_MEAN'),
      ],
      [
        'REVERSED_QUESTIONS',
        'scoring.reversedQuestionIds',
        (c) => (scoringOf(c)['reversedQuestionIds'] = [QUESTION_A]),
      ],
      [
        'NOT_APPLICABLE',
        'scoring.notApplicable',
        (c) =>
          (scoringOf(c)['notApplicable'] = [
            { questionId: QUESTION_A, value: 1 },
          ]),
      ],
      [
        'PERCENT_OF_RANGE',
        'display.figures',
        (c) => ((c['display'] as Json)['figures'] = 'PERCENT_OF_RANGE'),
      ],
      [
        'DECIMAL_PLACES',
        'display.decimalPlaces',
        (c) => ((c['display'] as Json)['decimalPlaces'] = 2),
      ],
      [
        'GAP_SETTINGS',
        'gap.threshold',
        (c) => ((c['gap'] as Json)['threshold'] = 1.5),
      ],
      [
        'FIGURE_MINIMUM',
        'minimums.figures',
        (c) => ((c['minimums'] as Json)['figures'] = 4),
      ],
      [
        'COMMENT_MINIMUM',
        'minimums.comments',
        (c) => ((c['minimums'] as Json)['comments'] = 5),
      ],
      [
        'SHORT_LABELS',
        'shortLabels',
        (c) =>
          (c['shortLabels'] = [{ questionId: QUESTION_A, label: 'Listens' }]),
      ],
      [
        'GROUP_LABELS',
        'labels',
        (c) =>
          (c['labels'] = {
            groups: [{ raterGroupType: 'MANAGER', label: 'Line lead' }],
            others: 'Colleagues',
            comments: 'Comments',
          }),
      ],
    ];

    it.each(gated)(
      'refuses %s by name while it is not agreed (%s)',
      (option, path, change) => {
        const problems = problemsOf(edited(change), STANDARD_ONLY);
        expect(problems).toContainEqual({
          path,
          message: expect.stringContaining(option),
        });
        expect(
          checkDefinition(edited(change), { agreedOptions: [...EVERY_OPTION] })
            .ok,
        ).toBe(true);
      },
    );

    it('refuses the template own competencies and their weights while not agreed', () => {
      const value = edited((c) => withOwnCompetency(c, 2));
      const problems = problemsOf(value, STANDARD_ONLY);
      expect(problems).toContainEqual({
        path: 'scoring.competencies',
        message: expect.stringContaining('OWN_COMPETENCIES'),
      });
      expect(problems).toContainEqual({
        path: 'scoring.competencies.0.questions.0.weight',
        message: expect.stringContaining('QUESTION_WEIGHTS'),
      });
    });

    it('refuses maps, band sets, band-only display and choosing by band while not agreed', () => {
      const value = edited((c) => {
        withOwnCompetency(c, 1);
        c['maps'] = [
          { key: 'm1', name: 'Collaboration', competencyKeys: ['c1'] },
        ];
        c['bandSets'] = [
          {
            key: 's1',
            name: 'Main',
            direction: 'HIGHER_IS_FAVOURABLE',
            bands: [
              { label: 'Develop', lowerBound: 1, meaning: 'AREA_TO_DEVELOP' },
              { label: 'Strong', lowerBound: 4, meaning: 'STRENGTH' },
            ],
          },
        ];
        c['bandSchemes'] = [
          { key: 'b1', name: 'Main', defaultBandSetKey: 's1', byMap: [] },
        ];
        const byGroup = blockOfKind(c, 'BY_RATER_GROUP');
        byGroup['showing'] = 'BANDS';
        byGroup['bandSchemeKey'] = 'b1';
        blocksOf(c).splice(2, 0, {
          kind: 'STRENGTHS_AND_AREAS',
          beside: false,
          title: 'Strengths and areas to develop',
          level: 'QUESTION',
          selection: {
            kind: 'BY_BAND',
            bandSchemeKey: 'b1',
            countsPerMap: true,
          },
        });
      });
      const messages = problemsOf(value, STANDARD_ONLY)
        .map((p) => p.message)
        .join('\n');
      for (const option of [
        'OWN_COMPETENCIES',
        'MAPS',
        'BAND_SETS',
        'BAND_ONLY',
        'BY_BAND',
      ]) {
        expect(messages).toContain(option);
      }
      expect(
        checkDefinition(value, { agreedOptions: [...EVERY_OPTION] }).ok,
      ).toBe(true);
    });

    it.each(gated)(
      'applies the agreed options by default: %s (%s)',
      (option, path, change) => {
        const problems = problemsOf(edited(change));
        const named = problems.filter((p) => p.message.includes(option));
        if (RBL_AGREED_OPTIONS.includes(option as RblOption)) {
          expect(named).toEqual([]);
        } else {
          expect(named).toContainEqual({
            path,
            message: expect.stringContaining(option),
          });
        }
      },
    );

    it('refuses question weights by default though own competencies are agreed', () => {
      const problems = problemsOf(edited((c) => withOwnCompetency(c, 2)));
      expect(problems.map((p) => p.message).join('\n')).not.toContain(
        'OWN_COMPETENCIES',
      );
      expect(problems).toContainEqual({
        path: 'scoring.competencies.0.questions.0.weight',
        message: expect.stringContaining('QUESTION_WEIGHTS'),
      });
    });

    it('names each option not agreed once per place it is used, and nothing when it is agreed', () => {
      const value = edited(
        (c) => (scoringOf(c)['combineGroups'] = 'GROUP_EQUAL'),
      );
      expect(problemsOf(value, STANDARD_ONLY)).toHaveLength(1);
      expect(
        problemsOf(value, [
          'POOLED',
          'SAME_AS_COMPETENCY',
          'NATIVE',
          'GROUP_EQUAL',
        ]),
      ).toEqual([]);
    });
  });

  describe('settings that go together are refused when they contradict each other', () => {
    it('refuses a comment label without comment counts, and comment counts without a label', () => {
      expect(
        pathsOf(
          edited(
            (c) =>
              (blockOfKind(c, 'WHO_RESPONDED')['commentLabel'] = 'Comments'),
          ),
          EVERY_OPTION,
        ),
      ).toEqual(['blocks.4.commentLabel']);
      expect(
        pathsOf(
          edited(
            (c) => (blockOfKind(c, 'WHO_RESPONDED')['commentCounts'] = true),
          ),
          EVERY_OPTION,
        ),
      ).toEqual(['blocks.4.commentLabel']);
    });

    it('refuses a band scheme on figures alone, and bands with no band scheme, by rater group', () => {
      expect(
        pathsOf(
          edited(
            (c) => (blockOfKind(c, 'BY_RATER_GROUP')['bandSchemeKey'] = 'b0'),
          ),
          EVERY_OPTION,
        ),
      ).toEqual(['blocks.6.bandSchemeKey']);
      expect(
        pathsOf(
          edited(
            (c) => (blockOfKind(c, 'BY_RATER_GROUP')['showing'] = 'BANDS'),
          ),
          EVERY_OPTION,
        ),
      ).toEqual(['blocks.6.bandSchemeKey']);
    });

    it('refuses a band scheme without the band shown, and the band shown with no scheme, question by question', () => {
      expect(
        pathsOf(
          edited(
            (c) =>
              (blockOfKind(c, 'QUESTION_BY_QUESTION')['bandSchemeKey'] = 'b0'),
          ),
          EVERY_OPTION,
        ),
      ).toEqual(['blocks.8.bandSchemeKey']);
      expect(
        pathsOf(
          edited(
            (c) => (blockOfKind(c, 'QUESTION_BY_QUESTION')['showBand'] = true),
          ),
          EVERY_OPTION,
        ),
      ).toEqual(['blocks.8.bandSchemeKey']);
    });

    it('accepts each pair when it agrees', () => {
      const agreed = edited((c) => {
        Object.assign(blockOfKind(c, 'WHO_RESPONDED'), {
          commentCounts: true,
          commentLabel: 'Comments',
        });
        Object.assign(blockOfKind(c, 'BY_RATER_GROUP'), {
          showing: 'FIGURES_AND_BANDS',
          bandSchemeKey: 'b0',
        });
        Object.assign(blockOfKind(c, 'QUESTION_BY_QUESTION'), {
          showBand: true,
          bandSchemeKey: 'b0',
        });
      });
      expect(pathsOf(agreed, EVERY_OPTION)).toEqual([]);
    });
  });
});
