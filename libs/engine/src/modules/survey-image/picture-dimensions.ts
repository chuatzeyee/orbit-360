import type { SurveyImageContentType } from '@orbit360/contract';

/**
 * The type and the size in pixels of a picture, read from its first bytes.
 * A file is what its bytes say it is, never what its name or its sender
 * says. Nothing is decoded: each of the four formats keeps its size in a
 * fixed place of its header, or, for JPEG, in the first frame header after a run of
 * segments whose lengths are given.
 *
 * Anything that is not one of the four, an SVG or a text file among them, is
 * no type at all.
 */

/** A picture's size in pixels. */
export interface PictureSize {
  readonly width: number;
  readonly height: number;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP_CHUNKS = ['VP8 ', 'VP8L', 'VP8X'];

const startsWith = (bytes: Uint8Array, expected: readonly number[], at = 0) =>
  bytes.length >= at + expected.length &&
  expected.every((byte, i) => bytes[at + i] === byte);

const asciiAt = (bytes: Uint8Array, at: number, length: number): string =>
  bytes.length < at + length
    ? ''
    : String.fromCharCode(...bytes.subarray(at, at + length));

const u16be = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const u16le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u24le = (b: Uint8Array, at: number) =>
  b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
const u32be = (b: Uint8Array, at: number) =>
  ((b[at] << 24) >>> 0) + ((b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]);
const u32le = (b: Uint8Array, at: number) =>
  (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16)) + ((b[at + 3] << 24) >>> 0);

/** Which of the four types the bytes are, or `null` for anything else. */
export function sniffContentType(
  bytes: Uint8Array,
): SurveyImageContentType | null {
  if (startsWith(bytes, PNG_SIGNATURE)) {
    return 'image/png';
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return 'image/jpeg';
  }
  const gif = asciiAt(bytes, 0, 6);
  if (gif === 'GIF87a' || gif === 'GIF89a') {
    return 'image/gif';
  }
  if (
    asciiAt(bytes, 0, 4) === 'RIFF' &&
    asciiAt(bytes, 8, 4) === 'WEBP' &&
    WEBP_CHUNKS.includes(asciiAt(bytes, 12, 4))
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * The size in pixels of a picture of the type given, or `null` where the
 * header is cut short, damaged, or gives a side of nought.
 */
export function readPictureSize(
  bytes: Uint8Array,
  type: SurveyImageContentType,
): PictureSize | null {
  const size = READERS[type](bytes);
  return size !== null && size.width >= 1 && size.height >= 1 ? size : null;
}

const READERS: Readonly<
  Record<SurveyImageContentType, (bytes: Uint8Array) => PictureSize | null>
> = {
  'image/png': pngSize,
  'image/gif': gifSize,
  'image/webp': webpSize,
  'image/jpeg': jpegSize,
};

/** The first chunk is IHDR: width and height, four bytes each, big-endian. */
function pngSize(b: Uint8Array): PictureSize | null {
  if (b.length < 24 || asciiAt(b, 12, 4) !== 'IHDR') {
    return null;
  }
  return { width: u32be(b, 16), height: u32be(b, 20) };
}

/** The logical screen: width and height, two bytes each, little-endian. */
function gifSize(b: Uint8Array): PictureSize | null {
  return b.length < 10 ? null : { width: u16le(b, 6), height: u16le(b, 8) };
}

/** The first chunk decides: lossy (VP8), lossless (VP8L) or extended (VP8X). */
function webpSize(b: Uint8Array): PictureSize | null {
  switch (asciiAt(b, 12, 4)) {
    case 'VP8 ':
      // A key frame's start code, then 14 bits of width and of height.
      if (b.length < 30 || !startsWith(b, [0x9d, 0x01, 0x2a], 23)) {
        return null;
      }
      return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
    case 'VP8L': {
      // A signature byte, then width - 1 and height - 1 in 14 bits each.
      if (b.length < 25 || b[20] !== 0x2f) {
        return null;
      }
      const bits = u32le(b, 21);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
      };
    }
    case 'VP8X':
      // The canvas: width - 1 and height - 1 in three bytes each.
      if (b.length < 30) {
        return null;
      }
      return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
    default:
      return null;
  }
}

/** Start-of-frame markers: C0 to CF but C4 (tables), C8 (reserved) and CC (arithmetic). */
const isStartOfFrame = (marker: number) =>
  marker >= 0xc0 &&
  marker <= 0xcf &&
  marker !== 0xc4 &&
  marker !== 0xc8 &&
  marker !== 0xcc;

/** Markers that stand alone, with no length after them. */
const standsAlone = (marker: number) =>
  marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8);

/**
 * Walks the segments after the start of image to the first frame header,
 * which holds the height and then the width, two bytes each, big-endian.
 * The image data (SOS) or its end (EOI) before any frame is unreadable.
 */
function jpegSize(b: Uint8Array): PictureSize | null {
  let at = 2;
  while (at < b.length) {
    if (b[at] !== 0xff) {
      return null;
    }
    // Any number of fill bytes may stand before a marker.
    while (at < b.length && b[at] === 0xff) {
      at += 1;
    }
    if (at >= b.length) {
      return null;
    }
    const marker = b[at];
    at += 1;
    if (standsAlone(marker)) {
      continue;
    }
    if (marker === 0xd9 || marker === 0xda || at + 2 > b.length) {
      return null;
    }
    const length = u16be(b, at);
    if (isStartOfFrame(marker)) {
      return at + 7 > b.length || length < 7
        ? null
        : { height: u16be(b, at + 3), width: u16be(b, at + 5) };
    }
    if (length < 2) {
      return null;
    }
    at += length;
  }
  return null;
}
