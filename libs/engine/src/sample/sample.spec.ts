import {
  ID_PATTERN,
  type RaterGroupType,
  type SurveyQuestion,
} from '@orbit360/contract';
import {
  judge,
  type CycleFactsForRules,
} from '../modules/cycle/assignment-rules';
import { completenessProblems } from '../modules/report-template/definition/completeness';
import { fitProblems } from '../modules/report-template/definition/fit';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../modules/report-template/standard-template';
import {
  computeRatee,
  type GroupInput,
} from '../modules/reporting/results/compute-ratee';
import { completenessOf } from '../modules/survey/definition/completeness';
import {
  SAMPLE_CYCLES,
  SAMPLE_EMAIL_DOMAIN,
  SAMPLE_MINIMUM,
  SAMPLE_ORG_LEVELS,
  SAMPLE_ORG_UNITS,
  SAMPLE_PEOPLE,
  SAMPLE_PERSON_KEYS,
  SAMPLE_QUESTIONNAIRE,
  SAMPLE_QUESTIONS,
  sampleAnswers,
  type SampleCycle,
  type SamplePersonKey,
} from './index';

const GROUPS: readonly RaterGroupType[] = [
  'SELF',
  'MANAGER',
  'PEER',
  'DIRECT_REPORT',
];

const people = Object.values(SAMPLE_PEOPLE);

/** What the anonymity rule is given for one ratee of a sample cycle. */
function inputOf(cycle: SampleCycle, ratee: SamplePersonKey) {
  const groups = GROUPS.map((group): GroupInput => {
    const submitted = cycle.assignments.filter(
      (each) =>
        each.ratee === ratee &&
        each.group === group &&
        each.status === 'SUBMITTED',
    );
    return group === 'SELF' || group === 'MANAGER'
      ? {
          raterGroupType: group,
          responses: submitted.map((each) => ({
            raterId: SAMPLE_PEOPLE[each.rater].id,
            answers: each.answers,
          })),
        }
      : {
          raterGroupType: group,
          minimum: SAMPLE_MINIMUM,
          responses: submitted.map((each) => ({ answers: each.answers })),
        };
  });
  return { rateeId: SAMPLE_PEOPLE[ratee].id, groups };
}

const outcomesOf = (cycle: SampleCycle, ratee: SamplePersonKey) =>
  Object.fromEntries(
    computeRatee(inputOf(cycle, ratee), SAMPLE_QUESTIONS, () => 0).groups.map(
      (group) => [group.raterGroupType, group.outcome],
    ),
  );

describe('the sample organisation', () => {
  it('has fourteen people: one super administrator, one HR administrator, three managers and staff', () => {
    const withRole = (role: string) =>
      people.filter((person) => person.role === role).length;
    expect(people).toHaveLength(14);
    expect(withRole('SUPER_ADMIN')).toBe(1);
    expect(withRole('HR_ADMIN')).toBe(1);
    expect(withRole('MANAGER')).toBe(3);
    expect(withRole('STAFF')).toBe(9);
  });

  it('gives everyone a well-formed identifier, a username of their own and an address on the reserved domain', () => {
    expect(new Set(people.map((person) => person.id)).size).toBe(14);
    expect(new Set(people.map((person) => person.username)).size).toBe(14);
    for (const person of people) {
      expect(person.id).toMatch(ID_PATTERN);
      expect(person.email).toBe(`${person.username}@${SAMPLE_EMAIL_DOMAIN}`);
    }
    expect(SAMPLE_EMAIL_DOMAIN).toMatch(/\.example$/);
  });

  it('has levels of its own, and places everyone in one entry under a parent of the level above', () => {
    expect(
      Object.values(SAMPLE_ORG_LEVELS).map(({ singular }) => singular),
    ).toEqual(['Division', 'Department', 'Team']);
    const order = Object.keys(SAMPLE_ORG_LEVELS);
    for (const unit of Object.values(SAMPLE_ORG_UNITS)) {
      const depth = order.indexOf(unit.level);
      expect(unit.parent === null).toBe(depth === 0);
      if (unit.parent) {
        expect(order.indexOf(SAMPLE_ORG_UNITS[unit.parent].level)).toBe(
          depth - 1,
        );
      }
    }
    // Somebody at each of the three levels.
    expect(
      new Set(people.map((person) => SAMPLE_ORG_UNITS[person.unit].level)).size,
    ).toBe(3);
  });

  it('has a reporting line with no loop', () => {
    for (const key of SAMPLE_PERSON_KEYS) {
      const seen = new Set<string>();
      let at: SamplePersonKey | null = key;
      while (at !== null) {
        expect(seen.has(at)).toBe(false);
        seen.add(at);
        at = SAMPLE_PEOPLE[at].manager;
      }
    }
  });
});

