import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AnswerCellComponent } from './answer-cell.component';
import { bound } from './rating.testing';

const QUESTION = 'Listens to other views before settling on an approach.';

function render(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(AnswerCellComponent);
  const all = {
    person: 'Tansy Wynn Lowe',
    who: 1,
    display: 'STARS',
    label: `Tansy Wynn Lowe: ${QUESTION}`,
    min: 1,
    max: 5,
    ...inputs,
  };
  for (const [key, value] of Object.entries(all)) {
    fixture.componentRef.setInput(key, value);
  }
  const emitted: (number | null)[] = [];
  fixture.componentInstance.value.subscribe((value) => emitted.push(value));
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const text = (selector: string) =>
    (host.querySelector(selector)?.textContent ?? '')
      .replace(/[ \n\t]+/g, ' ')
      .trim();
  return {
    fixture,
    host,
    emitted,
    text,
    radios: () =>
      Array.from(
        host.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
      ),
    /** The caption of the rating input, which the cell shows where reviewees are in columns. */
    caption: () => text('.rating .cap'),
    /** The cell's own line under the name, which it shows where reviewees are in rows. */
    said: () => text('.cell-said'),
  };
}

describe('the answer cell of the multi-reviewee form', () => {
  afterEach(() => document.body.replaceChildren());

  it('identifies its reviewee by full name in words, beside initials in the reviewee colour of their position', () => {
    const { host, text } = render({ person: 'Nurul Hartley', who: 3 });

    expect(host.classList).toContain('cell');
    expect(host.getAttribute('data-who')).toBe('3');
    expect(text('.cell-id')).toBe('NH Nurul Hartley');
    const avatar = host.querySelector('.cell-id app-avatar');
    expect(avatar?.getAttribute('aria-hidden')).toBe('true');
    expect(avatar?.getAttribute('data-who')).toBe('3');
  });

  it('holds one group of radio buttons named by the reviewee and the question', () => {
    const { host, radios } = render();
    const groups = host.querySelectorAll('[role="radiogroup"]');

    expect(groups).toHaveLength(1);
    expect(groups[0].getAttribute('aria-label')).toBe(
      `Tansy Wynn Lowe: ${QUESTION}`,
    );
    expect(radios()).toHaveLength(5);
    expect(new Set(radios().map((radio) => radio.name)).size).toBe(1);
  });

  it('says "Not rated yet" with the name until a value is chosen, then the name and the value', () => {
    const cell = render();
    expect(cell.caption()).toBe('Tansy Wynn Lowe: Not rated yet');
    expect(cell.said()).toBe('Not rated yet');

    cell.radios()[3].click();
    cell.fixture.detectChanges();

    expect(cell.emitted).toEqual([4]);
    expect(cell.caption()).toBe(`Tansy Wynn Lowe: ${bound('4 of 5')}`);
    expect(cell.said()).toBe(bound('4 of 5'));
  });

  it('says the words of a value where the scale has them', () => {
    const cell = render({
      value: 4,
      valueWords: (value: number) =>
        ['Never', 'Rarely', 'Sometimes', 'Often', 'Always'][value - 1],
    });

    expect(cell.caption()).toBe('Tansy Wynn Lowe: Often');
    expect(cell.said()).toBe('Often');
  });

  it('draws the control the question’s rating display asks for, on the question’s own scale', () => {
    const scale = render({ display: 'NUMERIC', max: 10 });
    expect(
      scale.host.querySelector('app-scale .scale')?.getAttribute('data-n'),
    ).toBe('10');
    expect(scale.radios()).toHaveLength(10);

    const slider = render({
      display: 'SLIDER',
      min: 0,
      max: 100,
      minLabel: 'Never',
      maxLabel: 'Always',
    });
    const range = slider.host.querySelector<HTMLInputElement>(
      'input[type="range"]',
    );
    expect(range?.min).toBe('0');
    expect(range?.max).toBe('100');
    expect(range?.getAttribute('aria-label')).toBe(`Tansy Wynn Lowe: ${QUESTION}`);
    expect(slider.text('.slider-ends')).toBe('NeverAlways');
    expect(slider.caption()).toBe('Tansy Wynn Lowe: Not rated yet');
  });

  it('marks a missing answer with an icon and the words "Answer needed", in both of its lines', () => {
    const cell = render({ invalid: true });

    expect(cell.host.classList).toContain('missing');
    expect(cell.caption()).toBe('Tansy Wynn Lowe: Answer needed');
    expect(cell.said()).toBe('Answer needed');
    expect(
      cell.host.querySelector('.cell-said svg use')?.getAttribute('href'),
    ).toBe('#i-warning');
    expect(
      cell.host
        .querySelector('[role="radiogroup"]')
        ?.getAttribute('aria-invalid'),
    ).toBe('true');
  });

  it('is not marked once it holds a value, whatever the screen passes', () => {
    const cell = render({ invalid: true, value: 2 });

    expect(cell.host.classList).not.toContain('missing');
    expect(cell.said()).toBe(bound('2 of 5'));
    expect(cell.host.querySelector('.cell-said svg')).toBeNull();
  });

  it('read-only keeps the value and lets nothing be changed', () => {
    const cell = render({ value: 4, readonly: true });

    expect(cell.radios().every((radio) => radio.disabled)).toBe(true);
    expect(cell.radios()[3].checked).toBe(true);
  });

  it('gives the control that takes focus the identifier the screen names', () => {
    const cell = render({ fieldId: 'answer-a-q', value: 3 });

    expect(cell.host.querySelector('#answer-a-q')).toBe(cell.radios()[2]);
  });

  it('holds a control of the screen’s own where the question is not a rating, with the name still in words', () => {
    @Component({
      imports: [AnswerCellComponent],
      template: `
        <app-answer-cell person="Lise Jo Hurst" [who]="4" [caption]="caption()">
          <fieldset><legend>Options</legend></fieldset>
        </app-answer-cell>
      `,
    })
    class Host {
      readonly caption = signal('Nothing chosen yet');
    }
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const cell = (fixture.nativeElement as HTMLElement).querySelector(
      'app-answer-cell',
    );

    expect(cell?.classList).not.toContain('cell-rating');
    expect(cell?.querySelector('.cell-id')?.textContent).toContain(
      'Lise Jo Hurst',
    );
    expect(cell?.querySelector('fieldset')).not.toBeNull();
    expect(cell?.querySelector('[role="radiogroup"]')).toBeNull();
    expect(cell?.querySelector('.cell-said')?.textContent?.trim()).toBe(
      'Nothing chosen yet',
    );

    fixture.componentInstance.caption.set('');
    fixture.detectChanges();
    expect(cell?.querySelector('.cell-said')).toBeNull();
  });

  it('no rule of the cell cuts a name short', () => {
    const styles = (
      AnswerCellComponent as unknown as { ɵcmp: { styles: string[] } }
    ).ɵcmp.styles.join('\n');

    expect(styles).toContain('.cell');
    expect(styles).not.toMatch(/text-overflow|ellipsis|line-clamp/);
  });
});
