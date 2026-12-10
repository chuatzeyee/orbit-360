import { TestBed } from '@angular/core/testing';
import { Step, StepperComponent } from './stepper.component';

const STEPS: readonly Step[] = [
  { id: 'details', name: 'Details', state: 'todo', note: 'Not finished' },
  { id: 'sections', name: 'Sections', state: 'done', note: '3 sections' },
  { id: 'questions', name: 'Questions', state: 'error', note: '2 questions need a title' },
  { id: 'review', name: 'Review', state: 'todo', note: 'Not started' },
];

describe('stepper', () => {
  function render(current = 'questions') {
    const fixture = TestBed.createComponent(StepperComponent);
    fixture.componentRef.setInput('label', 'Steps');
    fixture.componentRef.setInput('steps', STEPS);
    fixture.componentRef.setInput('current', current);
    const changes: string[] = [];
    fixture.componentInstance.stepChange.subscribe((id) => changes.push(id));
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const items = () => Array.from(host.querySelectorAll<HTMLElement>('ol > li'));
    return { fixture, host, items, changes, select: host.querySelector('select') as HTMLSelectElement };
  }

  it('is one numbered list in a named navigation region', () => {
    const { host, items } = render();
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Steps');
    expect(host.querySelectorAll('ol')).toHaveLength(1);
    expect(items()).toHaveLength(4);
  });

  it('gives each step its number, its name and its state in words', () => {
    const { items } = render();
    const read = (item: HTMLElement, part: string) => item.querySelector(part)?.textContent?.trim();
    expect(items().map((item) => read(item, '.n'))).toEqual(['1', '2', '3', '4']);
    expect(items().map((item) => read(item, '.step-name'))).toEqual(STEPS.map((s) => s.name));
    expect(items().map((item) => read(item, '.s'))).toEqual(STEPS.map((s) => s.note));
  });

  it('reports the current step, and only that one, as current', () => {
    const { items } = render('sections');
    expect(items().map((item) => item.querySelector('button')?.getAttribute('aria-current'))).toEqual([
      null,
      'step',
      null,
      null,
    ]);
  });

  it('marks a step done only when it is told so, whatever its position', () => {
    const { items } = render('review');
    const icons = items().map((item) => item.querySelector('svg use')?.getAttribute('href') ?? null);
    // The first step comes before the current one and is not done; the second is.
    expect(icons).toEqual([null, '#i-check', '#i-warning', null]);
    expect(items()[1].querySelector('.s')?.classList.contains('done')).toBe(true);
    expect(items()[0].querySelector('.s')?.classList.contains('done')).toBe(false);
    expect(items()[2].querySelector('.s')?.classList.contains('bad')).toBe(true);
  });

  it('asks for a step when it is pressed, and for nothing when it is the current one', () => {
    const { items, changes } = render('questions');
    items()[0].querySelector('button')?.click();
    items()[2].querySelector('button')?.click();
    expect(changes).toEqual(['details']);
  });

  it('has one select that names the current step and its position', () => {
    const { select } = render('sections');
    expect(select.getAttribute('aria-label')).toBe('Steps');
    expect(Array.from(select.options, (option) => option.textContent?.trim())).toEqual([
      '1 of 4: Details',
      '2 of 4: Sections',
      '3 of 4: Questions',
      '4 of 4: Review',
    ]);
    expect(select.selectedOptions[0].textContent?.trim()).toBe('2 of 4: Sections');
  });

  it('the select emits the same change as the list', () => {
    const { select, changes } = render('sections');
    select.value = 'review';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(changes).toEqual(['review']);
  });

  it('the select goes on naming the current step while the screen has not moved', () => {
    // The screen refuses, because the step has errors, or waits for a save.
    const { select, changes, fixture } = render('sections');
    select.value = 'review';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(changes).toEqual(['review']);
    expect(select.selectedOptions[0].textContent?.trim()).toBe('2 of 4: Sections');
  });

  it('the select names the new step once the screen has moved', () => {
    const { select, fixture } = render('sections');
    select.value = 'review';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.componentRef.setInput('current', 'review');
    fixture.detectChanges();
    expect(select.selectedOptions[0].textContent?.trim()).toBe('4 of 4: Review');
    expect(select.selectedOptions).toHaveLength(1);
  });
});
