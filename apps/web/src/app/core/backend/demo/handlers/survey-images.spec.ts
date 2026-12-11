import type {
  SurveyDetail,
  SurveyImage,
  SurveyImageList,
} from '@orbit360/contract';
import * as sample from '@orbit360/engine/sample';
import { PEOPLE, harness, type Harness } from '../testing/harness';
import { raterPicturesOf } from './survey-images';

const SURVEY = sample.SAMPLE_SURVEY_ID;
const [SECTION] = sample.SAMPLE_QUESTIONNAIRE.sections;
const [QUESTION] = SECTION.questions;
const IMAGES = `/surveys/${SURVEY}/images`;
const NOTHING = '99999999-9999-4999-8999-999999999999';

const base64Of = (bytes: readonly number[]): string =>
  btoa(String.fromCharCode(...bytes));

/** The header of a PNG that is 3 pixels wide and 2 high. */
const PNG = base64Of([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44,
  0x52, 0, 0, 0, 3, 0, 0, 0, 2, 8, 6, 0, 0, 0,
]);
/** A GIF of 5 by 4. */
const GIF = base64Of([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 5, 0, 4, 0, 0, 0]);

const onSection = { kind: 'SECTION', id: SECTION.id } as const;
const onQuestion = { kind: 'QUESTION', id: QUESTION.id } as const;

const body = (part: object = {}) => ({
  target: onSection,
  altText: 'A team at a whiteboard',
  caption: null,
  file: { contentType: 'image/png', data: PNG },
  ...part,
});

const added = (demo: Harness, part: object = {}): SurveyImage =>
  demo.post<SurveyImage>(IMAGES, body(part)).data;

