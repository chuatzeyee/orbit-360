import type { SurveyDefinition } from '@orbit360/contract';
import type { StoredAnswer } from '../answers/stored-answer';
import { indexOf } from '../survey-version/version-index';
import {
  NOT_IN_VERSION,
  OPTIONS,
  QUESTIONS,
  VERSION_FIXTURE,
} from '../survey-version/version.fixture';
import { checkSubmittable } from './check-submittable';

const index = indexOf(VERSION_FIXTURE);

const rating = (questionId: string, numericValue: number): StoredAnswer => ({
  questionId,
  value: { kind: 'RATING', numericValue },
});
const comment = (questionId: string, textValue: string): StoredAnswer => ({
  questionId,
  value: { kind: 'COMMENT', textValue },
});

describe('whether what is stored can be submitted', () => {
  it('every stored answer valid and every required question answered: it can', () => {
    expect(
      checkSubmittable(index, [
        rating(QUESTIONS.stars, 4),
        comment(QUESTIONS.comment, 'Listening.'),
        {
          questionId: QUESTIONS.several,
          value: { kind: 'OPTIONS', selectedOptionIds: [OPTIONS.d] },
        },
      ]),
    ).toEqual({ verdict: 'SUBMITTABLE' });
  });

  it('a required question without an answer is named, in published order', () => {
    expect(checkSubmittable(index, [])).toEqual({
      verdict: 'ANSWERS_NEEDED',
      questionIds: [QUESTIONS.stars, QUESTIONS.comment],
    });
    expect(
      checkSubmittable(index, [comment(QUESTIONS.comment, 'Listening.')]),
    ).toEqual({ verdict: 'ANSWERS_NEEDED', questionIds: [QUESTIONS.stars] });
  });

  it('a required comment stored as blank is an answer that is needed, not one that is invalid', () => {
    expect(
      checkSubmittable(index, [
        rating(QUESTIONS.stars, 4),
        comment(QUESTIONS.comment, ' \n '),
      ]),
    ).toEqual({ verdict: 'ANSWERS_NEEDED', questionIds: [QUESTIONS.comment] });
  });

  it('every stored answer that does not fit the version is named with its reason, and reported before anything that is missing', () => {
    expect(
      checkSubmittable(index, [
        rating(QUESTIONS.numeric, 3),
        rating(NOT_IN_VERSION, 1),
        comment(QUESTIONS.slider, 'Nine'),
      ]),
    ).toEqual({
      verdict: 'ANSWERS_NOT_VALID',
      answers: [
        { questionId: QUESTIONS.numeric, reason: 'RATING_NOT_ON_SCALE' },
        { questionId: NOT_IN_VERSION, reason: 'QUESTION_NOT_IN_SURVEY' },
        { questionId: QUESTIONS.slider, reason: 'ANSWER_OF_WRONG_KIND' },
      ],
    });
  });

  it('a verdict holds questions and reasons, and nothing of any answer', () => {
    const verdict = checkSubmittable(index, [
      comment(QUESTIONS.stars, 'A comment that must not be repeated'),
    ]);

    expect(JSON.stringify(verdict)).not.toContain('must not be repeated');
  });

  it('a version with no required question can be submitted with no answer at all', () => {
    const nothingRequired: SurveyDefinition = {
      ...VERSION_FIXTURE,
      sections: VERSION_FIXTURE.sections.map((section) => ({
        ...section,
        questions: section.questions.map((question) => ({
          ...question,
          isRequired: false,
        })),
      })),
    };

    expect(checkSubmittable(indexOf(nothingRequired), [])).toEqual({
      verdict: 'SUBMITTABLE',
    });
  });
});
