import { aClosedView, aDraftView, aHome } from './home.testing';
import type { NextAction } from './next-actions';
import { OtherStatesComponent } from './other-states.component';
import { render, said } from './render.testing';

const SURVEYS: readonly NextAction[] = [
  { page: 'SURVEYS', label: 'Go to surveys', link: ['/admin/surveys'] },
];

function draw(home = aHome(null), actions: readonly NextAction[] = []) {
  return render(OtherStatesComponent, { home, actions })
    .nativeElement as HTMLElement;
}

describe('OtherStatesComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('with no cycle and no version on offer, it asks for a survey to be published first', () => {
    expect(said(draw())).toBe(
      'Publish a survey before you create a cycle.',
    );
  });

  it('offers the way it is given, as a link that says where it goes', () => {
    const link = draw(aHome(null), SURVEYS).querySelector('a');

    expect(said(link)).toBe('Go to surveys');
    expect(link?.getAttribute('href')).toBe('/admin/surveys');
  });

  it('with a version on offer there is nothing to explain', () => {
    expect(said(draw(aHome(null, { surveyVersionOnOffer: true })))).toBe('');
  });

  it('a draft: its two dates, and that nobody can respond yet', () => {
    expect(said(draw(aHome(aDraftView())))).toBe(
      'Planned for 9 Nov 2026 to 4 Dec 2026. Reviewers can answer once it is activated.',
    );
  });

  it('a closed cycle: its two dates, and no result', () => {
    const root = draw(aHome(aClosedView()));

    expect(said(root)).toBe(
      'Ran from 1 Jun 2026 to 26 Jun 2026.',
    );
    expect(root.querySelector('table, .meter')).toBeNull();
  });

  it('an action that is not given is absent: no list, no heading and no unavailable control', () => {
    const root = draw(aHome(aDraftView()));

    expect(root.querySelector('ul, h2, a, button, [aria-disabled]')).toBeNull();
  });

  it('shows no table, meter or count that describes an active cycle', () => {
    for (const home of [
      aHome(null),
      aHome(aDraftView()),
      aHome(aClosedView()),
    ]) {
      expect(draw(home, SURVEYS).querySelector('table, .meter')).toBeNull();
    }
  });
});
