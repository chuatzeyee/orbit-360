import type {
  QuestionId,
  SectionId,
  SurveyDefinition,
  SurveyQuestion,
} from '@orbit360/contract';
import { indexOf } from '../survey-version/version-index';
import {
  NOT_IN_VERSION,
  OPTIONS,
  QUESTIONS,
  SECTIONS,
  VERSION_FIXTURE,
} from '../survey-version/version.fixture';
import { missingRequired, progressOf } from './progress';
import type { StoredAnswer } from './stored-answer';

const rating = (questionId: string, numericValue: number): StoredAnswer => ({
  questionId,
  value: { kind: 'RATING', numericValue },
});
const comment = (questionId: string, textValue: string): StoredAnswer => ({
  questionId,
  value: { kind: 'COMMENT', textValue },
});

const questionId = (number: number) =>
  `b1000000-0000-4000-8000-${String(number).padStart(12, '0')}` as QuestionId;

/** A version of two sections with this many required ratings in each, and one optional comment. */
function versionOf(...requiredInSection: number[]): SurveyDefinition {
  let number = 0;
  const required = (): SurveyQuestion => ({
    id: questionId((number += 1)),
    type: 'RATING',
    title: `Question ${number}`,
    text: `Question ${number}?`,
    selfText: null,
    category: 'General',
    isRequired: true,
    scale: { min: 1, max: 5, step: 1, minLabel: null, maxLabel: null },
    ratingDisplay: 'STARS',
  });
  return {
    title: 'Twelve questions',
    description: null,
    displayMode: 'SEQUENTIAL',
    sections: requiredInSection.map((count, position) => ({
      id: `a1000000-0000-4000-8000-00000000000${position + 1}` as SectionId,
      name: `Section ${position + 1}`,
      description: null,
      questions: [
        ...Array.from({ length: count }, required),
        {
          id: questionId(100 + position),
          type: 'TEXT',
          title: 'Anything else',
          text: 'Anything else?',
          selfText: null,
          category: 'General',
          isRequired: false,
        },
      ],
    })),
  };
}

describe('progress, counted by the rule', () => {
  it('an assignment not started has none of its twelve required answers', () => {
    expect(progressOf(indexOf(versionOf(5, 7)), [])).toEqual({
      answered: 0,
      required: 12,
      answeredCount: 0,
      questionCount: 14,
      sections: [
        expect.objectContaining({ answered: 0, required: 5 }),
        expect.objectContaining({ answered: 0, required: 7 }),
      ],
    });
  });

  it('seven of twelve required answers, counted for the whole and for each section', () => {
    const index = indexOf(versionOf(5, 7));
    const stored = [1, 2, 3, 4, 5, 6, 7].map((number) =>
      rating(questionId(number), 3),
    );

    expect(progressOf(index, stored)).toEqual({
      answered: 7,
      required: 12,
      answeredCount: 7,
      questionCount: 14,
      sections: [
        {
          sectionId: 'a1000000-0000-4000-8000-000000000001',
          name: 'Section 1',
          answered: 5,
          required: 5,
          answeredCount: 5,
          questionCount: 6,
        },
        {
          sectionId: 'a1000000-0000-4000-8000-000000000002',
          name: 'Section 2',
          answered: 2,
          required: 7,
          answeredCount: 2,
          questionCount: 8,
        },
      ],
    });
  });

  it('an optional answer counts in progress, never in the required count', () => {
    const index = indexOf(VERSION_FIXTURE);

    expect(
      progressOf(index, [
        rating(QUESTIONS.numeric, 4),
        rating(QUESTIONS.slider, 9),
        comment(QUESTIONS.closing, 'Thank you.'),
        {
          questionId: QUESTIONS.single,
          value: { kind: 'OPTIONS', selectedOptionIds: [OPTIONS.a] },
        },
      ]),
    ).toMatchObject({ answered: 0, required: 2, answeredCount: 4 });
  });

  it('counts every question of the version, of which only some are required', () => {
    const index = indexOf(versionOf(1, 0));

    expect(
      progressOf(index, [comment(questionId(101), 'Kind and clear.')]),
    ).toMatchObject({
      answered: 0,
      required: 1,
      answeredCount: 1,
      questionCount: 3,
      sections: [
        expect.objectContaining({ answeredCount: 0, questionCount: 2 }),
        expect.objectContaining({
          answered: 0,
          required: 0,
          answeredCount: 1,
          questionCount: 1,
        }),
      ],
    });
  });

  it('a stored answer that is not valid, or that holds nothing, never counts', () => {
    const index = indexOf(VERSION_FIXTURE);

    expect(
      progressOf(index, [
        rating(QUESTIONS.stars, 7),
        comment(QUESTIONS.comment, '  \n '),
        rating(NOT_IN_VERSION, 3),
      ]),
    ).toMatchObject({ answered: 0, required: 2, answeredCount: 0 });
    expect(
      progressOf(index, [
        rating(QUESTIONS.stars, 5),
        comment(QUESTIONS.comment, 'Listening.'),
      ]),
    ).toMatchObject({ answered: 2, required: 2 });
  });

  it('counts a comment whose text was not read, as the landing page reads it', () => {
    expect(
      progressOf(indexOf(VERSION_FIXTURE), [
        { questionId: QUESTIONS.comment, value: { kind: 'COMMENT_NOT_READ' } },
      ]),
    ).toMatchObject({ answered: 1, required: 2 });
  });

  it('lists every section in published order, one with no required question with required 0', () => {
    const { sections } = progressOf(indexOf(versionOf(3, 0)), []);

    expect(sections).toEqual([
      expect.objectContaining({ name: 'Section 1', required: 3 }),
      expect.objectContaining({ name: 'Section 2', answered: 0, required: 0 }),
    ]);
    expect(
      progressOf(indexOf(VERSION_FIXTURE), []).sections.map(
        ({ sectionId }) => sectionId,
      ),
    ).toEqual([SECTIONS.leading, SECTIONS.working]);
  });

  it('a version with no required question gives 0 of 0', () => {
    expect(progressOf(indexOf(versionOf(0, 0)), [])).toMatchObject({
      answered: 0,
      required: 0,
    });
  });
});

describe('the required questions without an answer', () => {
  it('are named in published order', () => {
    const index = indexOf(versionOf(2, 2));

    expect(missingRequired(index, [rating(questionId(2), 4)])).toEqual([
      questionId(1),
      questionId(3),
      questionId(4),
    ]);
  });

  it('are none when every required question is answered, whatever the optional ones hold', () => {
    expect(
      missingRequired(indexOf(VERSION_FIXTURE), [
        rating(QUESTIONS.stars, 1),
        comment(QUESTIONS.comment, 'Listening.'),
      ]),
    ).toEqual([]);
  });
});
