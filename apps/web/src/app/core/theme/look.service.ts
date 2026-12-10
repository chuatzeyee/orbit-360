import { Injectable, computed, signal } from '@angular/core';

/**
 * The looks under comparison: Luminous (the default), Instrument, and Instrument x
 * Luminous (Instrument's structure in Luminous's colours).
 */
export type Look = 'luminous' | 'instrument' | 'instrument-luminous';

/** The key the look is kept under in the browser, beside the theme's. */
export const LOOK_KEY = 'orbit360.look';

const LOOKS: readonly Look[] = [
  'luminous',
  'instrument',
  'instrument-luminous',
];

/**
 * Owns the look once the application has started; public/look-init.js applies the same
 * rule before the first paint. The look is a token swap on `data-look`: Luminous leaves
 * the attribute off, the others set it to their name. It is independent of the theme, so
 * each look has a light and a dark side. Temporary, for an A/B comparison of the looks.
 */
@Injectable({ providedIn: 'root' })
export class LookService {
  private readonly stored = signal<Look | null>(readLook());

  /** The look in force: Luminous when nothing is stored. */
  readonly look = computed<Look>(() => this.stored() ?? 'luminous');

  /** The look that follows in the round, for a control that offers one step at a time. */
  readonly next = computed<Look>(() => after(this.look()));

  constructor() {
    this.apply();
  }

  /** Shows the look at once and remembers it. */
  choose(look: Look): void {
    this.stored.set(look);
    quietly(() => localStorage.setItem(LOOK_KEY, look));
    this.apply();
  }

  /** Switches to the next look of the round. */
  toggle(): void {
    this.choose(this.next());
  }

  private apply(): void {
    const root = document.documentElement;
    const look = this.look();
    if (look === 'luminous') root.removeAttribute('data-look');
    else root.setAttribute('data-look', look);
  }
}

function after(look: Look): Look {
  return LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length];
}

function readLook(): Look | null {
  const stored = quietly(() => localStorage.getItem(LOOK_KEY));
  return LOOKS.find((look) => look === stored) ?? null;
}

/** Storage may be refused: the look then holds for the visit and no error is shown. */
function quietly<T>(read: () => T): T | null {
  try {
    return read();
  } catch {
    return null;
  }
}
