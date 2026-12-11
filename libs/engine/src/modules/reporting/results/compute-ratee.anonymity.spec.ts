import {
  COMMENTS,
  COMMUNICATES_CLEARLY,
  PEOPLE,
  choiceQuestion,
  chose,
  cycleA,
  cycleAWithThreeDirectReportComments,
  cycleB,
  fourGroups,
  notSubmitted,
  questionId,
  rated,
  ratingQuestion,
  submitted,
  textQuestion,
  withAssignments,
  wrote,
  optionId,
} from '../testing/example-cycles';
import { type RateeRows } from './compute-ratee';
import { MoreThanOneIdentifiedResponse } from './failure-reasons';
import { checkSettings } from './settings-check';
import {
  RATERS,
  WITHHELD_CELL,
  WITHHELD_GROUP,
  aboutAisha,
  cellOf,
  cellsOf,
  compute,
  expectTheRuleToHold,
  firstLeft,
  groupOf,
  lastLeft,
} from '../../../test/reporting/rule-cases';

describe('the anonymity rule for one ratee', () => {
  it('C1 four direct reports rate 4, 5, 3 and 4: the group is shown with 4, and the result is 4 answers, 4.0, 4.0, 4 and one 3, two 4s, one 5', () => {
    const rows = compute(cycleA(), 'aisha');

    expect(groupOf(rows, 'DIRECT_REPORT')).toEqual({
      rateeId: PEOPLE.aisha,
      raterGroupType: 'DIRECT_REPORT',
      outcome: 'SHOWN',
      responseCount: 4,
      attributedRaterId: null,
    });
    expect(cellOf(rows, 'DIRECT_REPORT')).toEqual({
      rateeId: PEOPLE.aisha,
      questionId: COMMUNICATES_CLEARLY.id,
      raterGroupType: 'DIRECT_REPORT',
      withheld: false,
      answerCount: 4,
      mean: 4,
      median: 4,
      mode: 4,
      distribution: [
        { value: 1, count: 0 },
        { value: 2, count: 0 },
        { value: 3, count: 1 },
        { value: 4, count: 2 },
        { value: 5, count: 1 },
      ],
      comments: null,
    });
    expectTheRuleToHold(rows);
  });

  it('C2 a peer group of two is withheld: no count, no row of results, and neither comment anywhere', () => {
    const rows = compute(cycleA(), 'aisha');

    expect(groupOf(rows, 'PEER')).toMatchObject(WITHHELD_GROUP);
    expect(cellsOf(rows, 'PEER')).toEqual([]);
    const stored = JSON.stringify(rows);
    expect(stored).not.toContain(COMMENTS.reviewerIAboutFirst);
    expect(stored).not.toContain(COMMENTS.reviewerJAboutFirst);
    expect(stored).not.toContain(COMMENTS.reviewerKAboutFirst);
    expect(stored).not.toContain(PEOPLE.imran);
    expect(stored).not.toContain(PEOPLE.jodie);
    expectTheRuleToHold(rows);
  });

  it('C3 what Kumar saved and never submitted changes nothing, row for row', () => {
    const changed = withAssignments(cycleA(), (assignments) =>
      assignments.map((assignment) =>
        assignment.rater === 'kumar'
          ? {
              ...assignment,
              answers: [rated(1, 1), wrote(2, 'Something else.')],
            }
          : assignment,
      ),
    );

    expect(compute(changed, 'aisha')).toEqual(compute(cycleA(), 'aisha'));
  });

  it('C4 three peers at a minimum of three are shown: 3 answers, 4.0, 4.0, most common 3, one each of 3, 4 and 5', () => {
    const rows = compute(cycleA(), 'devi');

    expect(groupOf(rows, 'PEER')).toMatchObject({
      outcome: 'SHOWN',
      responseCount: 3,
      attributedRaterId: null,
    });
    expect(cellOf(rows, 'PEER')).toMatchObject({
      withheld: false,
      answerCount: 3,
      mean: 4,
      median: 4,
      mode: 3,
      distribution: [
        { value: 1, count: 0 },
        { value: 2, count: 0 },
        { value: 3, count: 1 },
        { value: 4, count: 1 },
        { value: 5, count: 1 },
      ],
    });
    expectTheRuleToHold(rows);
  });

  it('C5 a shown group of three in which one skipped a question: that question is withheld and holds nothing else', () => {
    const rows = compute(cycleB(), 'ben');

    expect(groupOf(rows, 'PEER')).toMatchObject({
      outcome: 'SHOWN',
      responseCount: 3,
    });
    expect(cellOf(rows, 'PEER', 1)).toMatchObject({ answerCount: 3, mean: 4 });
    expect(cellOf(rows, 'PEER', 2)).toMatchObject(WITHHELD_CELL);
    expect(groupOf(rows, 'DIRECT_REPORT')).toMatchObject(WITHHELD_GROUP);
    expectTheRuleToHold(rows);
  });

  it('C6 comments are never pooled: two peer comments and two direct-report comments release none, though four exist', () => {
    const rows = compute(cycleA(), 'aisha');

    expect(cellOf(rows, 'SELF', 2)).toMatchObject({
      answerCount: 1,
      comments: [COMMENTS.aishaSelf],
    });
    expect(cellOf(rows, 'MANAGER', 2)).toMatchObject({
      answerCount: 1,
      comments: [COMMENTS.reviewerFAboutFirst],
    });
    expect(cellOf(rows, 'DIRECT_REPORT', 2)).toMatchObject(WITHHELD_CELL);
    expect(cellsOf(rows, 'PEER')).toEqual([]);
    const stored = JSON.stringify(rows);
    expect(stored).not.toContain(COMMENTS.reviewerBAboutFirst);
    expect(stored).not.toContain(COMMENTS.reviewerDAboutFirst);
  });

  it('C7 one comment each from the ratee, the manager and one peer: the peer’s is held nowhere', () => {
    const rows = compute(cycleA(), 'chet');

    expect(groupOf(rows, 'PEER')).toMatchObject(WITHHELD_GROUP);
    expect(
      rows.cells
        .filter((cell) => cell.questionId === questionId(2))
        .map(({ raterGroupType, comments }) => [raterGroupType, comments]),
    ).toEqual([
      ['SELF', [COMMENTS.chetSelf]],
      ['MANAGER', [COMMENTS.reviewerAAboutSecond]],
    ]);
    expect(JSON.stringify(rows)).not.toContain(COMMENTS.reviewerDAboutSecond);
    expectTheRuleToHold(rows);
  });

  it('C8 three direct-report comments are held as written, in an order that depends on the draw and not on who came first', () => {
    const cycle = cycleAWithThreeDirectReportComments();
    const three = [
      COMMENTS.reviewerBAboutFirst,
      COMMENTS.reviewerCAboutFirst,
      COMMENTS.reviewerDAboutFirst,
    ];

    const one = cellOf(compute(cycle, 'aisha', firstLeft), 'DIRECT_REPORT', 2);
    const other = cellOf(compute(cycle, 'aisha', lastLeft), 'DIRECT_REPORT', 2);

    expect(one).toMatchObject({ withheld: false, answerCount: 3 });
    expect([...(one.comments ?? [])].sort()).toEqual([...three].sort());
    expect(other.comments).not.toEqual(one.comments);
    expect([...(other.comments ?? [])].sort()).toEqual([...three].sort());

    // The same submissions, assigned and submitted in every other order.
    const aboutHer = cycle.assignments.filter(
      (assignment) =>
        assignment.ratee === 'aisha' && assignment.group === 'DIRECT_REPORT',
    );
    const rest = cycle.assignments.filter(
      (assignment) => !aboutHer.includes(assignment),
    );
    const orders = aboutHer.flatMap((first) =>
      aboutHer
        .filter((second) => second !== first)
        .map((second) => [
          first,
          second,
          ...aboutHer.filter((third) => third !== first && third !== second),
        ]),
    );
    expect(orders.length).toBeGreaterThanOrEqual(6);
    for (const order of orders) {
      const reordered = withAssignments(cycle, () => [...order, ...rest]);
      expect(
        cellOf(compute(reordered, 'aisha', firstLeft), 'DIRECT_REPORT', 2)
          .comments,
      ).toEqual(one.comments);
    }
  });

  it('C9 with a minimum of five, four peers are withheld and their number is not held', () => {
    const cycle = aboutAisha(
      [ratingQuestion(1)],
      RATERS.slice(0, 4).map((rater) =>
        submitted(rater, 'aisha', 'PEER', rated(1, 4)),
      ),
      5,
    );

    const rows = compute(cycle, 'aisha');

    expect(groupOf(rows, 'PEER')).toMatchObject(WITHHELD_GROUP);
    expect(rows.cells).toEqual([]);
    expectTheRuleToHold(rows, 5);
  });

  it('C10 the rule: with a minimum of five and five peers, a question four answered is withheld: the cycle’s minimum decides, not the floor of three', () => {
    const cycle = aboutAisha(
      [ratingQuestion(1), ratingQuestion(2, { isRequired: false })],
      RATERS.slice(0, 5).map((rater, index) =>
        submitted(
          rater,
          'aisha',
          'PEER',
          rated(1, 4),
          ...(index < 4 ? [rated(2, 3)] : []),
        ),
      ),
      5,
    );

    const rows = compute(cycle, 'aisha');

    expect(groupOf(rows, 'PEER')).toMatchObject({
      outcome: 'SHOWN',
      responseCount: 5,
    });
    expect(cellOf(rows, 'PEER', 1)).toMatchObject({ answerCount: 5, mean: 4 });
    expect(cellOf(rows, 'PEER', 2)).toMatchObject(WITHHELD_CELL);
    expectTheRuleToHold(rows, 5);
  });

  it('C11 identified groups are never withheld: one self response and one manager response are shown and attributed', () => {
    const rows = compute(cycleA(), 'gita');

    expect(groupOf(rows, 'SELF')).toEqual({
      rateeId: PEOPLE.gita,
      raterGroupType: 'SELF',
      outcome: 'SHOWN',
      responseCount: 1,
      attributedRaterId: PEOPLE.gita,
    });
    expect(groupOf(rows, 'MANAGER')).toMatchObject({
      outcome: 'SHOWN',
      responseCount: 1,
      attributedRaterId: PEOPLE.ben,
    });
    expect(cellOf(rows, 'SELF')).toMatchObject({
      withheld: false,
      answerCount: 1,
      mean: 4,
    });
    expect(cellOf(rows, 'MANAGER')).toMatchObject({
      withheld: false,
      answerCount: 1,
      mean: 5,
      median: 5,
      mode: 5,
    });
    expect(rows.cells.some((cell) => cell.withheld)).toBe(false);
  });

  it('C12 a group nobody was assigned to is withheld exactly as one in which one or two responded', () => {
    const none = compute(cycleA(), 'gita');
    const withPeers = (count: number): RateeRows =>
      compute(
        withAssignments(cycleA(), (assignments) => [
          ...assignments,
          ...RATERS.slice(2, 2 + count).map((rater) =>
            submitted(rater, 'gita', 'PEER', rated(1, 2), wrote(2, 'Hidden.')),
          ),
        ]),
        'gita',
      );

    expect(groupOf(none, 'PEER')).toMatchObject(WITHHELD_GROUP);
    expect(groupOf(none, 'DIRECT_REPORT')).toMatchObject(WITHHELD_GROUP);
    expect(withPeers(1)).toEqual(none);
    expect(withPeers(2)).toEqual(none);
    expect(withPeers(3)).not.toEqual(none);
  });

  it('C13 the hidden answers make no difference: three variants of cycle A give Aisha the same rows', () => {
    const original = compute(cycleA(), 'aisha');
    const imranGivesFive = withAssignments(cycleA(), (assignments) =>
      assignments.map((assignment) =>
        assignment.rater === 'imran'
          ? { ...assignment, answers: [rated(1, 5), wrote(2, 'Changed.')] }
          : assignment,
      ),
    );
    const onlyImran = withAssignments(cycleA(), (assignments) =>
      assignments.map((assignment) =>
        assignment.rater === 'jodie'
          ? { ...assignment, submitted: false }
          : assignment,
      ),
    );
    const noPeerAssigned = withAssignments(cycleA(), (assignments) =>
      assignments.filter(
        (assignment) =>
          !(assignment.ratee === 'aisha' && assignment.group === 'PEER'),
      ),
    );

    expect(compute(imranGivesFive, 'aisha')).toEqual(original);
    expect(compute(onlyImran, 'aisha')).toEqual(original);
    expect(compute(noPeerAssigned, 'aisha')).toEqual(original);
  });

  it('C14 choices are counted by option; a rater who chose several is counted once under each and once among those who answered', () => {
    const single = choiceQuestion(1);
    const several = choiceQuestion(2, { allowsMultiple: true });
    const cycle = aboutAisha(
      [single, several],
      [
        submitted('ben', 'aisha', 'DIRECT_REPORT', chose(1, 1), chose(2, 1, 3)),
        submitted('chet', 'aisha', 'DIRECT_REPORT', chose(1, 1), chose(2, 1)),
        submitted('devi', 'aisha', 'DIRECT_REPORT', chose(1, 2), chose(2, 2)),
        submitted('ethan', 'aisha', 'DIRECT_REPORT', chose(1, 3)),
      ],
    );

    const rows = compute(cycle, 'aisha');

    expect(cellOf(rows, 'DIRECT_REPORT', 1)).toMatchObject({
      withheld: false,
      answerCount: 4,
      mean: null,
      distribution: [
        { optionId: optionId(11), count: 2 },
        { optionId: optionId(12), count: 1 },
        { optionId: optionId(13), count: 1 },
      ],
    });
    expect(cellOf(rows, 'DIRECT_REPORT', 2)).toMatchObject({
      withheld: false,
      answerCount: 3,
      distribution: [
        { optionId: optionId(21), count: 2 },
        { optionId: optionId(22), count: 1 },
        { optionId: optionId(23), count: 1 },
      ],
    });
    expectTheRuleToHold(rows);
  });

  it('C15 a choice question that two of four direct reports answered is withheld, while the group’s other results are held', () => {
    const cycle = aboutAisha(
      [ratingQuestion(1), choiceQuestion(2)],
      RATERS.slice(0, 4).map((rater, index) =>
        submitted(
          rater,
          'aisha',
          'DIRECT_REPORT',
          rated(1, 4),
          ...(index < 2 ? [chose(2, 1)] : []),
        ),
      ),
    );

    const rows = compute(cycle, 'aisha');

    expect(groupOf(rows, 'DIRECT_REPORT')).toMatchObject({
      outcome: 'SHOWN',
      responseCount: 4,
    });
    expect(cellOf(rows, 'DIRECT_REPORT', 1)).toMatchObject({ answerCount: 4 });
    expect(cellOf(rows, 'DIRECT_REPORT', 2)).toMatchObject(WITHHELD_CELL);
    expectTheRuleToHold(rows);
  });

  it('C16 a submitted assignment with no answer is not a response: three submitted peers of whom one answered nothing are two responses', () => {
    const questions = [ratingQuestion(1, { isRequired: false })];
    const two = [
      submitted('ben', 'aisha', 'PEER', rated(1, 4)),
      submitted('chet', 'aisha', 'PEER', rated(1, 5)),
    ];
    const thirdAnsweredNothing = aboutAisha(questions, [
      ...two,
      submitted('devi', 'aisha', 'PEER'),
    ]);
    const thirdNeverSubmitted = aboutAisha(questions, [
      ...two,
      notSubmitted('devi', 'aisha', 'PEER', rated(1, 1)),
    ]);

    const rows = compute(thirdAnsweredNothing, 'aisha');

    expect(groupOf(rows, 'PEER')).toMatchObject(WITHHELD_GROUP);
    expect(rows).toEqual(compute(thirdNeverSubmitted, 'aisha'));
  });

  it('C17 a question nobody answered has no average at all: withheld for the direct reports, and no figure for the manager', () => {
    const cycle = aboutAisha(
      [ratingQuestion(1), ratingQuestion(2, { isRequired: false })],
      [
        submitted('farah', 'aisha', 'MANAGER', rated(1, 3)),
        ...RATERS.slice(0, 4).map((rater) =>
          submitted(rater, 'aisha', 'DIRECT_REPORT', rated(1, 4)),
        ),
      ],
    );

    const rows = compute(cycle, 'aisha');

    expect(cellOf(rows, 'DIRECT_REPORT', 2)).toMatchObject(WITHHELD_CELL);
    expect(cellOf(rows, 'MANAGER', 2)).toEqual({
      rateeId: PEOPLE.aisha,
      questionId: questionId(2),
      raterGroupType: 'MANAGER',
      withheld: false,
      answerCount: 0,
      mean: null,
      median: null,
      mode: null,
      distribution: null,
      comments: null,
    });
    expect(JSON.stringify(rows)).not.toMatch(/"mean":0[,}]/);
  });

  it('C18 a comment of three spaces is neither counted nor held, and adds one to the excluded rows', () => {
    const cycle = aboutAisha(
      [ratingQuestion(1), textQuestion(2)],
      RATERS.slice(0, 4).map((rater, index) =>
        submitted(
          rater,
          'aisha',
          'DIRECT_REPORT',
          rated(1, 4),
          wrote(2, index === 0 ? '   ' : `Comment ${index}.`),
        ),
      ),
    );

    const rows = compute(cycle, 'aisha');

    expect(rows.excluded).toBe(1);
    expect(cellOf(rows, 'DIRECT_REPORT', 2)).toMatchObject({
      withheld: false,
      answerCount: 3,
    });
    expect(cellOf(rows, 'DIRECT_REPORT', 2).comments).toHaveLength(3);
    expect(cellOf(rows, 'DIRECT_REPORT', 2).comments).not.toContain('   ');
  });

  it('C18 a comment is held exactly as stored, not trimmed', () => {
    const cycle = aboutAisha(
      [textQuestion(1)],
      [
        submitted(
          'aisha',
          'aisha',
          'SELF',
          wrote(1, '  Two lines.\nAnd spaces.  '),
        ),
      ],
    );

    expect(cellOf(compute(cycle, 'aisha'), 'SELF', 1).comments).toEqual([
      '  Two lines.\nAnd spaces.  ',
    ]);
  });

  it('C18 a stored row that is not an answer is left out of everything and counted: a rating off the scale, an answer to a question the version lacks', () => {
    const cycle = aboutAisha(
      [ratingQuestion(1)],
      RATERS.slice(0, 3).map((rater, index) =>
        submitted(
          rater,
          'aisha',
          'PEER',
          rated(1, index === 0 ? 9 : 4),
          rated(7, 3),
        ),
      ),
    );

    const rows = compute(cycle, 'aisha');

    // Three rows for a question the version lacks, and one rating off the scale.
    expect(rows.excluded).toBe(4);
    // The first peer therefore holds no answer, and is not a response.
    expect(groupOf(rows, 'PEER')).toMatchObject(WITHHELD_GROUP);
  });

  it('C19 settings that break the rule are refused before anything is computed', () => {
    const lowMinimum = fourGroups(2);
    const anonymousManager = fourGroups().map((row) =>
      row.groupType === 'MANAGER' ? { ...row, isAnonymous: true } : row,
    );

    expect(() => checkSettings(lowMinimum)).toThrow(
      'peer group is not a whole number of 3 or more',
    );
    expect(() => checkSettings(anonymousManager)).toThrow(
      'records the manager group as anonymous',
    );
  });

  it('C19 two manager responses for one ratee end the computation: the two are never averaged', () => {
    const cycle = withAssignments(cycleA(), (assignments) => [
      ...assignments,
      submitted('latha', 'gita', 'MANAGER', rated(1, 1)),
    ]);

    let thrown: unknown;
    try {
      compute(cycle, 'gita');
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(MoreThanOneIdentifiedResponse);
    expect(thrown).toMatchObject({
      rateeId: PEOPLE.gita,
      raterGroupType: 'MANAGER',
    });
  });

  it('C19 a second submitted manager assignment that holds no answer is not a second response', () => {
    const cycle = withAssignments(cycleA(), (assignments) => [
      ...assignments,
      submitted('latha', 'gita', 'MANAGER'),
    ]);

    expect(groupOf(compute(cycle, 'gita'), 'MANAGER')).toMatchObject({
      outcome: 'SHOWN',
      attributedRaterId: PEOPLE.ben,
    });
  });

  it('an identified group whose rater submitted nothing is NO_RESPONSE, with no count, no rater and no row', () => {
    const cycle = aboutAisha(
      [ratingQuestion(1)],
      [notSubmitted('aisha', 'aisha', 'SELF', rated(1, 5))],
    );

    const rows = compute(cycle, 'aisha');

    expect(groupOf(rows, 'SELF')).toEqual({
      rateeId: PEOPLE.aisha,
      raterGroupType: 'SELF',
      outcome: 'NO_RESPONSE',
      responseCount: null,
      attributedRaterId: null,
    });
    expect(groupOf(rows, 'MANAGER')).toMatchObject({ outcome: 'NO_RESPONSE' });
    expect(rows.cells).toEqual([]);
    expectTheRuleToHold(rows);
  });

  it('a cycle that uses only self and manager has rows for those two groups only', () => {
    const cycle = {
      ...aboutAisha(
        [ratingQuestion(1)],
        [submitted('aisha', 'aisha', 'SELF', rated(1, 5))],
      ),
      groups: fourGroups().slice(0, 2),
    };

    expect(
      compute(cycle, 'aisha').groups.map((row) => row.raterGroupType),
    ).toEqual(['SELF', 'MANAGER']);
  });
});
