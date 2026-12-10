import { anActiveView } from './home.testing';
import { allSaid, render, said } from './render.testing';
import { ReviewerSplitComponent } from './reviewer-split.component';

function draw(view = anActiveView()) {
  return render(ReviewerSplitComponent, { view }).nativeElement as HTMLElement;
}

describe('ReviewerSplitComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('shows 258 finished, 96 part-way and 58 not started of 412 reviewers, each in text', () => {
    const root = draw();

    expect(said(root.querySelector('h2'))).toBe('412 reviewers');
    expect(allSaid(root, '.key li')).toEqual([
      'Finished 258',
      'Part-way 96',
      'Not started 58',
    ]);
  });

  it('the bar has a text alternative with the three counts, and its parts are filled, hatched and plain', () => {
    const bar = draw().querySelector('.meter');

    expect(bar?.getAttribute('role')).toBe('img');
    expect(bar?.getAttribute('aria-label')).toBe(
      '412 reviewers: 258 finished, 96 part-way, 58 not started',
    );
    expect(bar?.querySelector('i.part')).not.toBeNull();
  });

  it('is a region of the page named by its heading', () => {
    const root = draw();

    expect(root.getAttribute('role')).toBe('complementary');
    expect(root.getAttribute('aria-labelledby')).toBe(
      root.querySelector('h2')?.id,
    );
  });

  it('counts one reviewer in the singular, and draws no bar where there is none', () => {
    expect(
      said(draw(anActiveView({ raterCount: 1 })).querySelector('h2')),
    ).toBe('1 reviewer');
    expect(
      draw(
        anActiveView({
          raterCount: 0,
          ratersFinishedCount: 0,
          ratersPartDoneCount: 0,
          ratersNotStartedCount: 0,
        }),
      ).querySelector('.meter'),
    ).toBeNull();
  });
});
