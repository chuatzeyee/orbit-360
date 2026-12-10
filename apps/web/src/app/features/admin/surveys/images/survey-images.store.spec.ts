import { TestBed } from '@angular/core/testing';
import type { QuestionId, SurveyImageTarget } from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../../core/api/api-failure';
import { SURVEY, anId } from '../testing/survey.testing';
import { SurveyImagesStore } from './survey-images.store';
import {
  A_SECTION,
  aPicture,
  aPicturesApi,
  answerWith,
  refuseWith,
} from './survey-images.testing';

const A_QUESTION: SurveyImageTarget = {
  kind: 'QUESTION',
  id: anId<QuestionId>(101),
};
const file = { contentType: 'image/png' as const, data: 'iVBORw0KGgo=' };

function setUp(
  stored = [
    aPicture(2),
    aPicture(1),
    aPicture(3, { target: A_QUESTION, position: 1 }),
  ],
) {
  const pictures = aPicturesApi(stored);
  TestBed.configureTestingModule({
    providers: [SurveyImagesStore, pictures.provider],
  });
  const store = TestBed.inject(SurveyImagesStore);
  store.open(SURVEY);
  return { ...pictures, store };
}

const altTexts = (store: SurveyImagesStore, target = A_SECTION) =>
  store.imagesOf(target).map(({ altText }) => altText);

describe('SurveyImagesStore', () => {
  it('reads the survey’s pictures once, and gives each item its own in order', () => {
    const { store, lists } = setUp();
    store.open(SURVEY);

    expect(lists).toEqual([SURVEY]);
    expect(store.loadState()).toBe('READY');
    expect(altTexts(store)).toEqual(['Map 1', 'Map 2']);
    expect(altTexts(store, A_QUESTION)).toEqual(['Map 3']);
  });

  it('adds a picture last among its item’s, trimming its text and sending a blank caption as none', async () => {
    const { store, adds } = setUp();
    const adding = store.add(
      A_SECTION,
      { altText: ' Collaboration map ', caption: '  ' },
      file,
    );

    expect(adds[0].request).toEqual({
      target: A_SECTION,
      altText: 'Collaboration map',
      caption: null,
      file,
    });
    answerWith(
      adds[0],
      aPicture(4, { altText: 'Collaboration map', position: 3 }),
    );
    await expect(adding).resolves.toMatchObject({ ok: true });
    expect(altTexts(store)).toEqual(['Map 1', 'Map 2', 'Collaboration map']);
  });

  it('changes a picture’s text and keeps the answer in its place', async () => {
    const { store, changes } = setUp();
    const changing = store.change(aPicture(1), {
      altText: 'New words',
      caption: 'A caption',
    });

    expect(changes[0].request).toMatchObject({
      altText: 'New words',
      caption: 'A caption',
      file: null,
    });
    answerWith(changes[0], aPicture(1, { altText: 'New words' }));
    await changing;
    expect(altTexts(store)).toEqual(['New words', 'Map 2']);
  });

  it('removes a picture and closes up the others of its item', async () => {
    const { store, removals } = setUp([aPicture(1), aPicture(2), aPicture(3)]);
    const removing = store.remove(aPicture(1));

    answerWith(removals[0], undefined);
    await expect(removing).resolves.toEqual({ ok: true, value: undefined });
    expect(store.imagesOf(A_SECTION).map(({ position }) => position)).toEqual([
      1, 2,
    ]);
  });

  it('moves a picture by swapping it with its neighbour, and keeps the server’s order', async () => {
    const { store, orders } = setUp([aPicture(1), aPicture(2), aPicture(3)]);
    const moving = store.move(aPicture(3), -1);

    expect(orders[0].request).toEqual({
      target: A_SECTION,
      imageIds: [aPicture(1).id, aPicture(3).id, aPicture(2).id],
    });
    answerWith(orders[0], {
      items: [
        aPicture(1),
        aPicture(3, { position: 2 }),
        aPicture(2, { position: 3 }),
      ],
    });
    await moving;
    expect(altTexts(store)).toEqual(['Map 1', 'Map 3', 'Map 2']);
  });

  it('sends nothing for a move past either end', async () => {
    const { store, orders } = setUp([aPicture(1), aPicture(2)]);

    await store.move(aPicture(1), -1);
    await store.move(aPicture(2), 1);

    expect(orders).toEqual([]);
  });

  it('says why a file was refused, in the interface’s own words', async () => {
    const { store, adds } = setUp();
    const adding = store.add(A_SECTION, { altText: 'Map', caption: '' }, file);

    refuseWith(
      adds[0],
      new ApiFailure(
        422,
        'SURVEY_IMAGE_NOT_ACCEPTED',
        'x',
        { reason: 'TYPE_NOT_ACCEPTED' },
        'req-1',
      ),
    );

    await expect(adding).resolves.toEqual({
      ok: false,
      message: {
        title: 'This file is not a PNG, JPEG, GIF or WebP picture.',
        next: 'Choose a picture of one of those types.',
      },
    });
    expect(altTexts(store)).toEqual(['Map 1', 'Map 2']);
  });

  it('reads the pictures again after an order that was out of date', async () => {
    const { store, orders, lists } = setUp([aPicture(1), aPicture(2)]);
    const moving = store.move(aPicture(2), -1);

    refuseWith(
      orders[0],
      new ApiFailure(
        409,
        'SURVEY_IMAGE_ORDER_OUT_OF_DATE',
        'x',
        undefined,
        null,
      ),
    );
    const outcome = await moving;

    expect(outcome.ok).toBe(false);
    expect(lists).toHaveLength(2);
  });

  it('says that Orbit 360 could not be reached when no answer came', async () => {
    const { store, removals } = setUp();
    const removing = store.remove(aPicture(1));

    refuseWith(removals[0], new NoAnswer());

    await expect(removing).resolves.toMatchObject({
      ok: false,
      message: {
        title: 'Orbit 360 could not be reached, so the picture was not saved.',
      },
    });
  });
});
