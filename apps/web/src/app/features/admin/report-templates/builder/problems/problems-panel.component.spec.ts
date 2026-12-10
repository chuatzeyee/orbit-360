import { TestBed } from '@angular/core/testing';
import type { DefinitionProblem } from '@orbit360/contract';
import { loadedBuilder } from '../testing/builder.testing';
import { ProblemsPanelComponent } from './problems-panel.component';

function open() {
  const set = loadedBuilder();
  const fixture = TestBed.createComponent(ProblemsPanelComponent);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const bar = () => root.querySelector<HTMLButtonElement>('.bar');
  return { ...set, fixture, root, bar };
}

describe('ProblemsPanelComponent', () => {
  it('says there is nothing to put right in a design with no problem', () => {
    const { bar } = open();

    expect(bar()?.textContent).toContain('Nothing to put right');
    expect(bar()?.disabled).toBe(true);
  });

  it('counts the problems, lists them when opened, and goes to the one pressed', () => {
    const { store, fixture, root, bar } = open();
    const went: DefinitionProblem[] = [];
    fixture.componentInstance.goTo.subscribe((problem) => went.push(problem));

    store.rename('');
    fixture.detectChanges();
    expect(bar()?.textContent).toContain('1 problem to put right');
    expect(bar()?.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector<HTMLElement>('.list')?.hidden).toBe(true);

    bar()?.click();
    fixture.detectChanges();
    expect(bar()?.getAttribute('aria-expanded')).toBe('true');
    const problem = root.querySelector<HTMLButtonElement>('.problem');
    expect(problem?.textContent).toContain('Name');
    expect(problem?.textContent).toContain('Give the template a name.');

    problem?.click();
    expect(went).toEqual([
      { path: 'name', message: 'Give the template a name.' },
    ]);
  });
});