describe('the sample questionnaire', () => {
  const ratings = SAMPLE_QUESTIONS.filter(
    (question): question is Extract<SurveyQuestion, { type: 'RATING' }> =>
      question.type === 'RATING',
  );

  it('is complete by the product’s own rule for publishing', () => {
    expect(completenessOf(SAMPLE_QUESTIONNAIRE)).toBeNull();
  });

  it('has about twenty items in four sections, on two scales, with comment questions', () => {
    expect(SAMPLE_QUESTIONNAIRE.sections).toHaveLength(4);
    expect(SAMPLE_QUESTIONS).toHaveLength(21);
    expect(new Set(ratings.map(({ scale }) => scale.max))).toEqual(
      new Set([5, 10]),
    );
    expect(
      SAMPLE_QUESTIONS.filter((question) => question.type === 'TEXT'),
    ).toHaveLength(5);
  });

  it('gives every question an identifier of its own and a wording for the person themselves', () => {
    expect(new Set(SAMPLE_QUESTIONS.map(({ id }) => id)).size).toBe(21);
    for (const question of SAMPLE_QUESTIONS) {
      expect(question.id).toMatch(ID_PATTERN);
      expect(question.selfText).toBeTruthy();
    }
  });

  it('is one the standard report template is complete for and fits', () => {
    expect(
      completenessProblems(STANDARD_REPORT_TEMPLATE_DEFINITION, 'GENERAL'),
    ).toEqual([]);
    expect(
      fitProblems(STANDARD_REPORT_TEMPLATE_DEFINITION, {
        survey: SAMPLE_QUESTIONNAIRE,
        checkedAgainst: null,
        groupsInUse: GROUPS,
      }),
    ).toEqual([]);
  });
});

describe('the sample answers', () => {
  const given = { seed: 'a b c', group: 'PEER', level: 4 } as const;

  it('are the same every time they are drawn', () => {
    expect(sampleAnswers(given)).toEqual(sampleAnswers(given));
  });

  it('rate every rating question on its own scale', () => {
    const answers = sampleAnswers(given);
    const ratings = SAMPLE_QUESTIONS.filter(({ type }) => type === 'RATING');
    for (const question of ratings) {
      const answer = answers.find((each) => each.questionId === question.id);
      const { min, max } = (question as { scale: { min: number; max: number } })
        .scale;
      expect(answer?.numericValue).toBeGreaterThanOrEqual(min);
      expect(answer?.numericValue).toBeLessThanOrEqual(max);
      expect(Number.isInteger(answer?.numericValue)).toBe(true);
    }
  });

  it('stop where an assignment in progress has stopped', () => {
    const answers = sampleAnswers({ ...given, upTo: 9 });
    const firstNine = SAMPLE_QUESTIONS.slice(0, 9).map(({ id }) => id);
    expect(
      answers.every((each) => firstNine.includes(each.questionId as never)),
    ).toBe(true);
  });
});

