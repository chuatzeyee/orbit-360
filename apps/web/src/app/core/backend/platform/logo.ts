import type { SiteLogo } from '@orbit360/contract';
import { Refusal } from '../demo/answers';
import type { TabStore } from './context';

/**
 * The logo of a workspace. The database keeps one small PNG: a picture an
 * administrator chooses is drawn into a box in the browser and written as
 * PNG, the box halved until the file is small enough. The picture is fetched
 * once for each tab and version and kept with the tab, because the database
 * allows an account only a few fetches an hour.
 */

/** The side of the box a logo is first drawn into, in pixels. */
export const LOGO_BOX = 256;
/** The most bytes of the PNG the database stores. */
export const LOGO_MAX_BYTES = 30_000;
/** The smallest box worth trying: under it a logo is no longer a picture. */
const LOGO_SMALLEST_BOX = 16;

/** Draws a picture, kept whole and in proportion, into a square box of this side, as the bytes of a PNG. */
export type LogoDrawer = (dataUrl: string, box: number) => Promise<Uint8Array>;

const notAccepted = (): Refusal =>
  new Refusal(
    'SITE_LOGO_NOT_ACCEPTED',
    'The logo cannot be used. Choose another picture.',
    { reason: 'NOT_AN_IMAGE' },
  );

export function base64Of(bytes: Uint8Array): string {
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(binary);
}

/** How many bytes a base64 text holds. */
export function byteSizeOfBase64(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

/**
 * The picture as base64 of a PNG the database will store: drawn at 256
 * pixels, then at half that, and so on, until it is 30,000 bytes or fewer.
 */
export async function smallLogo(
  dataUrl: string,
  draw: LogoDrawer = drawOnCanvas,
): Promise<string> {
  for (let box = LOGO_BOX; box >= LOGO_SMALLEST_BOX; box = box / 2) {
    let png: Uint8Array;
    try {
      png = await draw(dataUrl, box);
    } catch {
      throw notAccepted();
    }
    if (png.length > 0 && png.length <= LOGO_MAX_BYTES) {
      return base64Of(png);
    }
  }
  throw notAccepted();
}

/** The browser's own drawing: an image element onto a canvas. */
const drawOnCanvas: LogoDrawer = async (dataUrl, box) => {
  const image = new Image();
  image.decoding = 'async';
  image.src = dataUrl;
  await image.decode();
  const longest = Math.max(image.naturalWidth, image.naturalHeight, 1);
  // Never enlarged: a small picture is stored at its own size.
  const scale = Math.min(1, box / longest);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('This browser cannot draw a picture.');
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, 'image/png'),
  );
  if (!blob) {
    throw new Error('This browser cannot write a PNG.');
  }
  return new Uint8Array(await blob.arrayBuffer());
};

export function logoOf(base64: string): SiteLogo {
  return {
    mediaType: 'image/png' as SiteLogo['mediaType'],
    dataUrl: `data:image/png;base64,${base64}`,
    byteSize: byteSizeOfBase64(base64),
  };
}

interface KeptLogo {
  readonly version: number;
  readonly base64: string;
}

/** Where a workspace's logo is kept for the tab. */
export const logoKey = (workspaceId: string): string =>
  `orbit.logo.${workspaceId}`;

/** The logo kept for the tab, if it is the version asked for. */
export function keptLogo(
  kept: TabStore,
  workspaceId: string,
  version: number,
): SiteLogo | null {
  try {
    const held = JSON.parse(
      kept.getItem(logoKey(workspaceId)) ?? 'null',
    ) as KeptLogo | null;
    return held !== null &&
      held.version === version &&
      typeof held.base64 === 'string'
      ? logoOf(held.base64)
      : null;
  } catch {
    return null;
  }
}

export function keepLogo(
  kept: TabStore,
  workspaceId: string,
  version: number,
  base64: string,
): void {
  kept.setItem(
    logoKey(workspaceId),
    JSON.stringify({ version, base64 } satisfies KeptLogo),
  );
}

export function forgetLogo(kept: TabStore, workspaceId: string): void {
  kept.removeItem(logoKey(workspaceId));
}
