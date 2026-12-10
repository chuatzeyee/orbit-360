import { Injectable, signal } from '@angular/core';

/**
 * How the canvas is looked at: its zoom, whether the side panels stand
 * aside, and what it has measured of the page against one screen of the
 * stage. The arithmetic is pure; the injectable only holds the choices, so
 * the bar above the canvas and the canvas agree.
 */

export type Zoom = 'FIT' | number;

const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2] as const;

/** The top and bottom bars of the stage: what a window's height loses before a page is drawn. */
export const STAGE_CHROME = 176;
/** The least a screen of the stage is taken to be, in a very short window. */
const LEAST_SCREEN = 120;
/** A page this little over one screen is not said to overflow. */
const SLACK = 12;

export const scaleOf = (zoom: Zoom, fit: number): number =>
  zoom === 'FIT' ? fit : zoom;

/** The next step in (+1) or out (-1) from what is shown. */
export function zoomedBy(zoom: Zoom, fit: number, by: -1 | 1): number {
  const now = scaleOf(zoom, fit);
  if (by > 0) {
    return STEPS.find((step) => step > now + 0.001) ?? STEPS[STEPS.length - 1];
  }
  return [...STEPS].reverse().find((step) => step < now - 0.001) ?? STEPS[0];
}

/** How far down a page one screen of the stage reaches, in a window of this height. */
export const foldOf = (windowHeight: number): number =>
  Math.max(LEAST_SCREEN, windowHeight - STAGE_CHROME);

/** How many screens a page of this height runs over, to a half; `null` where it fits one. */
export function screensOf(height: number, fold: number): string | null {
  if (height <= fold + SLACK) return null;
  return String(Math.max(1.5, Math.round((height / fold) * 2) / 2));
}

/**
 * The block a split would begin at: in the order of the page, the first
 * from which every block begins below the fold. Never the page's first
 * block, which would leave an empty page behind. Tops and the fold are in
 * the same units.
 */
export function firstBelow(
  order: readonly string[],
  boxes: readonly { readonly id: string; readonly top: number }[],
  fold: number,
): string | null {
  const topOf = (id: string): number | null =>
    boxes.find((box) => box.id === id)?.top ?? null;
  let from = order.length;
  while (from > 0) {
    const top = topOf(order[from - 1]);
    if (top === null || top < fold) break;
    from -= 1;
  }
  return from > 0 && from < order.length ? order[from] : null;
}

@Injectable()
export class CanvasView {
  readonly zoom = signal<Zoom>('FIT');
  /** The scale that fits the page to the room, as the canvas last measured it. */
  readonly fit = signal(0.5);
  /** Whether the two side panels stand aside to give the canvas the width. */
  readonly wide = signal(false);
  /** How many screens the page on the canvas runs over; `null` where it fits one. */
  readonly screens = signal<string | null>(null);

  step(by: -1 | 1): void {
    this.zoom.set(zoomedBy(this.zoom(), this.fit(), by));
  }
}
