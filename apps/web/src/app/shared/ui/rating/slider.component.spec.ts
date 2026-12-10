import { bound, renderRating } from './rating.testing';
import { SliderComponent } from './slider.component';

describe('rating shown as a slider', () => {
  afterEach(() => document.body.replaceChildren());

  function render(inputs: Record<string, unknown> = {}) {
    const rating = renderRating(SliderComponent, { min: 1, max: 20, ...inputs });
    const range = rating.host.querySelector('input[type="range"]') as HTMLInputElement;
    const figure = () => rating.host.querySelector('.slider-figure')?.textContent?.trim();
    const key = (name: string) => {
      range.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
      rating.fixture.detectChanges();
    };
    const moveTo = (value: number) => {
      range.value = String(value);
      range.dispatchEvent(new Event('input', { bubbles: true }));
      rating.fixture.detectChanges();
    };
    // A press of a pointer, as the platform reports it: `button` 0 is the primary one.
    const pointer = (type: string, button = 0) => {
      range.dispatchEvent(new MouseEvent(type, { bubbles: true, button }));
      rating.fixture.detectChanges();
    };
    return { ...rating, range, figure, key, moveTo, pointer };
  }

  it('has no value, shows no figure and reads "Not rated yet" before any press', () => {
    const { emitted, figure, caption, host, range, fixture } = render();
    expect(fixture.componentInstance.value()).toBeNull();
    expect(emitted).toEqual([]);
    expect(figure()).toBe('');
    expect(caption()).toBe('Not rated yet');
    expect(host.classList.contains('unanswered')).toBe(true);
    expect(range.getAttribute('aria-valuetext')).toBe('Not rated yet');
  });

  it('records nothing when focus enters and leaves', () => {
    const { emitted, range, key, caption } = render();
    range.focus();
    key('Tab');
    range.blur();
    expect(emitted).toEqual([]);
    expect(caption()).toBe('Not rated yet');
  });

  it('records the lowest value on a first key press at the lowest end', () => {
    const { emitted, key, figure, caption, host } = render();
    key('ArrowLeft');
    expect(emitted).toEqual([1]);
    expect(figure()).toBe('1');
    expect(caption()).toBe(bound('1 of 20'));
    expect(host.classList.contains('unanswered')).toBe(false);
  });

  it.each(['ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'])(
    'records a value on a first press of %s',
    (name) => {
      const { emitted, key } = render();
      key(name);
      expect(emitted).toHaveLength(1);
    },
  );

  it('records the lowest value on a first pointer press at the lowest end', () => {
    const { emitted, pointer, figure } = render();
    pointer('pointerdown');
    expect(emitted).toEqual([]);
    pointer('pointerup');
    expect(emitted).toEqual([1]);
    expect(figure()).toBe('1');
  });

  it('a press that moves the thumb gives its value once, and not the old one first', () => {
    const { emitted, pointer, moveTo, figure } = render();
    pointer('pointerdown');
    moveTo(14);
    pointer('pointerup');
    expect(emitted).toEqual([14]);
    expect(figure()).toBe('14');
  });

  it('a touch that becomes a scroll leaves no answer behind', () => {
    const { emitted, pointer, moveTo, range, figure, caption, host, fixture } = render();
    pointer('pointerdown');
    // The browser moves the thumb to where the finger landed, then gives the touch to the page.
    moveTo(12);
    pointer('pointercancel');
    expect(fixture.componentInstance.value()).toBeNull();
    expect(emitted.at(-1)).toBeNull();
    expect(range.value).toBe('1');
    expect(figure()).toBe('');
    expect(caption()).toBe('Not rated yet');
    expect(host.classList.contains('unanswered')).toBe(true);
  });

  it('a touch that becomes a scroll puts back the answer that was there', () => {
    const { pointer, moveTo, range, figure, fixture } = render({ value: 5 });
    pointer('pointerdown');
    moveTo(12);
    pointer('pointercancel');
    expect(fixture.componentInstance.value()).toBe(5);
    expect(range.value).toBe('5');
    expect(figure()).toBe('5');
  });

  it('a press that began somewhere else and ends on the slider records nothing', () => {
    // The end of a drag across the page, as when a sentence is selected.
    const { emitted, pointer, caption } = render();
    pointer('pointerup');
    pointer('pointercancel');
    expect(emitted).toEqual([]);
    expect(caption()).toBe('Not rated yet');
  });

  it('a press that left the slider is over: a later release on the slider records nothing', () => {
    const { emitted, pointer, caption } = render();
    pointer('pointerdown');
    pointer('pointerleave');
    pointer('pointerup');
    expect(emitted).toEqual([]);
    expect(caption()).toBe('Not rated yet');
  });

  it.each([1, 2])('a press of another button of the pointer (%i) records nothing', (button) => {
    const { emitted, pointer, caption } = render();
    pointer('pointerdown', button);
    pointer('pointerup', button);
    expect(emitted).toEqual([]);
    expect(caption()).toBe('Not rated yet');
  });

  it('follows the thumb, and stands the figure beside the track', () => {
    const { emitted, moveTo, figure, range, caption } = render();
    moveTo(14);
    expect(emitted).toEqual([14]);
    expect(figure()).toBe('14');
    expect(caption()).toBe(bound('14 of 20'));
    expect(range.getAttribute('aria-valuetext')).toBe(bound('14 of 20'));
  });

  it('is named by its label, and offers the values of its own scale', () => {
    const { range } = render({ label: 'How confident are you in this rating?' });
    expect(range.getAttribute('aria-label')).toBe('How confident are you in this rating?');
    expect(range.min).toBe('1');
    expect(range.max).toBe('20');
  });

  it('says what the two ends mean, from the labels of the scale', () => {
    const { host } = render({ minLabel: 'Not at all', maxLabel: 'Completely' });
    expect(host.querySelector('.slider-ends')?.textContent).toContain('Not at all');
    expect(host.querySelector('.slider-ends')?.textContent).toContain('Completely');
    expect(render().host.querySelector('.slider-ends')).toBeNull();
  });

  it('says "Answer needed" with the alert icon, and reports itself invalid', () => {
    const { caption, captionIcon, range, host } = render({ invalid: true });
    expect(caption()).toBe('Answer needed');
    expect(captionIcon()).toBe('#i-warning');
    expect(range.getAttribute('aria-invalid')).toBe('true');
    expect(host.classList.contains('missing')).toBe(true);
  });

  it('keeps its value and cannot be focused or changed once submitted', () => {
    const { range, figure, emitted, pointer } = render({ readonly: true, value: 12 });
    expect(range.disabled).toBe(true);
    expect(figure()).toBe('12');
    pointer('pointerdown');
    pointer('pointerup');
    expect(emitted).toEqual([]);
  });

  it('takes the reviewee colour for its marks', () => {
    expect(render({ who: 2 }).host.getAttribute('data-who')).toBe('2');
  });

  it('the link of an error summary can reach it: the range carries the identifier of the field', () => {
    const { range } = render({ fieldId: 'question-9', invalid: true });
    expect(range.id).toBe('question-9');
    document.getElementById('question-9')?.focus();
    expect(document.activeElement).toBe(range);
    expect(render().range.id).not.toBe('');
  });
});
