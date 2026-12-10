import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ErrorSummaryComponent, FieldError } from './error-summary.component';

@Component({
  imports: [ErrorSummaryComponent],
  template: `
    <input id="cycle-name" />
    <input id="end-date" />
    <app-error-summary heading="Two things need correcting before you continue." [errors]="errors()" />
  `,
})
class HostComponent {
  readonly errors = signal<readonly FieldError[]>([]);
}

const TWO: readonly FieldError[] = [
  { fieldId: 'cycle-name', message: 'Enter a name for the cycle.' },
  { fieldId: 'end-date', message: 'Enter an end date on or after the start date.' },
];

describe('error summary', () => {
  async function render(errors: readonly FieldError[]) {
    const fixture = TestBed.createComponent(HostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    fixture.componentInstance.errors.set(errors);
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root, summary: root.querySelector('app-error-summary') as HTMLElement };
  }

  afterEach(() => document.body.replaceChildren());

  it('lists each error as a link', async () => {
    const { summary } = await render(TWO);
    const links = Array.from(summary.querySelectorAll('a'));
    expect(links.map((link) => link.textContent?.trim())).toEqual(TWO.map((e) => e.message));
    expect(links.map((link) => link.getAttribute('href')?.split('#')[1])).toEqual([
      'cycle-name',
      'end-date',
    ]);
  });

  it('is an alert, with an icon that is not announced', async () => {
    const { summary } = await render(TWO);
    expect(summary.getAttribute('role')).toBe('alert');
    expect(summary.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('gives its title focus when it appears', async () => {
    const { summary } = await render(TWO);
    const title = summary.querySelector('.alert-title') as HTMLElement;
    expect(title.textContent?.trim()).toBe('Two things need correcting before you continue.');
    expect(document.activeElement).toBe(title);
  });

  it('moves focus to a field when its link is activated, and goes nowhere else', async () => {
    const { root, summary } = await render(TWO);
    const link = summary.querySelectorAll('a')[1];
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    expect(document.activeElement).toBe(root.querySelector('#end-date'));
    expect(click.defaultPrevented).toBe(true);
  });

  it('leaves focus where it is when the last error is put right and the list empties', async () => {
    const { fixture, root } = await render(TWO);
    const field = root.querySelector('#cycle-name') as HTMLInputElement;
    field.focus();

    fixture.componentInstance.errors.set([]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement).toBe(field);
  });

  it('draws nothing, and takes no focus, while there are no errors', async () => {
    const { summary } = await render([]);
    expect(summary.querySelector('.alert-title')).toBeNull();
    expect(summary.classList.contains('alert')).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });
});
