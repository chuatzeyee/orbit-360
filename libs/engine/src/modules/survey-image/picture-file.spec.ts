import { SURVEY_IMAGE_MAX_BYTES } from '@orbit360/contract';
import {
  bytesOf,
  decodedLength,
  isStrictBase64,
  judgePicture,
} from './picture-file';

const base64Of = (bytes: readonly number[]): string =>
  btoa(String.fromCharCode(...bytes));

/** The header of a PNG that is 3 pixels wide and 2 high. */
const PNG = base64Of([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44,
  0x52, 0, 0, 0, 3, 0, 0, 0, 2, 8, 6, 0, 0, 0,
]);

/** A GIF of 5 by 4. */
const GIF = base64Of([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 5, 0, 4, 0, 0, 0]);

describe('a picture as it is sent', () => {
  it('knows strict base64 from anything else', () => {
    expect(isStrictBase64(PNG)).toBe(true);
    expect(isStrictBase64('data:image/png;base64,AAAA')).toBe(false);
    expect(isStrictBase64('AAA')).toBe(false);
    expect(isStrictBase64('')).toBe(false);
    expect(isStrictBase64(7)).toBe(false);
  });

  it('counts and reads the bytes base64 holds', () => {
    expect(decodedLength('AAAA')).toBe(3);
    expect(decodedLength('AAA=')).toBe(2);
    expect(decodedLength('AA==')).toBe(1);
    expect([...bytesOf('AQID')]).toEqual([1, 2, 3]);
  });

  it('accepts a picture of the type it declares, with its size in pixels', () => {
    expect(judgePicture({ contentType: 'image/png', data: PNG })).toMatchObject(
      { ok: true, contentType: 'image/png', width: 3, height: 2 },
    );
    expect(judgePicture({ contentType: 'image/gif', data: GIF })).toMatchObject(
      { ok: true, width: 5, height: 4 },
    );
  });

  it('refuses a file that is not what it declares, or no picture at all', () => {
    expect(judgePicture({ contentType: 'image/jpeg', data: PNG })).toEqual({
      ok: false,
      reason: 'TYPE_NOT_ACCEPTED',
    });
    expect(
      judgePicture({ contentType: 'image/png', data: btoa('<svg></svg>!') }),
    ).toEqual({ ok: false, reason: 'TYPE_NOT_ACCEPTED' });
  });

  it('refuses a picture whose header is cut short', () => {
    const cut = base64Of([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
    expect(judgePicture({ contentType: 'image/png', data: cut })).toEqual({
      ok: false,
      reason: 'NOT_READABLE',
    });
  });

  it('refuses a file over the limit before reading it', () => {
    const data = 'A'.repeat(Math.ceil((SURVEY_IMAGE_MAX_BYTES + 3) / 3) * 4);
    expect(judgePicture({ contentType: 'image/png', data })).toEqual({
      ok: false,
      reason: 'TOO_LARGE',
    });
  });
});
