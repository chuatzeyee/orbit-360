import type { SurveyDetail } from '@orbit360/contract';
import { allSaid, control, render, said } from '../testing/render.testing';
import { aStoreSetUp } from '../testing/store.testing';
import { SURVEY, aPublishedDetail } from '../testing/survey.testing';
import { aPicture, aPicturesApi } from '../images/survey-images.testing';
import { SurveyReadOnlyPage } from './survey-read-only.page';

/** What a picture editor does not hold: the only controls of this page that change anything are its pictures'. */
const outsidePictures = <T extends Element>(elements: ArrayLike<T>): T[] =>
  Array.from(elements).filter((element) => !element.closest('app-picture-editor'));

function draw(detail: SurveyDetail = aPublishedDetail(), pictures = aPicturesApi()) {
  vi.useFakeTimers({
    now: new Date('2026-11-27T05:00:00.000Z'),
    toFake: ['Date'],
  });
  const setUp = aStoreSetUp();
  const fixture = render(SurveyReadOnlyPage, {}, [...setUp.providers, pictures.provider], () =>
    setUp.opened(detail),
  );
  return { ...setUp, fixture, root: fixture.nativeElement as HTMLElement };
}

describe('SurveyReadOnlyPage: a survey that has no draft to edit', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('opens with the survey’s title, its state as a shape and a word, and its latest version', () => {
    const { root } = draw();

    expect(said(root.querySelector('h1'))).toBe('Year-end 360 survey');
    expect(said(root.querySelector('app-status'))).toBe('Published');
    expect(root.querySelector('app-status svg')).not.toBeNull();
    expect(root.querySelector('.lede')).toBeNull();
    expect(said(root.querySelector('.pill'))).toBe('Version 1');
    expect(said(root.querySelector('.tl'))).toContain('Last changed by Priya Norwood');
  });

  it('shows all of its content: a card for each section, a compact row for each question', () => {
    const { root } = draw();

    expect(allSaid(root, '.sec-card h2')).toEqual([
      'Working with others',
      'In your words',
    ]);
    expect(root.querySelectorAll('.sec-card .q-row')).toHaveLength(3);
    expect(root.querySelector('app-scale, app-stars, app-slider')).toBeNull();
    expect(said(root.querySelector('.about-survey'))).toBe(
      'What we ask at the end of the year.',
    );
    expect(said(root.querySelector('.holds'))).toBe(
      '2 sections, 3 questions, one section at a time',
    );
  });

  it('holds nothing that edits or saves: no field that can be typed into, no stepper and no save control', () => {
    const { root, saves } = draw();
    const live = outsidePictures(
      root.querySelectorAll<HTMLInputElement>('input, textarea, select'),
    ).filter((field) => !field.disabled);

    expect(live).toEqual([]);
    expect(root.querySelector('app-stepper, app-save-status')).toBeNull();
    expect(outsidePictures(root.querySelectorAll('button'))).toEqual([]);
    expect(said(root)).not.toMatch(/Save draft|Publish survey|Continue to/);
    expect(saves).toEqual([]);
  });

  it('offers the way back to the list and the preview, and nothing the rule does not allow', () => {
    const { root } = draw();

    expect(allSaid(root, 'a')).toEqual(['Surveys', 'Preview survey']);
    expect(control(root, 'Surveys').getAttribute('href')).toBe(
      '/admin/surveys',
    );
    expect(control(root, 'Preview survey').getAttribute('href')).toBe(
      `/admin/surveys/${SURVEY}/preview?from=overview`,
    );
  });

  it('an archived survey is shown the same way, as Archived in plain words', () => {
    const { root } = draw(aPublishedDetail({ status: 'ARCHIVED' }));

    expect(said(root.querySelector('app-status'))).toBe('Archived');
    expect(root.querySelectorAll('.sec-card .q-row')).toHaveLength(3);
    expect(outsidePictures(root.querySelectorAll('button'))).toEqual([]);
  });

  it('each section and each question carries its pictures, changeable without a new draft', () => {
    const pictures = aPicturesApi([aPicture(1)]);
    const { root } = draw(aPublishedDetail(), pictures);

    expect(root.querySelectorAll('.sec-card > app-picture-editor')).toHaveLength(2);
    expect(root.querySelectorAll('.q-row app-picture-editor')).toHaveLength(3);
    expect(pictures.lists).toEqual([SURVEY]);
    const first = root.querySelector('.sec-card > app-picture-editor');
    expect(first?.querySelector('img')?.getAttribute('alt')).toBe('Map 1');
    expect(first?.querySelector('input.picker')?.getAttribute('aria-label')).toBe(
      'Add picture to section 1, Working with others',
    );
  });
});
