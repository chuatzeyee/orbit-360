import type { SurveyQuestion } from '@orbit360/contract';
import {
  NUMERIC,
  OPTION,
  SEVERAL,
  SLIDER,
  STARS,
  TEXT,
} from '../../testing/version.fixture';
import { found, render, said } from '../../testing/render';
import { type AnswerValue, comment, options, rating } from '../answers';
import { aPicture } from '../../../../shared/ui/survey-images/testing';
import { frameId } from './question-frame.component';
import { QuestionComponent } from './question.component';

function draw(
  question: SurveyQuestion,
  extra: Readonly<Record<string, unknown>> = {},
) {
  const fixture = render(QuestionComponent, { question, number: 4, ...extra });
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    held: (): AnswerValue => fixture.componentInstance.value(),
  };
}

describe('QuestionComponent: the one presentation of a question', () => {
  it('shows the number, the published wording and, in words, that an answer is required', () => {
    const { root } = draw(STARS);

    const number = found(root, 'h3 .q-num');
    expect(said(number)).toBe('4');
    // The figure is for the eye; the heading says "Question 4." to a screen reader.
    expect(number.getAttribute('aria-hidden')).toBe('true');
    expect(said(found(root, 'h3'))).toBe(`4Question 4. ${STARS.text}`);
    expect(said(found(root, '.q-meta'))).toBe('Required.');
    expect(root.textContent).not.toContain('*');
  });

  it('says that an optional question is optional', () => {
    const { root } = draw(SLIDER);

    expect(said(found(root, '.q-meta'))).toBe('Optional.');
  });

  it('says what the two ends of the scale mean, in the version’s own words', () => {
    const { root } = draw(NUMERIC);

    expect(said(found(root, '.q-ends'))).toBe(
      '1 means Not at all likely. 10 means Certain.',
    );
  });

  it('nothing stands for end labels the version does not give', () => {
    const { root } = draw(SLIDER);

    expect(root.querySelector('.q-ends')).toBeNull();
  });

  it('on a self-assessment a question shows its self-assessment wording where the version gives one', () => {
    const { root } = draw(STARS, { self: true });

    expect(said(found(root, 'h3'))).toContain(STARS.selfText);
    expect(found(root, '[role="radiogroup"]').getAttribute('aria-label')).toBe(
      STARS.selfText,
    );
  });

  it('on a self-assessment a question with no such wording shows its question text', () => {
    const { root } = draw(NUMERIC, { self: true });

    expect(said(found(root, 'h3'))).toContain(NUMERIC.text);
  });

  it('draws the control of each type and hands on what the rater answers', () => {
    const stars = draw(STARS);
    found<HTMLInputElement>(stars.root, 'input[value="5"]').click();
    expect(stars.held()).toEqual(rating(5));

    const several = draw(SEVERAL);
    found<HTMLInputElement>(several.root, 'input[type="checkbox"]').click();
    expect(several.held()).toEqual(options([OPTION.D]));

    const text = draw(TEXT);
    const box = found<HTMLTextAreaElement>(text.root, 'textarea');
    box.value = 'Typed.';
    box.dispatchEvent(new Event('input'));
    expect(text.held()).toEqual(comment('Typed.'));
  });

  it('the frame can be found by its question, for the summary of missing answers', () => {
    const { root } = draw(TEXT);

    expect(found(root, 'app-question-frame').id).toBe(frameId(TEXT.id));
  });

  it('shows the question’s pictures under its wording, and none where it has none', () => {
    const picture = aPicture({
      kind: 'QUESTION',
      itemId: STARS.id,
      altText: 'The four quadrants of importance',
      caption: 'Where each answer sits.',
    });
    const { root } = draw(STARS, { images: [picture] });

    const figure = found(root, '.q-pictures figure');
    expect(found(figure, 'img').getAttribute('alt')).toBe(picture.altText);
    expect(found(figure, 'a').getAttribute('href')).toBe(picture.contentUrl);
    expect(said(found(figure, 'figcaption'))).toBe('Where each answer sits.');
    // Under the wording and before the control.
    const heading = found(root, 'h3');
    const control = found(root, '.q-answer');
    expect(heading.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(figure.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(draw(STARS).root.querySelector('app-survey-images')).toBeNull();
  });

  it('a group of options is described by the line that says it is required', () => {
    const { root } = draw({ ...SEVERAL, isRequired: true });

    const meta = found(root, '.q-meta');
    expect(found(root, 'fieldset').getAttribute('aria-describedby')).toBe(
      meta.id,
    );
    expect(said(meta)).toBe('Required.');
  });

  it('marks a question that needs an answer', () => {
    const { root } = draw(TEXT, { error: 'Answer needed' });

    expect(said(found(root, '.field-error'))).toBe('Answer needed');
  });

  it('passes who will see a comment to the comment box', () => {
    const { root } = draw(TEXT, {
      whoSees: 'Shown word for word, with your name.',
    });

    expect(said(found(root, '.who-sees'))).toContain(
      'Shown word for word, with your name.',
    );
  });

  it.each([STARS, NUMERIC, SLIDER, SEVERAL, TEXT])(
    'read-only, an unanswered question says that no answer was given and draws no control ($title)',
    (question) => {
      const { root } = draw(question, { readonly: true });

      expect(said(found(root, '.q-answer'))).toBe('No answer was given.');
      expect(root.querySelector('input, textarea')).toBeNull();
    },
  );

  it('read-only, an answer is shown as it was submitted and cannot be changed', () => {
    const { root } = draw(STARS, { readonly: true, value: rating(2) });

    const radios = Array.from(root.querySelectorAll<HTMLInputElement>('input'));
    expect(radios.every((radio) => radio.disabled)).toBe(true);
    expect(radios.find((radio) => radio.checked)?.value).toBe('2');
  });
});
