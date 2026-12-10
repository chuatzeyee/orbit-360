import type { SurveyId, SurveyImage } from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import {
  allSaid,
  control,
  found,
  letDialogsOpen,
  render,
  said,
  settle,
  type,
} from '../testing/render.testing';
import { SURVEY } from '../testing/survey.testing';
import { PictureEditorComponent } from './picture-editor.component';
import { SurveyImagesStore } from './survey-images.store';
import {
  A_SECTION,
  aPicture,
  aPicturesApi,
  answerWith,
  refuseWith,
} from './survey-images.testing';

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const aPng = (name = 'team-photo.png') =>
  new File([PNG_BYTES], name, { type: 'image/png' });

function draw(
  stored: readonly SurveyImage[] = [aPicture(1), aPicture(2)],
  inputs: { surveyId?: SurveyId | null; itemId?: string | null } = {},
) {
  letDialogsOpen();
  const pictures = aPicturesApi(stored);
  const fixture = render(
    PictureEditorComponent,
    {
      surveyId: SURVEY,
      kind: 'SECTION',
      itemId: A_SECTION.id,
      item: 'section 1, Collaboration',
      ...inputs,
    },
    [SurveyImagesStore, pictures.provider],
  );
  const root = fixture.nativeElement as HTMLElement;
  const redraw = () => settle(fixture);
  return { ...pictures, fixture, root, redraw };
}

/** Chooses a file in a file field, as the browser's picker does. */
function choose(field: HTMLInputElement, file: File): void {
  Object.defineProperty(field, 'files', { value: [file], configurable: true });
  field.dispatchEvent(new Event('change'));
}

const announced = (root: HTMLElement) =>
  said(root.querySelector(':scope > [role="status"]'));

