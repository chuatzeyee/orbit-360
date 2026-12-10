import type { RatingQuestion } from '@orbit360/contract';
import { NUMERIC, SLIDER, STARS } from '../../testing/version.fixture';
import { found, render, said } from '../../testing/render';
import { NO_ANSWER, type AnswerValue, rating } from '../answers';
import { RatingAnswerComponent } from './rating-answer.component';

function draw(
  question: RatingQuestion,
  extra: Readonly<Record<string, unknown>> = {},
) {
  const fixture = render(RatingAnswerComponent, {
    question,
    label: question.text,
    ...extra,
  });
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    radios: () =>
      Array.from(
        root.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
      ),
    held: (): AnswerValue => fixture.componentInstance.value(),
  };
}

describe('RatingAnswerComponent', () => {
  it('stars offer exactly the values of the question’s own scale', () => {
    const { radios } = draw(STARS);

    expect(radios().map((radio) => radio.value)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
  });

  it('numbered buttons offer exactly the ten values of a scale of 1 to 10', () => {
    const { root, radios } = draw(NUMERIC);

    expect(found(root, 'app-scale')).toBeTruthy();
    expect(radios().map((radio) => radio.value)).toEqual([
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
  });

  it('a slider runs from the lowest to the highest value of its scale', () => {
    const { root } = draw(SLIDER);

    const slider = found<HTMLInputElement>(root, 'input[type="range"]');
    expect([slider.min, slider.max]).toEqual(['1', '10']);
  });

  it.each([STARS, NUMERIC])(
    'an unanswered rating reads as not answered and holds no value ($ratingDisplay)',
    (question) => {
      const { root, radios, held } = draw(question);

      expect(radios().some((radio) => radio.checked)).toBe(false);
      expect(said(found(root, '.cap'))).toBe('Not rated yet');
      expect(held()).toBe(NO_ANSWER);
    },
  );

  it('an untouched slider reads as not answered and holds no value', () => {
    const { root, held } = draw(SLIDER);

    expect(said(found(root, '.cap'))).toBe('Not rated yet');
    expect(
      found(root, 'input[type="range"]').getAttribute('aria-valuetext'),
    ).toBe('Not rated yet');
    expect(held()).toBe(NO_ANSWER);
  });

  it('the lowest value can be chosen directly, and is then said to be chosen', () => {
    const { fixture, root, radios, held } = draw(STARS);

    radios()[0].click();
    fixture.detectChanges();

    expect(held()).toEqual(rating(1));
    expect(said(found(root, '.cap'))).toBe('1 of 5');
  });

  it('the first key on a slider records a value, the lowest included', () => {
    const { fixture, root, held } = draw(SLIDER);
    const slider = found<HTMLInputElement>(root, 'input[type="range"]');

    slider.value = '1';
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    fixture.detectChanges();

    expect(held()).toEqual(rating(1));
  });

  it('the control is a group named by the question’s wording that reports the answer it holds', () => {
    const { root, radios } = draw(STARS, { value: rating(4) });

    const group = found(root, '[role="radiogroup"]');
    expect(group.getAttribute('aria-label')).toBe(STARS.text);
    expect(radios().find((radio) => radio.checked)?.value).toBe('4');
    expect(
      said(root.querySelector(`#${group.getAttribute('aria-describedby')}`)),
    ).toBe('4 of 5');
  });

  it('a slider is named by the question’s wording and reports its value', () => {
    const { root } = draw(SLIDER, { value: rating(7) });

    const slider = found<HTMLInputElement>(root, 'input[type="range"]');
    expect(slider.getAttribute('aria-label')).toBe(SLIDER.text);
    expect(slider.getAttribute('aria-valuetext')?.replace(/\u00a0/g, ' ')).toBe(
      '7 of 10',
    );
  });

  it('a missing answer is said by the control itself, tied to it', () => {
    const { root } = draw(NUMERIC, { error: 'Answer needed' });

    const group = found(root, '[role="radiogroup"]');
    expect(group.getAttribute('aria-invalid')).toBe('true');
    expect(said(found(root, '.cap'))).toBe('Answer needed');
    expect(root.querySelector('.field-error')).toBeNull();
  });

  it('says what is wrong with an answer that is there', () => {
    const { root } = draw(NUMERIC, {
      value: rating(8),
      error: 'This answer could not be saved.',
    });

    expect(said(found(root, '.field-error'))).toBe(
      'This answer could not be saved.',
    );
  });

  it('read-only, the answer is kept and nothing can be changed', () => {
    const { radios } = draw(STARS, { value: rating(3), readonly: true });

    expect(radios().every((radio) => radio.disabled)).toBe(true);
    expect(radios().find((radio) => radio.checked)?.value).toBe('3');
  });
});
