import { SURVEY_IMAGE_MAX_BYTES } from '@orbit360/contract';
import {
  base64Of,
  earlyRefusalOf,
  readPicture,
  takeFile,
} from './picture-files';
import { altTextProblem, captionProblem, countOf } from './picture-text';

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

describe('picture files', () => {
  it('lets a PNG, JPEG, GIF or WebP of 5 MB or less through the early check', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/gif', 'image/webp']) {
      expect(earlyRefusalOf(new File([PNG_BYTES], 'map', { type }))).toBeNull();
    }
  });

  it('refuses an SVG or any other type early, saying which types will do', () => {
    expect(
      earlyRefusalOf(
        new File(['<svg/>'], 'map.svg', { type: 'image/svg+xml' }),
      ),
    ).toEqual({
      title: 'This file is not a PNG, JPEG, GIF or WebP picture.',
      next: 'Choose a picture of one of those types.',
    });
  });

  it('refuses a file larger than 5 MB early', () => {
    const big = new File(
      [new Uint8Array(SURVEY_IMAGE_MAX_BYTES + 1)],
      'map.png',
      { type: 'image/png' },
    );

    expect(earlyRefusalOf(big)?.title).toBe(
      'This picture is larger than 5 MB.',
    );
  });

  it('reads a file as a data address to show and as base64 without its prefix to send', async () => {
    const chosen = await readPicture(
      new File([PNG_BYTES], 'map.png', { type: 'image/png' }),
    );

    expect(chosen.name).toBe('map.png');
    expect(chosen.preview).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(chosen.file).toEqual({
      contentType: 'image/png',
      data: 'iVBORw0KGgo=',
    });
    expect(base64Of('not a data address')).toBe('');
  });

  it('takes the chosen file out of its field, so the same file can be chosen again', () => {
    const field = document.createElement('input');
    field.type = 'file';
    const event = { target: field } as unknown as Event;

    expect(takeFile(event)).toBeNull();
    expect(field.value).toBe('');
  });
});

describe('picture text', () => {
  it('asks for alternative text, and for no more than 300 characters of it', () => {
    expect(altTextProblem('  ')).toBe(
      'Describe the picture for people who cannot see it.',
    );
    expect(altTextProblem('x'.repeat(301))).toBe(
      'Shorten the alternative text to 300 characters or fewer.',
    );
    expect(altTextProblem('A map of the unit')).toBe('');
  });

  it('lets a caption be empty, up to 300 characters', () => {
    expect(captionProblem('')).toBe('');
    expect(captionProblem('x'.repeat(301))).toBe(
      'Shorten the caption to 300 characters or fewer.',
    );
  });

  it('counts the characters typed', () => {
    expect(countOf('Map')).toBe('3 of 300 characters.');
  });
});
