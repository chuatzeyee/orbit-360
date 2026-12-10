import { SITE_LOGO_MAX_BYTES } from '@orbit360/contract';
import { bytesOfBase64, checkLogo, isSafeSvg, textOfUtf8 } from './logo';

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
const utf16 = (text: string): Uint8Array =>
  Uint8Array.from(
    [...text].flatMap((char) => {
      const unit = char.charCodeAt(0);
      return [unit & 0xff, unit >> 8];
    }),
  );
const base64 = (bytes: Uint8Array | string): string => {
  const all = typeof bytes === 'string' ? utf8(bytes) : bytes;
  let binary = '';
  for (let at = 0; at < all.length; at += 0x8000) {
    binary += String.fromCharCode(...all.subarray(at, at + 0x8000));
  }
  return btoa(binary);
};
const dataUrl = (mediaType: string, bytes: Uint8Array | string): string =>
  `data:${mediaType};base64,${base64(bytes)}`;

const PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const WEBP = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1,
]);
const svg = (inside: string, attributes = ''): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"${attributes}>${inside}</svg>`;
const CIRCLE = svg('<circle cx="5" cy="5" r="4" fill="#3b7bf5"/>');

describe('base64', () => {
  it('reads what was written, of every length', () => {
    for (const length of [1, 2, 3, 4, 5, 255]) {
      const bytes = Uint8Array.from(
        { length },
        (_, index) => (index * 37) % 256,
      );
      expect(bytesOfBase64(base64(bytes))).toEqual(bytes);
    }
    expect(bytesOfBase64('')).toEqual(new Uint8Array(0));
  });

  it.each(['abc', 'ab=c', 'a b=', '####', '=abc'])('refuses %j', (text) => {
    expect(bytesOfBase64(text)).toBeNull();
  });
});

describe('UTF-8', () => {
  it('reads text of one to four bytes a character, with or without a mark at its head', () => {
    const words = 'n\u00e9 \u2713 \u{1f642}';
    expect(textOfUtf8(utf8(words))).toBe(words);
    expect(textOfUtf8(utf8(`\ufeff${words}`))).toBe(words);
  });

  it('refuses bytes that are not UTF-8, and a zero byte', () => {
    expect(textOfUtf8(Uint8Array.from([0xff, 0xfe, 0x3c, 0x00]))).toBeNull();
    expect(textOfUtf8(Uint8Array.from([0xc3]))).toBeNull();
    expect(textOfUtf8(Uint8Array.from([0xc3, 0x41]))).toBeNull();
    expect(textOfUtf8(Uint8Array.from([0x41, 0x00]))).toBeNull();
  });
});

describe('a vector picture', () => {
  it('is safe when it draws and refers only to itself', () => {
    expect(isSafeSvg(CIRCLE)).toBe(true);
    expect(
      isSafeSvg(
        svg(
          '<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs>' +
            '<style>.a{fill:url(#g)}</style><rect class="a" width="10" height="10"/><use href="#g"/><use xlink:href=\'#g\'/>',
          ' xmlns:xlink="http://www.w3.org/1999/xlink"',
        ),
      ),
    ).toBe(true);
  });

  it.each([
    ['a script', svg('<script>alert(1)</script>')],
    ['a script in capitals', svg('<SCRIPT>alert(1)</SCRIPT>')],
    ['a script under a prefix', svg('<svg:script>alert(1)</svg:script>')],
    [
      'a script reference',
      svg('<script href="https://elsewhere.example/x.js"/>'),
    ],
    ['an event handler', svg('<circle r="4" onclick="alert(1)"/>')],
    ['an event handler on the root', svg('', ' onload="alert(1)"')],
    [
      'an event handler after a quote',
      svg('<circle r="4"onmouseover=alert(1) />'),
    ],
    [
      'a javascript link',
      svg('<a href="javascript:alert(1)"><circle r="4"/></a>'),
    ],
    ['a link at all', svg('<a href="#x"><circle r="4"/></a>')],
    [
      'a javascript scheme in an animation',
      svg('<set attributeName="href" to="javascript:alert(1)"/>'),
    ],
    [
      'foreign content',
      svg(
        '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"/></foreignObject>',
      ),
    ],
    [
      'a picture from elsewhere',
      svg('<image href="https://elsewhere.example/a.png"/>'),
    ],
    [
      'a part of another file',
      svg('<use href="https://elsewhere.example/a.svg#x"/>'),
    ],
    [
      'a part of another file, the old way',
      svg('<use xlink:href="other.svg#x"/>'),
    ],
    ['an unquoted reference', svg('<use href=//elsewhere.example/a.svg#x />')],
    [
      'a style fetched from elsewhere',
      svg('<style>@import url(https://elsewhere.example/a.css);</style>'),
    ],
    [
      'a fill fetched from elsewhere',
      svg('<rect style="fill:url(https://elsewhere.example/a.svg#g)"/>'),
    ],
    [
      'a quoted fill fetched from elsewhere',
      svg('<rect style="fill:url( \'//elsewhere.example/a\' )"/>'),
    ],
    [
      'an embedded data address',
      svg('<use href="data:image/svg+xml;base64,AAAA"/>'),
    ],
    ['a character reference', svg('<a href="&#106;avascript:alert(1)"/>')],
    ['an entity declaration', `<!DOCTYPE svg [<!ENTITY x "y">]>${CIRCLE}`],
    ['a style sheet instruction', `<?xml-stylesheet href="a.css"?>${CIRCLE}`],
    ['an iframe', svg('<iframe src="https://elsewhere.example"/>')],
    ['something that is not a picture', '<html><body>Hello</body></html>'],
  ])('is refused when it holds %s', (_, text) => {
    expect(isSafeSvg(text)).toBe(false);
  });
});

