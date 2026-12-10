import {
  choiceQuestion,
  definitionOf,
  ratingQuestion,
  textQuestion,
} from '../testing/example-cycles';
import { surveyShapeOf } from './survey-shape';

const TEN = { min: 1, max: 10, step: 1, minLabel: 'Low', maxLabel: 'High' };

describe('the shape of a survey version', () => {
  it('lists the questions of every section in the version’s order, and the categories in the order each first appears', () => {
    const first = ratingQuestion(1, { category: 'Communication' });
    const second = textQuestion(2, { category: 'Teamwork' });
    const third = choiceQuestion(3, { category: 'Communication' });
    const definition = {
      ...definitionOf([first, second]),
      sections: [
        ...definitionOf([first, second]).sections,
        ...definitionOf([third]).sections,
      ],
    };

    const shape = surveyShapeOf(definition);

    expect(shape.questions).toEqual([first, second, third]);
    expect(shape.categories).toEqual(['Communication', 'Teamwork']);
  });

  it('eleven questions on 1 to 5 and one on 1 to 10 have the main scale 1 to 5', () => {
    const questions = [
      ratingQuestion(12, { scale: TEN }),
      ...Array.from({ length: 11 }, (_, index) => ratingQuestion(index + 1)),
    ];

    const { mainScale } = surveyShapeOf(definitionOf(questions));

    expect(mainScale).toEqual({
      min: 1,
      max: 5,
      step: 1,
      minLabel: 'Never',
      maxLabel: 'Always',
    });
  });

  it('where two scales tie, the main scale is that of the question that comes first', () => {
    const questions = [
      ratingQuestion(1, { scale: TEN }),
      ratingQuestion(2),
      ratingQuestion(3, { scale: TEN }),
      ratingQuestion(4),
    ];

    expect(surveyShapeOf(definitionOf(questions)).mainScale).toMatchObject({
      min: 1,
      max: 10,
      step: 1,
    });
  });

  it('a scale with another step is another scale', () => {
    const stepped = {
      min: 0,
      max: 10,
      step: 5,
      minLabel: null,
      maxLabel: null,
    };
    const questions = [
      ratingQuestion(1, { scale: { ...stepped, step: 2 } }),
      ratingQuestion(2, { scale: stepped }),
      ratingQuestion(3, { scale: stepped }),
    ];

    expect(surveyShapeOf(definitionOf(questions)).mainScale).toMatchObject({
      step: 5,
    });
  });

  it('the main scale carries its two labels only where every main-scale question has the same ones', () => {
    const relabelled = ratingQuestion(2, {
      scale: {
        min: 1,
        max: 5,
        step: 1,
        minLabel: 'Rarely',
        maxLabel: 'Always',
      },
    });

    expect(
      surveyShapeOf(definitionOf([ratingQuestion(1), relabelled])).mainScale,
    ).toEqual({ min: 1, max: 5, step: 1, minLabel: null, maxLabel: null });
  });

  it('a version without a rating question has no main scale', () => {
    expect(
      surveyShapeOf(definitionOf([textQuestion(1), choiceQuestion(2)]))
        .mainScale,
    ).toBeNull();
  });
});
