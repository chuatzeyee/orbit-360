import { InjectionToken } from '@angular/core';
import { LOGO_MAX_BYTES, base64Of } from '../core/backend/platform/logo';

/**
 * A logo chosen on the device. The database keeps one small square PNG, so a
 * picture of any shape is placed in a square here: whole with margins, or
 * enlarged and moved until the square shows what matters. The square is then
 * drawn smaller and smaller until its PNG is one the database stores. The
 * arithmetic is plain functions; the browser's drawing is behind one seam.
 */

/** The largest file taken: it is made small here, so it need not arrive small. */
export const LOGO_FILE_MAX_BYTES = 10 * 1024 * 1024;

/** The kinds of picture taken. An SVG is only ever drawn as a picture, never read as markup. */
export const LOGO_KINDS = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
] as const;

/** The sides the square is tried at, largest first. */
export const LOGO_SIDES = [256, 192, 128, 96, 64, 48, 32] as const;

/** How far any picture can be enlarged past its whole. */
const ZOOM_USUAL_MOST = 4;
/** How far the longest strip can be enlarged, so that it can still fill the square. */
const ZOOM_MOST = 16;

/**
 * How a picture sits in the square. `zoom` 1 shows it whole; `x` and `y` run
 * from -1 (as far left or up as it goes) to 1 (as far right or down).
 */
export interface LogoFrame {
  readonly zoom: number;
  readonly x: number;
  readonly y: number;
}

/** The whole picture, in the middle. */
export const WHOLE: LogoFrame = { zoom: 1, x: 0, y: 0 };

export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export type LogoFileRefusal = 'KIND' | 'TOO_LARGE';

/** Why a file cannot be a logo, from what the browser says of it at once. */
export function logoFileRefusal(file: {
  readonly type: string;
  readonly size: number;
}): LogoFileRefusal | null {
  if (!(LOGO_KINDS as readonly string[]).includes(file.type)) {
    return 'KIND';
  }
  return file.size > LOGO_FILE_MAX_BYTES ? 'TOO_LARGE' : null;
}

const within = (value: number, least: number, most: number): number =>
  Number.isFinite(value) ? Math.min(most, Math.max(least, value)) : least;

/** The zoom at which a picture of this size covers the square. */
export function fillZoom(width: number, height: number): number {
  const short = Math.max(1, Math.min(width, height));
  return within(Math.max(width, height) / short, 1, ZOOM_MOST);
}

/** The most a picture of this size can be enlarged: enough to fill the square, and never less than four times. */
export function mostZoom(width: number, height: number): number {
  return Math.max(ZOOM_USUAL_MOST, fillZoom(width, height));
}

/** The frame kept inside what a picture of this size allows. */
export function framed(
  frame: LogoFrame,
  width: number,
  height: number,
): LogoFrame {
  return {
    zoom: within(frame.zoom, 1, mostZoom(width, height)),
    x: within(frame.x, -1, 1),
    y: within(frame.y, -1, 1),
  };
}

/**
 * Where the picture is drawn in a square of this side. Smaller than the
 * square, it moves between the square's edges; larger, it moves until one of
 * its own edges meets the square's, so no more margin shows than must.
 */
export function placed(
  width: number,
  height: number,
  frame: LogoFrame,
  side: number,
): Rect {
  const { zoom, x, y } = framed(frame, width, height);
  const scale = (side / Math.max(width, height, 1)) * zoom;
  const drawnWidth = Math.max(1, width) * scale;
  const drawnHeight = Math.max(1, height) * scale;
  const along = (drawn: number, at: number): number =>
    (side - drawn) / 2 + (at * Math.abs(side - drawn)) / 2;
  return {
    left: along(drawnWidth, x),
    top: along(drawnHeight, y),
    width: drawnWidth,
    height: drawnHeight,
  };
}

/** The frame after the picture is dragged by this much of a square of this side. */
export function moved(
  frame: LogoFrame,
  by: { readonly x: number; readonly y: number },
  width: number,
  height: number,
  side: number,
): LogoFrame {
  const at = placed(width, height, frame, side);
  const step = (drawn: number, dragged: number): number => {
    const room = Math.abs(side - drawn) / 2;
    // With no room there is nowhere to go, and nothing to divide by.
    return room < 0.5 ? 0 : dragged / room;
  };
  return framed(
    {
      zoom: frame.zoom,
      x: frame.x + step(at.width, by.x),
      y: frame.y + step(at.height, by.y),
    },
    width,
    height,
  );
}

/**
 * The sides worth trying for a picture whose longest side is drawn this
 * long: a small picture is not stored larger than it is. A drawing with no
 * size of its own (an SVG) passes `Infinity`.
 */
export function sidesFor(longest: number): readonly number[] {
  const smallest = LOGO_SIDES[LOGO_SIDES.length - 1];
  const first =
    [...LOGO_SIDES].reverse().find((side) => side >= longest) ?? LOGO_SIDES[0];
  return LOGO_SIDES.filter((side) => side <= Math.max(first, smallest));
}

