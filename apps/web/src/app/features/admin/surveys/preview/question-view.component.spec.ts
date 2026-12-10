import type { SurveyQuestion } from '@orbit360/contract';
import { fromDefinition } from '../draft/draft-model';
import { allSaid, render, said } from '../testing/render.testing';
import {
  aChoice,
  aDefinition,
  aRating,
  aSection,
  aText,
} from '../testing/survey.testing';
import { QuestionViewComponent } from './question-view.component';

/** One question as the working copy holds it, drawn as question 3. */
function draw(question: SurveyQuestion, selfAssessment = false) {
  const draft = fromDefinition(
    aDefinition({ sections: [aSection(1, { questions: [question] })] }),
  );
  const fixture = render(QuestionViewComponent, {
    question: draft.sections[0].questions[0],
    number: 3,
    selfAssessment,
  });
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

const scale = (
  min: number,
  max: number,
  step = 1,
  minLabel: string | null = null,
  maxLabel: string | null = null,
) => ({
  min,
  max,
  step,
  minLabel,
  maxLabel,
});

describe('QuestionViewComponent: one question as a reviewer will see it, read-only', () => {
  afterEach(() => document.body.replaceChildren());

  it('shows the number, the wording as a heading, and "Required." in words', () => {
    const { root } = draw(aRating(1, { text: 'Communicates clearly.' }));

    expect(said(root.querySelector('.q-num'))).toBe('3');
    expect(said(root.querySelector('[role="heading"]'))).toBe(
      'Communicates clearly.',
    );
    expect(said(root.querySelector('.q-meta'))).toBe('Required.');
  });

  it('shows an optional question without the required mark', () => {
    expect(
      said(
        draw(aRating(1, { isRequired: false })).root.querySelector('.q-meta'),
      ),
    ).toBe('Optional.');
  });

  describe('the wording for a self-assessment', () => {
    const question = aRating(1, {
      text: 'Communicates clearly',
      selfText: 'I communicate clearly',
    });

    it('shows the self-assessment wording where the question has one', () => {
      expect(
        said(draw(question, true).root.querySelector('[role="heading"]')),
      ).toBe('I communicate clearly');
    });

    it('shows the question text where it has none, and to someone rating a colleague', () => {
      expect(
        said(
          draw(aRating(1, { text: 'Listens' }), true).root.querySelector(
            '[role="heading"]',
          ),
        ),
      ).toBe('Listens');
      expect(
        said(draw(question, false).root.querySelector('[role="heading"]')),
      ).toBe('Communicates clearly');
    });
  });

  describe('a rating question in its own display, with its own scale', () => {
    it('stars: one star for each value of the scale', () => {
      const { root } = draw(
        aRating(1, { ratingDisplay: 'STARS', scale: scale(1, 5) }),
      );

      expect(
        root.querySelectorAll('app-stars input[type="radio"]'),
      ).toHaveLength(5);
      expect(root.querySelector('app-scale, app-slider')).toBeNull();
    });

    it('numbered buttons from 0 to 10, with what each end means said once under the wording', () => {
      const { root } = draw(
        aRating(1, {
          ratingDisplay: 'NUMERIC',
          scale: scale(0, 10, 1, 'Not at all likely', 'Certain'),
        }),
      );

      expect(allSaid(root, 'app-scale label')).toEqual([
        '0',
        '1',
        '2',
        '3',
        '4',
        '5',
        '6',
        '7',
        '8',
        '9',
        '10',
      ]);
      expect(said(root.querySelector('.q-ends'))).toBe(
        '0 means Not at all likely. 10 means Certain.',
      );
    });

    it('a slider on a scale from 1 to 7, with its end labels under the track', () => {
      const { root } = draw(
        aRating(1, {
          ratingDisplay: 'SLIDER',
          scale: scale(1, 7, 1, 'Never', 'Always'),
        }),
      );
      const range = root.querySelector<HTMLInputElement>(
        'app-slider input[type="range"]',
      );

      expect(range?.min).toBe('1');
      expect(range?.max).toBe('7');
      expect(allSaid(root, '.slider-ends span')).toEqual(['Never', 'Always']);
      expect(root.querySelector('.q-ends')).toBeNull();
    });

    it('says one end alone where only one has a label', () => {
      const { root } = draw(
        aRating(1, {
          ratingDisplay: 'STARS',
          scale: scale(1, 5, 1, null, 'Always'),
        }),
      );

      expect(said(root.querySelector('.q-ends'))).toBe('5 means Always.');
    });

    it('a scale whose step is above 1 is said as its values, not drawn as a control that would show others', () => {
      const { root } = draw(
        aRating(1, { ratingDisplay: 'NUMERIC', scale: scale(0, 10, 2) }),
      );

      expect(said(root.querySelector('.q-values'))).toBe(
        'Values: 0, 2, 4, 6, 8, 10',
      );
      expect(root.querySelector('app-scale, app-stars, app-slider')).toBeNull();
    });

    it('draws no control for a scale that is not yet a scale', () => {
      const { root } = draw(
        aRating(1, { ratingDisplay: 'NUMERIC', scale: scale(5, 5) }),
      );

      expect(
        root.querySelector('app-scale, app-stars, app-slider, .q-values'),
      ).toBeNull();
    });
  });

  it('a text question appears as a text area', () => {
    const { root } = draw(
      aText(1, { text: 'What should this person keep doing?' }),
    );

    const area = root.querySelector('textarea');
    expect(area).not.toBeNull();
    expect(said(root.querySelector(`label[for="${area?.id}"]`))).toBe(
      'Your comment',
    );
  });

  describe('a multiple-choice question', () => {
    it('shows its options in order and says that several may be chosen', () => {
      const { root } = draw(aChoice(1, { allowsMultiple: true }));

      expect(allSaid(root, 'fieldset label')).toEqual([
        'Rarely',
        'Often',
        'Always',
      ]);
      expect(
        root.querySelectorAll('fieldset input[type="checkbox"]'),
      ).toHaveLength(3);
      expect(said(root.querySelector('.q-meta'))).toBe(
        'Required. Choose any that apply.',
      );
    });

    it('offers one choice as radio buttons of one group, and says so', () => {
      const { root } = draw(aChoice(1, { allowsMultiple: false }));
      const radios = Array.from(
        root.querySelectorAll<HTMLInputElement>('fieldset input[type="radio"]'),
      );

      expect(radios).toHaveLength(3);
      expect(new Set(radios.map((radio) => radio.name)).size).toBe(1);
      expect(said(root.querySelector('.q-meta'))).toBe('Required. Choose one.');
    });
  });

  it('no control accepts an answer: nothing can be chosen, typed or focused', () => {
    const controls = [
      aRating(1, { ratingDisplay: 'STARS' }),
      aRating(1, { ratingDisplay: 'NUMERIC', scale: scale(0, 10) }),
      aRating(1, { ratingDisplay: 'SLIDER', scale: scale(1, 7) }),
      aText(1),
      aChoice(1),
      aChoice(1, { allowsMultiple: true }),
    ].flatMap((question) =>
      Array.from(
        draw(question).root.querySelectorAll<HTMLInputElement>(
          'input, textarea',
        ),
      ),
    );

    expect(controls.length).toBeGreaterThan(20);
    expect(controls.every((control) => control.disabled)).toBe(true);
  });

  it('shows wording and options that look like markup exactly as typed', () => {
    const { root } = draw(
      aChoice(1, {
        text: '<b>Clear</b>',
        options: [
          { id: aChoice(1).options[0].id, text: '<script>alert(1)</script>' },
          { id: aChoice(1).options[1].id, text: 'Often' },
        ],
      }),
    );

    expect(said(root.querySelector('[role="heading"]'))).toBe('<b>Clear</b>');
    expect(allSaid(root, 'fieldset label')[0]).toBe(
      '<script>alert(1)</script>',
    );
    expect(root.querySelector('b, script')).toBeNull();
  });

  it('has no control for a file, for conditions or for rich text', () => {
    const { root } = draw(aText(1));

    expect(
      root.querySelector('input[type="file"], [contenteditable]'),
    ).toBeNull();
  });
});
