import { bound, renderRating } from './rating.testing';
import { ScaleComponent } from './scale.component';

const QUESTION = 'How likely are you to choose to work with this person on a demanding project?';

describe('rating shown as numbered buttons', () => {
  afterEach(() => document.body.replaceChildren());

  it('is one named group with a key for each value from 1 to 10', () => {
    const { group, radios, host } = renderRating(ScaleComponent, { label: QUESTION, max: 10 });
    expect(group().getAttribute('aria-label')).toBe(QUESTION);
    expect(radios().map((radio) => radio.value)).toEqual(
      Array.from({ length: 10 }, (_, index) => String(index + 1)),
    );
    expect(Array.from(host.querySelectorAll('.scale label'), (l) => l.textContent?.trim())).toEqual(
      radios().map((radio) => radio.value),
    );
    expect(new Set(radios().map((radio) => radio.name)).size).toBe(1);
  });

  it('reads "Not rated yet", then "8 of 10" when 8 is chosen', () => {
    const rating = renderRating(ScaleComponent, { max: 10 });
    expect(rating.caption()).toBe('Not rated yet');
    rating.choose(7);
    expect(rating.emitted).toEqual([8]);
    expect(rating.radios()[7].checked).toBe(true);
    expect(rating.caption()).toBe(bound('8 of 10'));
  });

  it('tells the styles how many keys there are, so that they sit on one line or in rows of five', () => {
    expect(
      renderRating(ScaleComponent, { max: 10 }).host.querySelector('.scale')?.getAttribute('data-n'),
    ).toBe('10');
  });

  it('offers exactly seven keys for a scale of 1 to 7', () => {
    const { radios, host } = renderRating(ScaleComponent, { min: 1, max: 7 });
    expect(radios()).toHaveLength(7);
    expect(host.querySelector('.scale')?.getAttribute('data-n')).toBe('7');
    expect(radios()[6].getAttribute('aria-label')).toBe(bound('7 of 7'));
  });

  it('starts at the lowest value of its own scale', () => {
    const { radios } = renderRating(ScaleComponent, { min: 0, max: 10 });
    expect(radios()).toHaveLength(11);
    expect(radios()[0].value).toBe('0');
  });

  it('says "Answer needed" with the alert icon, and reports the group invalid', () => {
    const { group, host, caption, captionIcon } = renderRating(ScaleComponent, { invalid: true });
    expect(caption()).toBe('Answer needed');
    expect(captionIcon()).toBe('#i-warning');
    expect(group().getAttribute('aria-invalid')).toBe('true');
    expect(host.classList.contains('missing')).toBe(true);
  });

  it('keeps its marks and leaves nothing that can be focused once submitted', () => {
    const { radios } = renderRating(ScaleComponent, { readonly: true, value: 2 });
    expect(radios().every((radio) => radio.disabled)).toBe(true);
    expect(radios()[1].checked).toBe(true);
  });

  it('takes the reviewee colour for its marks', () => {
    expect(renderRating(ScaleComponent, { who: 5 }).host.getAttribute('data-who')).toBe('5');
  });

  it('the link of an error summary can reach it: its first choice carries the identifier of the field', () => {
    const { radios, host } = renderRating(ScaleComponent, { fieldId: 'question-5', invalid: true, max: 10 });
    expect(radios().map((radio) => radio.id)).toEqual(['question-5', ...radios().slice(1).map(() => '')]);
    document.getElementById('question-5')?.focus();
    expect(document.activeElement).toBe(radios()[0]);
    // The identifier is on a control that takes focus, and nowhere else.
    expect(host.id).not.toBe('question-5');
    expect(document.querySelectorAll('[id="question-5"]')).toHaveLength(1);
  });

  it('once a value is chosen the identifier is on the chosen one, where Tab enters the group', () => {
    const { radios } = renderRating(ScaleComponent, { fieldId: 'question-5', value: 3, max: 10 });
    expect(radios().filter((radio) => radio.id).map((radio) => radio.value)).toEqual(['3']);
  });

  it('has an identifier of its own when the screen gives none', () => {
    const first = renderRating(ScaleComponent).radios()[0].id;
    const second = renderRating(ScaleComponent).radios()[0].id;
    expect(first).not.toBe('');
    expect(second).not.toBe(first);
  });
});
