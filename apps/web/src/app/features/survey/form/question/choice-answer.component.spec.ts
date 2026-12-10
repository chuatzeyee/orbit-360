import { Component, signal } from '@angular/core';
import type { MultipleChoiceQuestion } from '@orbit360/contract';
import { OPTION, SEVERAL, SINGLE } from '../../testing/version.fixture';
import { found, render, said } from '../../testing/render';
import { NO_ANSWER, type AnswerValue, options } from '../answers';
import { ChoiceAnswerComponent } from './choice-answer.component';

function draw(
  question: MultipleChoiceQuestion,
  extra: Readonly<Record<string, unknown>> = {},
) {
  const fixture = render(ChoiceAnswerComponent, {
    question,
    label: question.text,
    ...extra,
  });
  const root = fixture.nativeElement as HTMLElement;
  const boxes = () =>
    Array.from(root.querySelectorAll<HTMLInputElement>('input'));
  return {
    fixture,
    root,
    boxes,
    /** The rater presses the option with these words. */
    press: (words: string) => {
      const label = Array.from(root.querySelectorAll('label')).find(
        (candidate) => said(candidate) === words,
      );
      found<HTMLInputElement>(label as HTMLElement, 'input').click();
      fixture.detectChanges();
    },
    held: (): AnswerValue => fixture.componentInstance.value(),
  };
}

/** Two single-choice questions on one page, as a form draws them. */
@Component({
  imports: [ChoiceAnswerComponent],
  template: `
    <app-choice-answer [question]="first" label="First" [(value)]="one" />
    <app-choice-answer [question]="second" label="Second" [(value)]="two" />
  `,
})
class TwoQuestions {
  readonly first = SINGLE;
  readonly second = { ...SINGLE, id: SEVERAL.id };
  readonly one = signal<AnswerValue>(NO_ANSWER);
  readonly two = signal<AnswerValue>(options([OPTION.C]));
}

describe('ChoiceAnswerComponent', () => {
  it('choosing another option replaces the first, and never changes another question', () => {
    const fixture = render(TwoQuestions);
    const [first, second] = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        'app-choice-answer',
      ),
    );
    const radios = (group: Element) =>
      Array.from(
        group.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
      );

    radios(first)[0].click();
    radios(first)[1].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.one()).toEqual(options([OPTION.B]));
    expect(fixture.componentInstance.two()).toEqual(options([OPTION.C]));
    expect(radios(second).map((radio) => radio.checked)).toEqual([
      false,
      false,
      true,
    ]);
    // Each question is a group of its own, so the arrow keys never leave it.
    expect(radios(first)[0].name).not.toBe(radios(second)[0].name);
    expect(new Set(radios(first).map((radio) => radio.name)).size).toBe(1);
  });

  it('several options are chosen and removed independently', () => {
    const { press, held } = draw(SEVERAL);

    press('Explains clearly');
    press('Supports others');
    expect(held()).toEqual(options([OPTION.D, OPTION.F]));

    press('Explains clearly');
    expect(held()).toEqual(options([OPTION.F]));
  });

  it('the chosen options are held in the options’ own order, whichever was pressed first', () => {
    const { press, held } = draw(SEVERAL);

    press('Supports others');
    press('Explains clearly');

    expect(held()).toEqual(options([OPTION.D, OPTION.F]));
  });

  it('with every option removed there is no answer', () => {
    const { press, held } = draw(SEVERAL, { value: options([OPTION.E]) });

    press('Plans ahead');

    expect(held()).toBe(NO_ANSWER);
  });

  it('the group is named by the question’s wording and each option reports whether it is chosen', () => {
    const { root, boxes } = draw(SEVERAL, { value: options([OPTION.D]) });

    expect(said(found(root, 'fieldset > legend'))).toBe(SEVERAL.text);
    expect(boxes().map((box) => [box.type, box.checked])).toEqual([
      ['checkbox', true],
      ['checkbox', false],
      ['checkbox', false],
    ]);
    expect(Array.from(root.querySelectorAll('label'), said)).toEqual([
      'Explains clearly',
      'Plans ahead',
      'Supports others',
    ]);
  });

  it('the message that an answer is needed is tied to the group, with the line that says it is required', () => {
    const { root } = draw(SINGLE, {
      error: 'Answer needed',
      describedBy: 'meta-1',
    });

    const error = found(root, '.field-error');
    expect(said(error)).toBe('Answer needed');
    expect(found(root, 'fieldset').getAttribute('aria-describedby')).toBe(
      `meta-1 ${error.id}`,
    );
  });

  it('read-only, the answer is kept and nothing can be changed', () => {
    const { boxes } = draw(SINGLE, {
      value: options([OPTION.B]),
      readonly: true,
    });

    expect(boxes().every((box) => box.disabled)).toBe(true);
    expect(boxes().map((box) => box.checked)).toEqual([false, true, false]);
  });
});
