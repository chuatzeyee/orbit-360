import type { QuestionId, SurveyDefinition } from '@orbit360/contract';
import {
  NUMERIC,
  SECTION_ONE,
  SECTION_TWO,
  SEVERAL,
  SINGLE,
  SLIDER,
  STARS,
  STEPPED,
  TEXT,
  VERSION,
} from '../testing/version.fixture';
import {
  NO_ANSWER,
  type AnswerValue,
  comment,
  options,
  rating,
} from './answers';
import {
  isAllAnswered,
  isComplete,
  missingBySection,
  optionalUnanswered,
  progressOf,
} from './progress';

/** The values on a form, as the function the counts read them through. */
function held(answers: readonly (readonly [QuestionId, AnswerValue])[]) {
  const values = new Map(answers);
  return (questionId: QuestionId) => values.get(questionId) ?? NO_ANSWER;
}

describe('progress in the page', () => {
  it('reads none of the required answers given on a form just opened', () => {
    const progress = progressOf(VERSION, held([]));

    expect(progress).toEqual({
      answered: 0,
      required: 3,
      answeredCount: 0,
      questionCount: 7,
      sections: [
        {
          sectionId: SECTION_ONE,
          name: 'Working with others',
          answered: 0,
          required: 2,
          answeredCount: 0,
          questionCount: 4,
        },
        {
          sectionId: SECTION_TWO,
          name: 'In your words',
          answered: 0,
          required: 1,
          answeredCount: 0,
          questionCount: 3,
        },
      ],
    });
  });

  it('counts every answer given, required or optional, out of every question', () => {
    const progress = progressOf(
      VERSION,
      held([
        [STARS.id, rating(4)],
        [SLIDER.id, rating(6)],
        [STEPPED.id, rating(4)],
      ]),
    );

    expect(progress).toMatchObject({
      answered: 1,
      required: 3,
      answeredCount: 3,
      questionCount: 7,
    });
    expect(progress.sections[0]).toMatchObject({
      answeredCount: 2,
      questionCount: 4,
    });
    expect(progress.sections[1]).toMatchObject({
      answeredCount: 1,
      questionCount: 3,
    });
  });

  it('a section is answered in full only when every question in it is, optional ones included', () => {
    const optionalOnly: SurveyDefinition = {
      ...VERSION,
      sections: [{ ...VERSION.sections[0], questions: [SLIDER, SINGLE] }],
    };

    const none = progressOf(optionalOnly, held([]));
    const one = progressOf(optionalOnly, held([[SLIDER.id, rating(6)]]));

    expect(isAllAnswered(none.sections[0])).toBe(false);
    expect(isAllAnswered(one.sections[0])).toBe(false);
    expect(one).toMatchObject({ answeredCount: 1, questionCount: 2 });
    // Submission still asks only for the required answers.
    expect(isComplete(none)).toBe(true);
  });

  it('a section is complete only when every required question in it is answered', () => {
    const one = progressOf(VERSION, held([[STARS.id, rating(4)]]));
    const both = progressOf(
      VERSION,
      held([
        [STARS.id, rating(4)],
        [NUMERIC.id, rating(8)],
      ]),
    );

    expect(isComplete(one.sections[0])).toBe(false);
    expect(isComplete(both.sections[0])).toBe(true);
    // Whether or not the optional questions of the section are answered.
    expect(both.sections[0]).toMatchObject({ answered: 2, required: 2 });
    expect(isComplete(both)).toBe(false);
  });

  it('a section with no required question has nothing required missing, and an optional answer never counts as a required one', () => {
    const optionalOnly: SurveyDefinition = {
      ...VERSION,
      sections: [{ ...VERSION.sections[0], questions: [SLIDER, SINGLE] }],
    };

    const progress = progressOf(optionalOnly, held([[SLIDER.id, rating(6)]]));

    expect(progress).toMatchObject({ answered: 0, required: 0 });
    expect(isComplete(progress.sections[0])).toBe(true);
    expect(isComplete(progress)).toBe(true);
  });

  it('a comment of spaces and an empty list of options are not answers', () => {
    const required: SurveyDefinition = {
      ...VERSION,
      sections: [
        {
          ...VERSION.sections[1],
          questions: [{ ...SEVERAL, isRequired: true }, TEXT],
        },
      ],
    };

    const progress = progressOf(
      required,
      held([
        [SEVERAL.id, options([])],
        [TEXT.id, comment('  \n ')],
      ]),
    );

    expect(progress).toMatchObject({ answered: 0, required: 2 });
  });

  it('counts seven of twelve', () => {
    const twelve = Array.from({ length: 12 }, (_, index) => ({
      ...STARS,
      id: `b0000000-0000-4000-8000-0000000001${String(index).padStart(2, '0')}` as QuestionId,
    }));
    const version: SurveyDefinition = {
      ...VERSION,
      sections: [
        { ...VERSION.sections[0], questions: twelve.slice(0, 6) },
        { ...VERSION.sections[1], questions: twelve.slice(6) },
      ],
    };

    const progress = progressOf(
      version,
      held(twelve.slice(0, 7).map((question) => [question.id, rating(3)])),
    );

    expect(progress).toMatchObject({ answered: 7, required: 12 });
    expect(progress.sections.map((section) => section.answered)).toEqual([
      6, 1,
    ]);
  });

  it('names the required questions without an answer under their sections, in published order', () => {
    const missing = missingBySection(VERSION, held([[NUMERIC.id, rating(2)]]));

    expect(
      missing.map(({ section, questions }) => [
        section.name,
        questions.map((question) => question.title),
      ]),
    ).toEqual([
      ['Working with others', ['Listening']],
      ['In your words', ['One thing']],
    ]);
  });

  it('leaves out a section in which nothing is missing', () => {
    const missing = missingBySection(
      VERSION,
      held([
        [STARS.id, rating(5)],
        [NUMERIC.id, rating(2)],
      ]),
    );

    expect(missing.map(({ section }) => section.id)).toEqual([SECTION_TWO]);
  });

  it('finds the optional questions that have no answer', () => {
    const unanswered = optionalUnanswered(
      VERSION,
      held([[SINGLE.id, options([SINGLE.options[0].id])]]),
    );

    expect(unanswered.map((question) => question.id)).toEqual([
      SLIDER.id,
      SEVERAL.id,
      STEPPED.id,
    ]);
  });
});
