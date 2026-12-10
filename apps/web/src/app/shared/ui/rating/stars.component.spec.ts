import { bound, frequencyWords, renderRating } from './rating.testing';
import { StarsComponent } from './stars.component';

describe('rating shown as stars', () => {
  afterEach(() => document.body.replaceChildren());

  it('is one group of radio buttons whose name contains the question', () => {
    const { group, radios } = renderRating(StarsComponent, {
      label: 'Tansy Wynn Lowe. Listens to other views before settling on an approach.',
    });
    expect(group().getAttribute('aria-label')).toBe(
      'Tansy Wynn Lowe. Listens to other views before settling on an approach.',
    );
    expect(new Set(radios().map((radio) => radio.name)).size).toBe(1);
    expect(radios().every((radio) => group().contains(radio))).toBe(true);
  });

  it('shows five empty stars and "Not rated yet" until one is chosen', () => {
    const { radios, caption, captionIcon, host, emitted } = renderRating(StarsComponent);
    expect(radios()).toHaveLength(5);
    expect(radios().some((radio) => radio.checked)).toBe(false);
    expect(host.querySelectorAll('label svg use[href="#i-rating"]')).toHaveLength(5);
    expect(caption()).toBe('Not rated yet');
    expect(captionIcon()).toBeNull();
    expect(emitted).toEqual([]);
  });

  it('records the fourth star and states the choice in words', () => {
    const rating = renderRating(StarsComponent, { valueWords: frequencyWords });
    rating.choose(3);
    expect(rating.emitted).toEqual([4]);
    expect(rating.radios().map((radio) => radio.checked)).toEqual([false, false, false, true, false]);
    expect(rating.caption()).toBe('Often');
  });

  it('opens the caption with the reviewee on a multi-reviewee form', () => {
    const rating = renderRating(StarsComponent, {
      valueWords: frequencyWords,
      person: 'Tansy Wynn Lowe',
      value: 4,
    });
    expect(rating.caption()).toBe('Tansy Wynn Lowe: Often');
    expect(renderRating(StarsComponent, { person: 'Nurul Hartley' }).caption()).toBe(
      'Nurul Hartley: Not rated yet',
    );
  });

  it('says the value as a figure when the scale has no words', () => {
    expect(renderRating(StarsComponent, { value: 4 }).caption()).toBe(bound('4 of 5'));
  });

  it('names every star, in words where the scale has them', () => {
    const worded = renderRating(StarsComponent, { valueWords: frequencyWords });
    expect(worded.radios().map((radio) => radio.getAttribute('aria-label'))).toEqual([
      '1, Never',
      '2, Rarely',
      '3, Sometimes',
      '4, Often',
      '5, Always',
    ]);
    expect(renderRating(StarsComponent).radios()[2].getAttribute('aria-label')).toBe(bound('3 of 5'));
  });

  it('ties the caption to the group', () => {
    const { group, host } = renderRating(StarsComponent);
    const caption = host.querySelector(`#${group().getAttribute('aria-describedby')}`);
    expect(caption?.classList.contains('cap')).toBe(true);
  });

  it('gives each question a group of its own', () => {
    const first = renderRating(StarsComponent).radios()[0].name;
    const second = renderRating(StarsComponent).radios()[0].name;
    expect(first).not.toBe(second);
  });

  it('offers exactly the values of its own scale', () => {
    const { radios } = renderRating(StarsComponent, { min: 1, max: 7 });
    expect(radios().map((radio) => radio.value)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
  });

  it('shows no error until the screen says the answer is missing', () => {
    const { group, host, caption } = renderRating(StarsComponent);
    expect(group().hasAttribute('aria-invalid')).toBe(false);
    expect(host.classList.contains('missing')).toBe(false);
    expect(caption()).not.toContain('Answer needed');
  });

  it('says "Answer needed" with the alert icon, and reports the group invalid', () => {
    const { group, host, caption, captionIcon } = renderRating(StarsComponent, {
      invalid: true,
      person: 'Nurul Hartley',
    });
    expect(caption()).toBe('Nurul Hartley: Answer needed');
    expect(captionIcon()).toBe('#i-warning');
    expect(group().getAttribute('aria-invalid')).toBe('true');
    expect(host.classList.contains('missing')).toBe(true);
  });

  it('drops the error as soon as an answer is given', () => {
    const rating = renderRating(StarsComponent, { invalid: true });
    rating.choose(0);
    expect(rating.caption()).toBe(bound('1 of 5'));
    expect(rating.group().hasAttribute('aria-invalid')).toBe(false);
  });

  it('keeps its marks and leaves nothing that can be focused once submitted', () => {
    const { radios, host, caption } = renderRating(StarsComponent, {
      readonly: true,
      value: 3,
      valueWords: frequencyWords,
    });
    expect(radios().every((radio) => radio.disabled)).toBe(true);
    expect(radios()[2].checked).toBe(true);
    expect(host.classList.contains('readonly')).toBe(true);
    expect(caption()).toBe('Sometimes');
  });

  it.each([1, 2, 3, 4, 5])('takes reviewee colour %i for its marks', (who) => {
    expect(renderRating(StarsComponent, { who }).host.getAttribute('data-who')).toBe(String(who));
  });

  it('carries no reviewee colour on a form for one person', () => {
    expect(renderRating(StarsComponent).host.hasAttribute('data-who')).toBe(false);
  });

  it('the link of an error summary can reach it: its first choice carries the identifier of the field', () => {
    const { radios, host } = renderRating(StarsComponent, { fieldId: 'question-5', invalid: true });
    expect(radios().map((radio) => radio.id)).toEqual(['question-5', ...radios().slice(1).map(() => '')]);
    document.getElementById('question-5')?.focus();
    expect(document.activeElement).toBe(radios()[0]);
    // The identifier is on a control that takes focus, and nowhere else.
    expect(host.id).not.toBe('question-5');
    expect(document.querySelectorAll('[id="question-5"]')).toHaveLength(1);
  });

  it('once a value is chosen the identifier is on the chosen one, where Tab enters the group', () => {
    const { radios } = renderRating(StarsComponent, { fieldId: 'question-5', value: 3 });
    expect(radios().filter((radio) => radio.id).map((radio) => radio.value)).toEqual(['3']);
  });

  it('has an identifier of its own when the screen gives none', () => {
    const first = renderRating(StarsComponent).radios()[0].id;
    const second = renderRating(StarsComponent).radios()[0].id;
    expect(first).not.toBe('');
    expect(second).not.toBe(first);
  });
});