describe('PictureEditorComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('an item not saved yet says to save it first and offers no way to add a picture', () => {
    const { root, lists } = draw([], { itemId: undefined });

    expect(said(root.querySelector('app-callout'))).toBe(
      'Save the section first to add pictures.',
    );
    expect(root.querySelector('input[type="file"]')).toBeNull();
    expect(lists).toEqual([]);
  });

  it('a survey not yet created says the same, and reads nothing', () => {
    const { root, lists } = draw([], { surveyId: null });

    expect(root.querySelector('app-callout')).not.toBeNull();
    expect(lists).toEqual([]);
  });

  it('shows the item’s pictures in order, each a lazy thumbnail that keeps its shape, with its text', () => {
    const { root } = draw([
      aPicture(2),
      aPicture(1, { caption: 'The four quadrants' }),
    ]);
    const thumbs = Array.from(
      root.querySelectorAll<HTMLImageElement>('app-picture-row img'),
    );

    expect(thumbs.map((img) => img.alt)).toEqual(['Map 1', 'Map 2']);
    expect(thumbs[0].getAttribute('src')).toBe(aPicture(1).contentUrl);
    expect(thumbs[0].getAttribute('width')).toBe('640');
    expect(thumbs[0].getAttribute('height')).toBe('480');
    expect(thumbs[0].getAttribute('loading')).toBe('lazy');
    const caption = found<HTMLInputElement>(
      root,
      'app-picture-row input[type="text"]',
    );
    expect(caption.value).toBe('The four quadrants');
    expect(allSaid(root, 'app-picture-row .field-hint')[0]).toBe(
      'Required. 5 of 300 characters.',
    );
  });

  it('the "Add picture" control is a native file field for the four types, named for its item', () => {
    const { root } = draw([]);
    const picker = found<HTMLInputElement>(root, 'input.picker');

    expect(picker.type).toBe('file');
    expect(picker.accept).toBe('image/png,image/jpeg,image/gif,image/webp');
    expect(picker.getAttribute('aria-label')).toBe(
      'Add picture to section 1, Collaboration',
    );
    expect(picker.closest('label')?.classList).toContain('secondary');
  });

  it('asks for alternative text with a preview, then sends the file in base64', async () => {
    const { root, adds, redraw } = draw([aPicture(1)]);
    choose(found(root, 'input.picker'), aPng());
    await vi.waitFor(async () => {
      await redraw();
      expect(root.querySelector('.new img')).not.toBeNull();
    });

    expect(found<HTMLImageElement>(root, '.new img').getAttribute('src')).toBe(
      'data:image/png;base64,iVBORw0KGgo=',
    );
    expect(document.activeElement).toBe(found(root, 'textarea.new-alt'));
    control(root, 'Add picture').click();
    await redraw();
    expect(said(root.querySelector('.new .field-error'))).toBe(
      'Describe the picture for people who cannot see it.',
    );
    expect(adds).toEqual([]);

    type(found(root, 'textarea.new-alt'), 'Collaboration map');
    await redraw();
    control(root, 'Add picture').click();
    expect(adds[0].request).toEqual({
      target: A_SECTION,
      altText: 'Collaboration map',
      caption: null,
      file: { contentType: 'image/png', data: 'iVBORw0KGgo=' },
    });
    answerWith(
      adds[0],
      aPicture(7, { altText: 'Collaboration map', position: 2 }),
    );
    await redraw();

    expect(
      Array.from(
        root.querySelectorAll<HTMLImageElement>('app-picture-row img'),
        (img) => img.alt,
      ),
    ).toEqual(['Map 1', 'Collaboration map']);
    expect(root.querySelector('.new')).toBeNull();
    expect(announced(root)).toBe('Picture added.');
    expect(document.activeElement).toBe(
      found(root, `textarea[data-picture="${aPicture(7).id}"]`),
    );
  });

  it('refuses an SVG before sending anything, saying what will do', async () => {
    const { root, adds, redraw } = draw([]);
    choose(
      found(root, 'input.picker'),
      new File(['<svg/>'], 'map.svg', { type: 'image/svg+xml' }),
    );
    await redraw();

    expect(allSaid(root, '[role="alert"] p')).toEqual([
      'This file is not a PNG, JPEG, GIF or WebP picture.',
      'Choose a picture of one of those types.',
    ]);
    expect(adds).toEqual([]);
  });

  it('says why the server refused a file, and keeps the chosen file and its text', async () => {
    const { root, adds, redraw } = draw([]);
    choose(found(root, 'input.picker'), aPng());
    await vi.waitFor(async () => {
      await redraw();
      expect(root.querySelector('textarea.new-alt')).not.toBeNull();
    });
    type(found(root, 'textarea.new-alt'), 'Map');
    await redraw();
    control(root, 'Add picture').click();
    refuseWith(
      adds[0],
      new ApiFailure(
        422,
        'SURVEY_IMAGE_NOT_ACCEPTED',
        'x',
        { reason: 'TOO_MANY' },
        null,
      ),
    );
    await redraw();

    expect(allSaid(root, '[role="alert"] p')).toEqual([
      'This item already has 30 pictures.',
      'Remove one before adding another.',
    ]);
    expect(found<HTMLTextAreaElement>(root, 'textarea.new-alt').value).toBe(
      'Map',
    );
  });

  it('"Cancel" puts the chosen file aside and focus back on "Add picture"', async () => {
    const { root, redraw } = draw([]);
    choose(found(root, 'input.picker'), aPng());
    await vi.waitFor(async () => {
      await redraw();
      expect(root.querySelector('.new')).not.toBeNull();
    });
    control(root, 'Cancel').click();
    await redraw();

    expect(root.querySelector('.new')).toBeNull();
    expect(document.activeElement).toBe(found(root, 'input.picker'));
  });

  it('"Save text" appears once the text changes and sends it through the route', async () => {
    const { root, changes, redraw } = draw([aPicture(1)]);
    expect(allSaid(root, 'button')).not.toContain('Save text');

    type(found(root, 'textarea[data-picture]'), 'A clearer description');
    type(found(root, 'app-picture-row input[type="text"]'), 'Figure 1');
    await redraw();
    control(root, 'Save text').click();

    expect(changes[0].request).toEqual({
      imageId: aPicture(1).id,
      altText: 'A clearer description',
      caption: 'Figure 1',
      file: null,
    });
    answerWith(
      changes[0],
      aPicture(1, { altText: 'A clearer description', caption: 'Figure 1' }),
    );
    await redraw();
    expect(allSaid(root, 'button')).not.toContain('Save text');
    expect(announced(root)).toBe('Text saved.');
  });

  it('"Replace" sends the new file at once with the text as stored', async () => {
    const { root, changes, redraw } = draw([aPicture(1)]);
    const replace = found<HTMLInputElement>(
      root,
      'app-picture-row input[type="file"]',
    );
    expect(replace.getAttribute('aria-label')).toBe(
      'Replace picture 1 of section 1, Collaboration',
    );

    choose(replace, aPng('new-map.png'));
    await vi.waitFor(() => expect(changes).toHaveLength(1));

    expect(changes[0].request).toEqual({
      imageId: aPicture(1).id,
      altText: 'Map 1',
      caption: null,
      file: { contentType: 'image/png', data: 'iVBORw0KGgo=' },
    });
    answerWith(
      changes[0],
      aPicture(1, {
        revision: 2,
        contentUrl: '/api/v1/survey-images/x/content?revision=2',
      }),
    );
    await redraw();
    expect(
      found<HTMLImageElement>(root, 'app-picture-row img').getAttribute('src'),
    ).toBe('/api/v1/survey-images/x/content?revision=2');
    await vi.waitFor(async () => {
      await redraw();
      expect(announced(root)).toBe('Picture replaced.');
    });
  });

  it('"Move down" sends the item’s pictures in their new order', async () => {
    const { root, orders, redraw } = draw([aPicture(1), aPicture(2)]);
    found(root, 'app-picture-row [aria-label^="Move down"]').click();

    expect(orders[0].request.imageIds).toEqual([
      aPicture(2).id,
      aPicture(1).id,
    ]);
    answerWith(orders[0], {
      items: [aPicture(2, { position: 1 }), aPicture(1, { position: 2 })],
    });
    await redraw();
    expect(
      Array.from(
        root.querySelectorAll<HTMLImageElement>('app-picture-row img'),
        (img) => img.alt,
      ),
    ).toEqual(['Map 2', 'Map 1']);
  });

  it('"Remove" asks first, then removes the picture and moves focus to the one in its place', async () => {
    const { root, removals, redraw } = draw([aPicture(1), aPicture(2)]);
    expect(root.querySelector('app-dialog')).toBeNull();

    found(
      root,
      '[aria-label="Remove picture 1 of section 1, Collaboration"]',
    ).click();
    await redraw();
    expect(said(root.querySelector('app-dialog h2'))).toBe(
      'Remove this picture?',
    );
    expect(removals).toEqual([]);

    control(root, 'Remove picture').click();
    expect(removals[0].request).toBe(aPicture(1).id);
    answerWith(removals[0], undefined);
    await redraw();

    expect(
      Array.from(
        root.querySelectorAll<HTMLImageElement>('app-picture-row img'),
        (img) => img.alt,
      ),
    ).toEqual(['Map 2']);
    expect(announced(root)).toBe('Picture removed.');
    expect(document.activeElement).toBe(
      found(root, `textarea[data-picture="${aPicture(2).id}"]`),
    );
  });

  it('a removal refused keeps the dialog open and says why inside it', async () => {
    const { root, removals, redraw } = draw([aPicture(1)]);
    found(root, '[aria-label^="Remove picture 1"]').click();
    await redraw();
    control(root, 'Remove picture').click();
    refuseWith(
      removals[0],
      new ApiFailure(404, 'NOT_FOUND', 'x', undefined, null),
    );
    await redraw();

    expect(allSaid(root, 'app-dialog [role="alert"] p')).toEqual([
      'This picture no longer exists.',
      'The pictures have been loaded again.',
    ]);
  });
});