describe('a logo', () => {
  it.each([
    ['image/png', PNG],
    ['image/jpeg', JPEG],
    ['image/webp', WEBP],
    ['image/svg+xml', CIRCLE],
  ])('accepts %s whose bytes are what it declares', (mediaType, bytes) => {
    const address = dataUrl(mediaType, bytes);
    expect(checkLogo(address)).toEqual({
      ok: true,
      logo: { mediaType, dataUrl: address, byteSize: bytes.length },
    });
  });

  it.each([
    ['nothing', null],
    ['a number', 7],
    ['an address on the web', 'https://elsewhere.example/logo.png'],
    ['a data address that is not base64', 'data:image/svg+xml,<svg/>'],
    ['base64 that is not well formed', 'data:image/png;base64,abc'],
    ['no bytes at all', 'data:image/png;base64,'],
    [
      'a parameter in the address',
      `data:image/png;charset=utf-8;base64,${base64(PNG)}`,
    ],
  ])('refuses %s as unreadable', (_, value) => {
    expect(checkLogo(value)).toEqual({ ok: false, reason: 'UNREADABLE' });
  });

  it.each([
    ['a kind that is not accepted', dataUrl('image/gif', 'GIF89a')],
    ['a page', dataUrl('text/html', '<svg></svg>')],
    ['bytes that are not what is declared', dataUrl('image/png', JPEG)],
    [
      'a vector picture declared as a photograph',
      dataUrl('image/jpeg', CIRCLE),
    ],
    ['text that is not a vector picture', dataUrl('image/svg+xml', 'Hello')],
    [
      'a vector picture in another encoding',
      dataUrl('image/svg+xml', utf16(CIRCLE)),
    ],
  ])('refuses %s by its kind', (_, value) => {
    expect(checkLogo(value)).toEqual({ ok: false, reason: 'KIND' });
  });

  it('refuses a vector picture holding a script or an event handler', () => {
    expect(
      checkLogo(dataUrl('image/svg+xml', svg('<script>alert(1)</script>'))),
    ).toEqual({
      ok: false,
      reason: 'UNSAFE',
    });
    expect(
      checkLogo(dataUrl('image/svg+xml', svg('<rect onclick="x()"/>'))),
    ).toEqual({
      ok: false,
      reason: 'UNSAFE',
    });
  });

  it('accepts a file of the largest size and refuses one byte more', () => {
    const largest = new Uint8Array(SITE_LOGO_MAX_BYTES);
    largest.set(PNG);
    expect(checkLogo(dataUrl('image/png', largest)).ok).toBe(true);
    const larger = new Uint8Array(SITE_LOGO_MAX_BYTES + 1);
    larger.set(PNG);
    expect(checkLogo(dataUrl('image/png', larger))).toEqual({
      ok: false,
      reason: 'TOO_LARGE',
    });
    expect(
      checkLogo(dataUrl('image/png', new Uint8Array(3 * SITE_LOGO_MAX_BYTES))),
    ).toEqual({
      ok: false,
      reason: 'TOO_LARGE',
    });
  });
});