describe('the sample cycles', () => {
  const { closed, active, draft } = SAMPLE_CYCLES;

  it.each([closed, active, draft])(
    'holds only assignments the product’s own rules allow: $name',
    (cycle) => {
      const facts: CycleFactsForRules = {
        groupsInUse: new Set(GROUPS),
        rateeIds: new Set(cycle.ratees.map((key) => SAMPLE_PEOPLE[key].id)),
        people: new Map(
          people.map((person) => [
            person.id,
            {
              isActive: true,
              managerId: person.manager
                ? SAMPLE_PEOPLE[person.manager].id
                : null,
            },
          ]),
        ),
        existing: new Map(),
      };
      const pairs = new Set<string>();
      for (const each of cycle.assignments) {
        const candidate = {
          raterId: SAMPLE_PEOPLE[each.rater].id,
          rateeId: SAMPLE_PEOPLE[each.ratee].id,
          raterGroupType: each.group,
        };
        expect(judge(candidate, facts)).toEqual([]);
        const pair = `${each.rater}>${each.ratee}`;
        expect(pairs.has(pair)).toBe(false);
        pairs.add(pair);
      }
      expect(new Set(cycle.assignments.map(({ id }) => id)).size).toBe(
        cycle.assignments.length,
      );
    },
  );

  it('is one closed, one active and one draft', () => {
    expect([closed.status, active.status, draft.status]).toEqual([
      'CLOSED',
      'ACTIVE',
      'DRAFT',
    ]);
    expect(draft.assignments).toHaveLength(0);
  });

  it('shows every group of the two managers in the closed cycle', () => {
    for (const ratee of ['tomasz', 'ines'] as const) {
      expect(outcomesOf(closed, ratee)).toEqual({
        SELF: 'SHOWN',
        MANAGER: 'SHOWN',
        PEER: 'SHOWN',
        DIRECT_REPORT: 'SHOWN',
      });
    }
  });

  it('withholds the peers of the two people who have fewer than the minimum', () => {
    expect(outcomesOf(closed, 'kofi')['PEER']).toBe('SHOWN');
    expect(outcomesOf(closed, 'mei')['PEER']).toBe('WITHHELD');
    expect(outcomesOf(closed, 'jonas')['PEER']).toBe('WITHHELD');
  });

  it('leaves work to do for several people in the active cycle', () => {
    const owing = new Set(
      active.assignments
        .filter((each) => each.status !== 'SUBMITTED')
        .map((each) => each.rater),
    );
    expect(owing.size).toBeGreaterThanOrEqual(5);
    const statuses = new Set(active.assignments.map((each) => each.status));
    expect(statuses).toEqual(new Set(['PENDING', 'IN_PROGRESS', 'SUBMITTED']));
  });
});

describe('the sample comments', () => {
  const cycles = [
    SAMPLE_CYCLES.closed,
    SAMPLE_CYCLES.active,
    SAMPLE_CYCLES.draft,
  ];

  it('never has two raters write the same sentence about the same person on the same question', () => {
    let written = 0;
    for (const cycle of cycles) {
      for (const ratee of cycle.ratees) {
        const seen = new Map<string, number>();
        for (const assignment of cycle.assignments) {
          if (assignment.ratee !== ratee) {
            continue;
          }
          for (const answer of assignment.answers) {
            if (answer.textValue !== null) {
              const key = `${answer.questionId} ${answer.textValue}`;
              seen.set(key, (seen.get(key) ?? 0) + 1);
              written += 1;
            }
          }
        }
        expect([...seen].filter(([, times]) => times > 1)).toEqual([]);
      }
    }
    expect(written).toBeGreaterThan(20);
  });

  it('has a person write about themselves in the first person, and nobody else', () => {
    const own = (group: RaterGroupType): string[] =>
      cycles.flatMap((cycle) =>
        cycle.assignments
          .filter(
            (assignment) =>
              (assignment.group === 'SELF') === (group === 'SELF'),
          )
          .flatMap((assignment) =>
            assignment.answers.flatMap((answer) =>
              answer.textValue === null ? [] : [answer.textValue],
            ),
          ),
      );
    const self = own('SELF');
    expect(self.length).toBeGreaterThan(0);
    expect(self.every((words) => /\b(I|me|my)\b/.test(words))).toBe(true);
    expect(
      own('PEER').some((words) =>
        /^I (think|hope|could|should|try|do|enjoy|am|explained)\b/.test(words),
      ),
    ).toBe(false);
  });
});