/** Draws the square at this side, as the bytes of a PNG. */
export type SquareDrawer = (side: number) => Promise<Uint8Array>;

export interface ShrunkLogo {
  /** Base64 of the PNG, as the database takes it. */
  readonly base64: string;
  readonly side: number;
  readonly byteSize: number;
}

/**
 * The square as a PNG the database stores: drawn at each side in turn until
 * it is 30,000 bytes or fewer. `null` where no side is small enough, or the
 * browser could not draw it.
 */
export async function shrunk(
  draw: SquareDrawer,
  sides: readonly number[] = LOGO_SIDES,
): Promise<ShrunkLogo | null> {
  for (const side of sides) {
    let png: Uint8Array;
    try {
      png = await draw(side);
    } catch {
      return null;
    }
    if (png.length > 0 && png.length <= LOGO_MAX_BYTES) {
      return { base64: base64Of(png), side, byteSize: png.length };
    }
  }
  return null;
}

export const dataUrlOfPng = (base64: string): string =>
  `data:image/png;base64,${base64}`;

// ---- the browser's drawing

/** A picture the browser has opened, ready to be drawn. */
export interface OpenPicture {
  readonly source: CanvasImageSource;
  readonly width: number;
  readonly height: number;
  /** True for a drawing with no pixels of its own: it is as sharp at any size. */
  readonly vector: boolean;
  close(): void;
}

/** What the picker asks of the browser. Replaced in tests, where nothing can draw. */
export interface LogoStudio {
  /** Opens a file as a picture; rejects where it is not one. */
  open(file: File): Promise<OpenPicture>;
  /** Draws the picture, framed, over the whole of a square canvas. */
  paint(
    canvas: HTMLCanvasElement,
    picture: OpenPicture,
    frame: LogoFrame,
  ): void;
  /** The framed picture as a square PNG of this side. */
  png(
    picture: OpenPicture,
    frame: LogoFrame,
    side: number,
  ): Promise<Uint8Array>;
}

/** A large photograph is brought down to this once, so that framing it stays quick. */
const WORKING_SIDE = 1024;

function drawFramed(
  canvas: HTMLCanvasElement,
  picture: OpenPicture,
  frame: LogoFrame,
): void {
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('This browser cannot draw a picture.');
  }
  const at = placed(picture.width, picture.height, frame, canvas.width);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture.source, at.left, at.top, at.width, at.height);
}

/** An image element, loaded: the only way an SVG is ever read, as a picture that can run and fetch nothing. */
async function imageOf(file: File): Promise<HTMLImageElement> {
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = address;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(address);
  }
}

/** The picture brought down to the working size, where it is larger. */
function worked(
  source: CanvasImageSource,
  width: number,
  height: number,
  close: () => void,
): OpenPicture {
  const longest = Math.max(width, height);
  if (longest <= WORKING_SIDE) {
    return { source, width, height, vector: false, close };
  }
  const scale = WORKING_SIDE / longest;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    return { source, width, height, vector: false, close };
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  close();
  return {
    source: canvas,
    width: canvas.width,
    height: canvas.height,
    vector: false,
    close: () => undefined,
  };
}

export const browserStudio: LogoStudio = {
  async open(file) {
    if (file.type === 'image/svg+xml') {
      const image = await imageOf(file);
      if (image.naturalWidth < 1 || image.naturalHeight < 1) {
        throw new Error('The drawing has no size.');
      }
      return {
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        vector: true,
        close: () => undefined,
      };
    }
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      return worked(bitmap, bitmap.width, bitmap.height, () => bitmap.close());
    }
    const image = await imageOf(file);
    return worked(
      image,
      image.naturalWidth,
      image.naturalHeight,
      () => undefined,
    );
  },
  paint: drawFramed,
  async png(picture, frame, side) {
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    drawFramed(canvas, picture, frame);
    // A canvas a picture has spoiled refuses here, and the picture is refused with it.
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, 'image/png'),
    );
    if (!blob) {
      throw new Error('This browser cannot write a PNG.');
    }
    return new Uint8Array(await blob.arrayBuffer());
  },
};

export const LOGO_STUDIO = new InjectionToken<LogoStudio>('logo studio', {
  providedIn: 'root',
  factory: () => browserStudio,
});

/** The framed picture as the PNG the database stores, or `null` where it cannot be made. */
export function logoOfPicture(
  studio: LogoStudio,
  picture: OpenPicture,
  frame: LogoFrame,
): Promise<ShrunkLogo | null> {
  const kept = framed(frame, picture.width, picture.height);
  const longest = picture.vector
    ? Infinity
    : Math.max(picture.width, picture.height) * kept.zoom;
  return shrunk((side) => studio.png(picture, kept, side), sidesFor(longest));
}
