import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FieldControlDirective } from './field-control.directive';
import { FieldComponent } from './field.component';

@Component({
  imports: [FieldComponent, FieldControlDirective],
  template: `
    <app-field
      label="Cycle name"
      [hint]="hint()"
      [error]="error()"
      [required]="required()"
      [checking]="checking()"
    >
      <input appFieldControl type="text" />
    </app-field>
    <app-field label="Your comment about Tansy Wynn Lowe" [wordCountOf]="comment()">
      <textarea appFieldControl></textarea>
    </app-field>
    <app-field label="Survey version">
      <select appFieldControl>
        <option>Version 2</option>
      </select>
    </app-field>
  `,
})
class HostComponent {
  readonly hint = signal('');
  readonly error = signal('');
  readonly required = signal(false);
  readonly checking = signal(false);
  readonly comment = signal('');
}

describe('field', () => {
  function render(set: (host: HostComponent) => void = () => undefined) {
    const fixture = TestBed.createComponent(HostComponent);
    set(fixture.componentInstance);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const fields = Array.from(root.querySelectorAll<HTMLElement>('app-field'));
    const described = (control: Element) =>
      (control.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .filter(Boolean)
        .map((id) => root.querySelector(`#${id}`)?.textContent?.trim());
    return {
      fixture,
      root,
      fields,
      described,
      input: root.querySelector('input') as HTMLInputElement,
      textarea: root.querySelector('textarea') as HTMLTextAreaElement,
      select: root.querySelector('select') as HTMLSelectElement,
    };
  }

  it('ties a visible label to each of the three native controls', () => {
    const { root, input, textarea, select } = render();
    for (const control of [input, textarea, select]) {
      expect(control.id).toMatch(/^field-[0-9]+$/);
      expect(root.querySelector(`label[for="${control.id}"]`)).not.toBeNull();
    }
    expect(root.querySelector(`label[for="${input.id}"]`)?.textContent?.trim()).toBe('Cycle name');
    expect(new Set([input.id, textarea.id, select.id]).size).toBe(3);
  });

  it('shows no error, and marks nothing invalid, until the screen passes one', () => {
    const { input, fields } = render();
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(fields[0].querySelector('.field-error')).toBeNull();
    expect(fields[0].classList.contains('invalid')).toBe(false);
  });

  it('states an error in a sentence beneath the field, read with it, and marks it invalid', () => {
    const { input, fields, described } = render((host) =>
      host.error.set('Enter an end date on or after the start date.'),
    );
    const error = fields[0].querySelector('.field-error');
    expect(error?.textContent?.trim()).toBe('Enter an end date on or after the start date.');
    expect(error?.querySelector('svg use')?.getAttribute('href')).toBe('#i-warning');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(described(input)).toContain('Enter an end date on or after the start date.');
    expect(fields[0].classList.contains('invalid')).toBe(true);
  });

  it('ties a hint to its control', () => {
    const { input, described } = render((host) => host.hint.set('Shown to every reviewer.'));
    expect(described(input)).toEqual(['Shown to every reviewer.']);
  });

  it('says that a field is required in words, and reports it', () => {
    const { input, fields, described } = render((host) => {
      host.required.set(true);
      host.hint.set('Shown to every reviewer.');
    });
    expect(input.getAttribute('aria-required')).toBe('true');
    expect(described(input)).toEqual(['Required. Shown to every reviewer.']);
    expect(fields[0].textContent).not.toContain('*');
    expect(render().input.hasAttribute('aria-required')).toBe(false);
  });

  it('reads the error and the hint together with the field', () => {
    const { input, described } = render((host) => {
      host.required.set(true);
      host.error.set('Enter a name for the cycle.');
    });
    expect(described(input)).toEqual(['Enter a name for the cycle.', 'Required.']);
  });

  it('reports a field that is being checked as busy', () => {
    const { input, fields } = render((host) => host.checking.set(true));
    expect(input.getAttribute('aria-busy')).toBe('true');
    expect(fields[0].querySelector('.input-wrap')?.classList.contains('checking')).toBe(true);
    expect(render().input.hasAttribute('aria-busy')).toBe(false);
  });

  it('counts the words written in a text area beneath it', () => {
    const empty = render();
    expect(empty.fields[1].querySelector('.field-count')?.textContent?.trim()).toBe(
      'Nothing written yet',
    );
    expect(empty.fields[0].querySelector('.field-count')).toBeNull();
    const written = render((host) => host.comment.set('Thorough and fair'));
    expect(written.fields[1].querySelector('.field-count')?.textContent?.trim()).toBe('3 words');
  });

  it('dresses each native control, and draws the chevron of a select', () => {
    const { input, textarea, select, fields } = render();
    for (const control of [input, textarea, select]) {
      expect(control.classList.contains('input')).toBe(true);
    }
    expect(fields[2].querySelector('svg use')?.getAttribute('href')).toBe('#i-chevron-down');
    expect(fields[0].querySelector('svg')).toBeNull();
  });
});
