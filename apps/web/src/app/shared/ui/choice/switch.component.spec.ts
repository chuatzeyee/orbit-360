import { TestBed } from '@angular/core/testing';
import { SwitchComponent } from './switch.component';

describe('switch', () => {
  function render(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(SwitchComponent);
    fixture.componentRef.setInput('label', 'Show my name to reviewers');
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    const emitted: boolean[] = [];
    fixture.componentInstance.checked.subscribe((value) => emitted.push(value));
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const control = host.querySelector('button') as HTMLButtonElement;
    return { fixture, host, control, emitted };
  }

  it('is a switch that reports whether it is on', () => {
    const { control } = render();
    expect(control.getAttribute('role')).toBe('switch');
    expect(control.getAttribute('aria-checked')).toBe('false');
    expect(render({ checked: true }).control.getAttribute('aria-checked')).toBe('true');
  });

  it('is named by its visible label', () => {
    const { host, control } = render();
    const label = host.querySelector(`#${control.getAttribute('aria-labelledby')}`);
    expect(label?.textContent?.trim()).toBe('Show my name to reviewers');
  });

  it('changes when activated, and writes its state in words beside it', () => {
    const { fixture, host, control, emitted } = render();
    expect(host.querySelector('.switch-state')?.textContent?.trim()).toBe('Off');
    control.click();
    fixture.detectChanges();
    expect(control.getAttribute('aria-checked')).toBe('true');
    expect(host.querySelector('.switch-state')?.textContent?.trim()).toBe('On');
    expect(emitted).toEqual([true]);
  });

  it('is a native button, so Space and Enter activate it', () => {
    const { control } = render();
    expect(control.tagName).toBe('BUTTON');
    expect(control.getAttribute('type')).toBe('button');
  });

  it('a change emits one value and nothing else', () => {
    const { control, emitted } = render({ checked: true });
    control.click();
    expect(emitted).toEqual([false]);
  });

  it('does not change while disabled', () => {
    const { control, emitted } = render({ disabled: true });
    expect(control.disabled).toBe(true);
    control.click();
    expect(emitted).toEqual([]);
  });

  it('reports that it is busy while its change is being saved, and waits', () => {
    const { control, emitted } = render({ busy: true });
    expect(control.getAttribute('aria-busy')).toBe('true');
    control.click();
    expect(emitted).toEqual([]);
  });

  it('states an error in a sentence that is read with it', () => {
    const { host, control } = render({ error: 'The setting was not saved. Try again.' });
    const error = host.querySelector(`#${control.getAttribute('aria-describedby')}`);
    expect(error?.textContent?.trim()).toBe('The setting was not saved. Try again.');
    expect(render().control.hasAttribute('aria-describedby')).toBe(false);
  });
});
