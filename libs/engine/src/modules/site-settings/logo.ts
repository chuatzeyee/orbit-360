import {
  SITE_LOGO_MAX_BYTES,
  isSiteLogoMediaType,
  type SiteLogo,
  type SiteLogoMediaType,
  type SiteLogoRefusal,
} from '@orbit360/contract';

/**
 * The company's logo, checked: a `data:` address in base64 of an accepted
 * kind whose bytes are what it declares, within the size bound. A vector
 * picture is read as text and refused whole if it holds anything that could
 * run or reach outside itself; it is never repaired, because a picture that
 * was changed is not the picture that was uploaded.
 */

export type LogoCheck =
  | { readonly ok: true; readonly logo: SiteLogo }
  | { readonly ok: false; readonly reason: SiteLogoRefusal };

const refused = (reason: SiteLogoRefusal): LogoCheck => ({ ok: false, reason });

const DATA_URL = /^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/]*={0,2})$/;

const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** The bytes of base64 text, or `null` where it is not well formed. */
export function bytesOfBase64(text: string): Uint8Array | null {
  if (text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) {
    return null;
  }
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array((text.length / 4) * 3 - padding);
  let written = 0;
  for (let index = 0; index < text.length; index += 4) {
    const quad = [0, 1, 2, 3].map((offset) => {
      const symbol = text[index + offset];
      return symbol === '=' ? 0 : ALPHABET.indexOf(symbol);
    });
    const triple = (quad[0] << 18) | (quad[1] << 12) | (quad[2] << 6) | quad[3];
    for (const shift of [16, 8, 0]) {
      if (written < bytes.length) {
        bytes[written] = (triple >> shift) & 0xff;
        written += 1;
      }
    }
  }
  return bytes;
}

const startsWith = (bytes: Uint8Array, start: readonly number[], from = 0) =>
  start.every((byte, index) => bytes[from + index] === byte);

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

/**
 * The text of bytes that are UTF-8, or `null` where they are not: a vector
 * picture in any other encoding is not read, because a check of its text
 * would then be a check of something else.
 */
export function textOfUtf8(bytes: Uint8Array): string | null {
  let text = '';
  let index =
    bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  while (index < bytes.length) {
    const first = bytes[index];
    const length =
      first < 0x80
        ? 1
        : first >> 5 === 0b110
          ? 2
          : first >> 4 === 0b1110
            ? 3
            : first >> 3 === 0b11110
              ? 4
              : 0;
    if (length === 0 || index + length > bytes.length) {
      return null;
    }
    let point = length === 1 ? first : first & (0xff >> (length + 1));
    for (let offset = 1; offset < length; offset += 1) {
      const next = bytes[index + offset];
      if (next >> 6 !== 0b10) {
        return null;
      }
      point = (point << 6) | (next & 0x3f);
    }
    if (point === 0 || point > 0x10ffff) {
      return null;
    }
    text += String.fromCodePoint(point);
    index += length;
  }
  return text;
}

// What a vector picture may not hold. Each is refused wherever it stands,
// inside a comment or a text too: the reading is deliberately blunt.
const UNSAFE_IN_SVG: readonly RegExp[] = [
  // Elements that run, embed or fetch.
  /<\s*(?:[a-z0-9_-]+:)?(?:script|foreignobject|iframe|embed|object|audio|video|canvas|image|feimage|handler|listener|a)\b/i,
  // Declarations that can define or pull in text from elsewhere.
  /<!\s*(?:doctype|entity)/i,
  /<\?\s*xml-stylesheet/i,
  // Event handlers: any attribute beginning "on".
  /[\s"'/]on[a-z0-9_-]*\s*=/i,
  // Schemes that run.
  /(?:javascript|vbscript|data)\s*:/i,
  // Character references, which can spell any of the above out of sight.
  /&#/,
  // Style sheets fetched from elsewhere.
  /@import/i,
];

/** Every address an attribute or a style refers to. */
const REFERENCES: readonly RegExp[] = [
  /(?:^|[\s"'/])(?:[a-z]+:)?(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*))/gi,
  /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)/gi,
];

/**
 * Whether the text of a vector picture is safe to keep: it is one, and it
 * holds no script, no event handler and no reference outside itself. A
 * reference is allowed only to a part of the same picture (`#name`).
 */
export function isSafeSvg(text: string): boolean {
  if (!/<\s*svg[\s>]/i.test(text)) {
    return false;
  }
  if (UNSAFE_IN_SVG.some((pattern) => pattern.test(text))) {
    return false;
  }
  return REFERENCES.every((pattern) =>
    [...text.matchAll(pattern)].every((match) =>
      (match[1] ?? match[2] ?? match[3] ?? '').trim().startsWith('#'),
    ),
  );
}

function kindOfBytes(bytes: Uint8Array): SiteLogoMediaType | null {
  if (startsWith(bytes, PNG)) {
    return 'image/png';
  }
  if (startsWith(bytes, JPEG)) {
    return 'image/jpeg';
  }
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) {
    return 'image/webp';
  }
  return null;
}

/** Reads anything as a logo's `data:` address. */
export function checkLogo(dataUrl: unknown): LogoCheck {
  if (typeof dataUrl !== 'string') {
    return refused('UNREADABLE');
  }
  // The length is judged before anything is decoded: four characters carry three bytes.
  if (dataUrl.length > Math.ceil(SITE_LOGO_MAX_BYTES / 3) * 4 + 64) {
    return refused(dataUrl.startsWith('data:') ? 'TOO_LARGE' : 'UNREADABLE');
  }
  const parts = DATA_URL.exec(dataUrl);
  if (!parts) {
    return refused('UNREADABLE');
  }
  const [, mediaType, encoded] = parts;
  if (!isSiteLogoMediaType(mediaType)) {
    return refused('KIND');
  }
  const bytes = bytesOfBase64(encoded);
  if (!bytes || bytes.length === 0) {
    return refused('UNREADABLE');
  }
  if (bytes.length > SITE_LOGO_MAX_BYTES) {
    return refused('TOO_LARGE');
  }
  if (mediaType === 'image/svg+xml') {
    const text = textOfUtf8(bytes);
    if (text === null || !/<\s*svg[\s>]/i.test(text)) {
      return refused('KIND');
    }
    if (!isSafeSvg(text)) {
      return refused('UNSAFE');
    }
  } else if (kindOfBytes(bytes) !== mediaType) {
    return refused('KIND');
  }
  return { ok: true, logo: { mediaType, dataUrl, byteSize: bytes.length } };
}
