import {
  LOGO_BOX,
  LOGO_MAX_BYTES,
  byteSizeOfBase64,
  forgetLogo,
  keepLogo,
  keptLogo,
  smallLogo,
} from './logo';

const store = () => {
  const held = new Map<string, string>();
  return {
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    removeItem: (key: string) => void held.delete(key),
  };
};

describe('the logo of a workspace', () => {
  it('is drawn at 256 pixels, then halved until the file is small enough', async () => {
    const boxes: number[] = [];
    const base64 = await smallLogo('data:image/png;base64,AAAA', (_picture, box) => {
      boxes.push(box);
      return Promise.resolve(new Uint8Array(box > 64 ? LOGO_MAX_BYTES + 1 : 1200));
    });
    expect(boxes).toEqual([LOGO_BOX, 128, 64]);
    expect(byteSizeOfBase64(base64)).toBe(1200);
  });

  it('refuses a picture that cannot be drawn or never becomes small enough', async () => {
    await expect(
      smallLogo('data:text/plain,hello', () => Promise.reject(new Error('not a picture'))),
    ).rejects.toMatchObject({ code: 'SITE_LOGO_NOT_ACCEPTED' });
    await expect(
      smallLogo('data:image/png;base64,AAAA', () =>
        Promise.resolve(new Uint8Array(LOGO_MAX_BYTES + 1)),
      ),
    ).rejects.toMatchObject({ code: 'SITE_LOGO_NOT_ACCEPTED' });
  });

  it('is kept for the tab by workspace and version', () => {
    const kept = store();
    keepLogo(kept, 'w1', 3, 'AAAA');
    expect(keptLogo(kept, 'w1', 3)).toMatchObject({ byteSize: 3, mediaType: 'image/png' });
    expect(keptLogo(kept, 'w1', 4)).toBeNull();
    expect(keptLogo(kept, 'w2', 3)).toBeNull();
    forgetLogo(kept, 'w1');
    expect(keptLogo(kept, 'w1', 3)).toBeNull();
    kept.setItem('orbit.logo.w1', 'not json');
    expect(keptLogo(kept, 'w1', 3)).toBeNull();
  });
});
