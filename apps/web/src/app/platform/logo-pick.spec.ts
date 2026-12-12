import { LOGO_MAX_BYTES, byteSizeOfBase64 } from '../core/backend/platform/logo';
import {
  LOGO_FILE_MAX_BYTES,
  LOGO_SIDES,
  WHOLE,
  fillZoom,
  framed,
  logoFileRefusal,
  logoOfPicture,
  mostZoom,
  moved,
  placed,
  shrunk,
  sidesFor,
  type LogoStudio,
  type OpenPicture,
} from './logo-pick';

const picture = (width: number, height: number, vector = false): OpenPicture => ({
  source: {} as CanvasImageSource,
  width,
  height,
  vector,
  close: () => undefined,
});

describe('a file chosen as a logo', () => {
  it('is taken as a PNG, JPEG, WebP or SVG of up to 10 MB', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']) {
      expect(logoFileRefusal({ type, size: LOGO_FILE_MAX_BYTES })).toBeNull();
    }
  });

  it('is refused as another kind, or as too large', () => {
    expect(logoFileRefusal({ type: 'image/gif', size: 10 })).toBe('KIND');
    expect(logoFileRefusal({ type: '', size: 10 })).toBe('KIND');
    expect(logoFileRefusal({ type: 'text/html', size: 10 })).toBe('KIND');
    expect(
      logoFileRefusal({ type: 'image/png', size: LOGO_FILE_MAX_BYTES + 1 }),
    ).toBe('TOO_LARGE');
  });
});

describe('fitting a picture to the square', () => {
  it('shows a wide picture whole, centred, with a margin above and below', () => {
    expect(placed(400, 200, WHOLE, 256)).toEqual({
      left: 0,
      top: 64,
      width: 256,
      height: 128,
    });
  });

  it('shows a tall picture whole, centred, with a margin either side', () => {
    expect(placed(100, 400, WHOLE, 256)).toEqual({
      left: 96,
      top: 0,
      width: 64,
      height: 256,
    });
  });

  it('fills the square with a square picture, which has nowhere to move', () => {
    expect(placed(300, 300, WHOLE, 256)).toEqual({
      left: 0,
      top: 0,
      width: 256,
      height: 256,
    });
    expect(fillZoom(300, 300)).toBe(1);
    expect(moved(WHOLE, { x: 40, y: -40 }, 300, 300, 256)).toEqual(WHOLE);
  });

  it('covers the square at the zoom that fills it, and no margin shows wherever it is moved', () => {
    const fill = fillZoom(400, 200);
    expect(fill).toBe(2);
    expect(placed(400, 200, { zoom: fill, x: 0, y: 0 }, 256)).toEqual({
      left: -128,
      top: 0,
      width: 512,
      height: 256,
    });
    // As far right as it goes: its left edge meets the square's.
    expect(placed(400, 200, { zoom: fill, x: 1, y: 0 }, 256).left).toBe(0);
    // As far left: its right edge meets the square's.
    const left = placed(400, 200, { zoom: fill, x: -1, y: 0 }, 256);
    expect(left.left + left.width).toBe(256);
  });

  it('moves a picture smaller than the square between the square’s edges', () => {
    expect(placed(400, 200, { zoom: 1, x: 0, y: -1 }, 256).top).toBe(0);
    expect(placed(400, 200, { zoom: 1, x: 0, y: 1 }, 256).top).toBe(128);
  });

  it('keeps a frame inside what the picture allows', () => {
    expect(framed({ zoom: 0.2, x: -7, y: 3 }, 400, 200)).toEqual({
      zoom: 1,
      x: -1,
      y: 1,
    });
    expect(framed({ zoom: 99, x: 0, y: 0 }, 400, 200).zoom).toBe(4);
    expect(framed({ zoom: NaN, x: NaN, y: 0 }, 400, 200)).toEqual({
      zoom: 1,
      x: -1,
      y: 0,
    });
  });

  it('lets a long strip be enlarged far enough to fill the square, and no picture past sixteen times', () => {
    expect(mostZoom(300, 300)).toBe(4);
    expect(mostZoom(1000, 100)).toBe(10);
    expect(mostZoom(5000, 100)).toBe(16);
    expect(fillZoom(0, 0)).toBe(1);
  });

  it('follows a drag: the picture moves by as much as the finger does', () => {
    const start = { zoom: 2, x: 0, y: 0 };
    const after = moved(start, { x: 32, y: 0 }, 400, 200, 256);
    expect(
      placed(400, 200, after, 256).left - placed(400, 200, start, 256).left,
    ).toBeCloseTo(32);
    // Up and down it exactly fills the square: there is nowhere to go.
    expect(moved(start, { x: 0, y: 50 }, 400, 200, 256).y).toBe(0);
    // Past the edge it stops.
    expect(moved(start, { x: 9000, y: 0 }, 400, 200, 256).x).toBe(1);
  });
});

describe('shrinking the square', () => {
  it('draws it smaller and smaller until the PNG is 30,000 bytes or fewer', async () => {
    const tried: number[] = [];
    const logo = await shrunk((side) => {
      tried.push(side);
      return Promise.resolve(
        new Uint8Array(side > 96 ? LOGO_MAX_BYTES + 1 : LOGO_MAX_BYTES),
      );
    });
    expect(tried).toEqual([256, 192, 128, 96]);
    expect(logo?.side).toBe(96);
    expect(logo?.byteSize).toBe(LOGO_MAX_BYTES);
    expect(byteSizeOfBase64(logo?.base64 ?? '')).toBe(LOGO_MAX_BYTES);
  });

  it('keeps the first side that is small enough', async () => {
    const draw = vi.fn(() => Promise.resolve(new Uint8Array(900)));
    expect((await shrunk(draw))?.side).toBe(256);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it('gives nothing where no side is small enough, the PNG is empty or the browser cannot draw', async () => {
    const tried: number[] = [];
    expect(
      await shrunk((side) => {
        tried.push(side);
        return Promise.resolve(new Uint8Array(LOGO_MAX_BYTES + 1));
      }),
    ).toBeNull();
    expect(tried).toEqual([...LOGO_SIDES]);
    expect(await shrunk(() => Promise.resolve(new Uint8Array(0)))).toBeNull();
    expect(await shrunk(() => Promise.reject(new Error('spoiled')))).toBeNull();
  });

  it('never stores a small picture larger than it is drawn, and a vector at full size', () => {
    expect(sidesFor(Infinity)).toEqual([...LOGO_SIDES]);
    expect(sidesFor(2000)).toEqual([...LOGO_SIDES]);
    expect(sidesFor(100)).toEqual([128, 96, 64, 48, 32]);
    expect(sidesFor(64)).toEqual([64, 48, 32]);
    expect(sidesFor(5)).toEqual([32]);
  });

  it('makes the logo of a picture as it is framed', async () => {
    const png = vi.fn<LogoStudio['png']>(() =>
      Promise.resolve(new Uint8Array(1200)),
    );
    const studio = { png } as unknown as LogoStudio;

    // A small picture enlarged twice is drawn 120 pixels long: stored at 128.
    const small = picture(60, 30);
    expect((await logoOfPicture(studio, small, { zoom: 2, x: 9, y: 0 }))?.side).toBe(128);
    expect(png).toHaveBeenLastCalledWith(small, { zoom: 2, x: 1, y: 0 }, 128);

    // A drawing with no pixels of its own is as sharp at any size.
    expect((await logoOfPicture(studio, picture(24, 24, true), WHOLE))?.side).toBe(256);
  });
});
