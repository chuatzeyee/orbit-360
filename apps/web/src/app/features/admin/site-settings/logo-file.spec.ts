import { readLogoFile } from './logo-file';

describe('a chosen file as a logo', () => {
  it('is read as a data address in base64 of its own kind', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    expect(
      await readLogoFile(new File([svg], 'a.svg', { type: 'image/svg+xml' })),
    ).toEqual({
      ok: true,
      dataUrl: `data:image/svg+xml;base64,${btoa(svg)}`,
    });
  });

  it.each(['image/gif', 'text/html', 'application/pdf', ''])(
    'is refused by its kind when it is %j',
    async (type) => {
      expect(await readLogoFile(new File(['x'], 'a', { type }))).toEqual({
        ok: false,
        reason: 'KIND',
      });
    },
  );

  it('is refused when it is larger than the bound, and accepted at the bound', async () => {
    const at = new File([new Uint8Array(200 * 1024)], 'a.png', {
      type: 'image/png',
    });
    const over = new File([new Uint8Array(200 * 1024 + 1)], 'a.png', {
      type: 'image/png',
    });
    expect((await readLogoFile(at)).ok).toBe(true);
    expect(await readLogoFile(over)).toEqual({
      ok: false,
      reason: 'TOO_LARGE',
    });
  });
});