describe('the pictures of a questionnaire', () => {
  let issued = 0;
  const released: string[] = [];

  beforeEach(() => {
    issued = 0;
    released.length = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(
      () => `blob:demo/${(issued += 1)}`,
    );
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((address) => {
      released.push(address);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('are for administrators only', () => {
    expect(harness().get(IMAGES).status).toBe(401);
    expect(harness().as('kofi').get(IMAGES).error?.code).toBe('FORBIDDEN');
    expect(harness().as('kofi').post(IMAGES, body()).error?.code).toBe(
      'FORBIDDEN',
    );
  });

  it('adds a picture judged by its bytes, shown from a blob address of this page', () => {
    const demo = harness().as('priya');
    const { status, data } = demo.post<SurveyImage>(
      IMAGES,
      body({ altText: ' A team at a whiteboard ', caption: '  ' }),
    );
    expect(status).toBe(200);
    expect(data).toEqual({
      id: expect.any(String),
      surveyId: SURVEY,
      target: onSection,
      position: 1,
      altText: 'A team at a whiteboard',
      caption: null,
      contentType: 'image/png',
      byteSize: 29,
      width: 3,
      height: 2,
      revision: 1,
      contentUrl: 'blob:demo/1',
      updatedAt: expect.any(String),
      updatedBy: {
        id: PEOPLE.priya.id,
        displayName: PEOPLE.priya.displayName,
      },
    });
    expect(demo.get<SurveyImageList>(IMAGES).data.items).toEqual([data]);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'SURVEY_IMAGE_ADDED',
      entityType: 'SURVEY',
      entityId: SURVEY,
      facts: { imageId: data.id, targetKind: 'SECTION', position: 1 },
    });
  });

  it('keeps pictures out of the snapshot, and loses them when the demonstration is reset', () => {
    const demo = harness().as('priya');
    added(demo);
    expect(demo.backend.store.read().surveyImages).toEqual([]);
    expect(JSON.stringify(demo.backend.store.read())).not.toContain('blob:');
    demo.post('/demo/reset');
    expect(demo.as('priya').get<SurveyImageList>(IMAGES).data.items).toEqual(
      [],
    );
  });

  it('numbers the pictures of each item from 1, and lists them by item and position', () => {
    const demo = harness().as('priya');
    const first = added(demo);
    const onTheQuestion = added(demo, { target: onQuestion });
    const second = added(demo, {
      file: { contentType: 'image/gif', data: GIF },
    });
    expect([first.position, onTheQuestion.position, second.position]).toEqual([
      1, 1, 2,
    ]);
    expect(second).toMatchObject({ width: 5, height: 4 });
    expect(
      demo.get<SurveyImageList>(IMAGES).data.items.map(({ id }) => id),
    ).toEqual([onTheQuestion.id, first.id, second.id]);
    expect(
      raterPicturesOf(demo.backend.store.memory, SURVEY).map(({ id }) => id),
    ).toEqual([onTheQuestion.id, first.id, second.id]);
  });

  it.each([
    [{ contentType: 'image/jpeg', data: PNG }, 'TYPE_NOT_ACCEPTED'],
    [
      { contentType: 'image/png', data: btoa('<svg></svg>!') },
      'TYPE_NOT_ACCEPTED',
    ],
    [{ contentType: 'image/png', data: PNG.slice(0, 12) }, 'NOT_READABLE'],
  ])('refuses the file %o as %s', (file, reason) => {
    const { status, error } = harness()
      .as('priya')
      .post(IMAGES, body({ file }));
    expect(status).toBe(422);
    expect(error).toMatchObject({
      code: 'SURVEY_IMAGE_NOT_ACCEPTED',
      details: { reason },
    });
  });

  it('refuses a picture for an item the questionnaire does not have, and more than an item may hold', () => {
    const demo = harness().as('priya');
    expect(
      demo.post(IMAGES, body({ target: { kind: 'SECTION', id: NOTHING } }))
        .error?.code,
    ).toBe('SURVEY_IMAGE_ITEM_UNKNOWN');
    expect(
      demo.post(IMAGES, body({ target: { kind: 'QUESTION', id: SECTION.id } }))
        .status,
    ).toBe(422);
    expect(demo.post(`/surveys/${NOTHING}/images`, body()).error?.code).toBe(
      'NOT_FOUND',
    );
    for (let count = 0; count < 30; count += 1) {
      added(demo);
    }
    expect(demo.post(IMAGES, body()).error?.details).toEqual({
      reason: 'TOO_MANY',
    });
  });

  it('accepts a picture for an item of the draft', () => {
    const demo = harness().as('priya');
    const { id } = demo.post<SurveyDetail>('/surveys', { title: 'Pulse' }).data;
    const draft = demo.put<SurveyDetail>(`/surveys/${id}/draft`, {
      editCounter: 0,
      title: 'Pulse',
      description: null,
      displayMode: 'SEQUENTIAL',
      sections: [{ name: 'One', description: null, questions: [] }],
    }).data;
    const target = { kind: 'SECTION', id: draft.definition.sections[0].id };
    expect(demo.post(`/surveys/${id}/images`, body({ target })).status).toBe(
      200,
    );
    // The seeded questionnaire's section is not an item of this one.
    expect(demo.post(`/surveys/${id}/images`, body()).error?.code).toBe(
      'SURVEY_IMAGE_ITEM_UNKNOWN',
    );
  });

  it.each([
    [{ altText: '  ' }, 'altText'],
    [{ caption: 'x'.repeat(301) }, 'caption'],
    [{ target: { kind: 'PAGE', id: SECTION.id } }, 'target.kind'],
    [{ file: { contentType: 'image/svg+xml', data: PNG } }, 'file.contentType'],
    [
      {
        file: {
          contentType: 'image/png',
          data: `data:image/png;base64,${PNG}`,
        },
      },
      'file.data',
    ],
    [{ fileName: 'team.png' }, 'fileName'],
  ])('refuses the body with %o, naming the field', (part, field) => {
    const { status, error } = harness().as('priya').post(IMAGES, body(part));
    expect(status).toBe(400);
    expect(error?.details).toEqual({
      fields: [{ path: field, message: expect.any(String) }],
    });
  });

  it('changes the words alone, or the file with a new revision and a new address', () => {
    const demo = harness().as('priya');
    const picture = added(demo);
    const words = demo.put<SurveyImage>(`${IMAGES}/${picture.id}`, {
      altText: 'A team',
      caption: 'Planning day',
      file: null,
    });
    expect(words.data).toMatchObject({
      altText: 'A team',
      caption: 'Planning day',
      revision: 1,
      contentUrl: picture.contentUrl,
    });
    const replaced = demo
      .as('morgan')
      .put<SurveyImage>(`${IMAGES}/${picture.id}`, {
        altText: 'A team',
        caption: 'Planning day',
        file: { contentType: 'image/gif', data: GIF },
      });
    expect(replaced.data).toMatchObject({
      revision: 2,
      contentType: 'image/gif',
      width: 5,
      contentUrl: 'blob:demo/2',
      updatedBy: { id: PEOPLE.morgan.id },
    });
    expect(released).toEqual(['blob:demo/1']);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'SURVEY_IMAGE_CHANGED',
      facts: { revisionBefore: 1, revisionAfter: 2, altTextChanged: false },
    });
    expect(
      demo.put(`${IMAGES}/${NOTHING}`, {
        altText: 'A',
        caption: null,
        file: null,
      }).error?.code,
    ).toBe('NOT_FOUND');
  });

  it('puts the pictures of an item in the order named, where the order names them all', () => {
    const demo = harness().as('priya');
    const [a, b, c] = [added(demo), added(demo), added(demo)];
    const order = (imageIds: string[]) =>
      demo.put<SurveyImageList>(`${IMAGES}/order`, {
        target: onSection,
        imageIds,
      });
    const { data } = order([c.id, a.id, b.id]);
    expect(data.items.map(({ id, position }) => [id, position])).toEqual([
      [c.id, 1],
      [a.id, 2],
      [b.id, 3],
    ]);
    expect(demo.backend.store.read().auditEntries.at(-1)?.action).toBe(
      'SURVEY_IMAGES_REORDERED',
    );
    expect(order([a.id, b.id]).error?.code).toBe(
      'SURVEY_IMAGE_ORDER_OUT_OF_DATE',
    );
    expect(order([a.id, a.id, b.id]).status).toBe(409);
    expect(order([a.id, b.id, NOTHING]).status).toBe(409);
  });

  it('removes a picture, closes the gap and gives its address back', () => {
    const demo = harness().as('priya');
    const [a, b, c] = [added(demo), added(demo), added(demo)];
    const removed = demo.delete(`${IMAGES}/${b.id}`);
    expect(removed.status).toBe(200);
    expect(removed.data).toBeNull();
    expect(
      demo
        .get<SurveyImageList>(IMAGES)
        .data.items.map(({ id, position }) => [id, position]),
    ).toEqual([
      [a.id, 1],
      [c.id, 2],
    ]);
    expect(released).toEqual([b.contentUrl]);
    expect(demo.delete(`${IMAGES}/${b.id}`).error?.code).toBe('NOT_FOUND');
  });

  it('answers the file itself to a caller that asks for the content', () => {
    const demo = harness().as('priya');
    const picture = added(demo);
    const answered = demo.backend.answer({
      method: 'GET',
      path: `/survey-images/${picture.id}/content`,
      query: new Map([['revision', ['1']]]),
      body: null,
    });
    expect(answered.status).toBe(200);
    expect(answered.body).toBeInstanceOf(Blob);
    expect((answered.body as Blob).type).toBe('image/png');
    expect(demo.get(`/survey-images/${NOTHING}/content`).status).toBe(404);
  });
});
