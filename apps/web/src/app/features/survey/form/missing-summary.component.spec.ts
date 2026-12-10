import type { FieldError } from '../../../shared/ui';
import { found, render, said } from '../testing/render';
import { MissingSummaryComponent } from './missing-summary.component';

const ERRORS: readonly FieldError[] = [
  { fieldId: 'question-1', message: 'Working with others: question 2, Demanding project' },
  { fieldId: 'question-2', message: 'In your words: question 6, One thing' },
];

function draw(errors: readonly FieldError[] = ERRORS) {
  const fixture = render(MissingSummaryComponent, {
    heading: 'Two required answers are still missing.',
    errors,
  });
  const followed: string[] = [];
  fixture.componentInstance.go.subscribe((fieldId) => followed.push(fieldId));
  return { fixture, root: fixture.nativeElement as HTMLElement, followed };
}

describe('MissingSummaryComponent: the summary of missing answers', () => {
  it('names each missing answer under its section, with a link to each, and takes keyboard focus', () => {
    const { root } = draw();

    const title = found(root, '.alert-title');
    expect(said(title)).toBe('Two required answers are still missing.');
    expect(document.activeElement).toBe(title);
    expect(Array.from(root.querySelectorAll('a'), said)).toEqual([
      'Working with others: question 2, Demanding project',
      'In your words: question 6, One thing',
    ]);
    expect(found(root, 'app-error-summary').getAttribute('role')).toBe('alert');
  });

  it('a link tells the form which question to move focus to, in whichever section it is', () => {
    const { root, followed } = draw();

    root.querySelectorAll('a')[1].click();

    expect(followed).toEqual(['question-2']);
  });

  it('draws nothing while nothing is missing', () => {
    const { root } = draw([]);

    expect(said(root)).toBe('');
  });
});
