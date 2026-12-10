/**
 * The keys of the canvas, as actions. Everything the pointer does on the
 * canvas is listed in `POINTER_ACTIONS` with the key that does the same and
 * the control of the inspector that does the same, so that no action needs
 * a drag or a chord. canvas-keys.spec.ts holds the list to the keys.
 */
export type CanvasAction =
  | { readonly kind: 'MOVE'; readonly by: -1 | 1 }
  | { readonly kind: 'RESIZE'; readonly by: -1 | 1 }
  | { readonly kind: 'ORDER'; readonly by: -1 | 1 }
  | { readonly kind: 'REMOVE' }
  | { readonly kind: 'DUPLICATE' }
  | { readonly kind: 'DESELECT' }
  | { readonly kind: 'ADD' };

export interface KeyPress {
  readonly key: string;
  readonly shiftKey?: boolean;
  readonly altKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
}

/** What a key pressed on a chosen block asks for; `null` where it asks for nothing. */
export function actionOf(press: KeyPress): CanvasAction | null {
  const { key } = press;
  const command = Boolean(press.ctrlKey || press.metaKey);
  const shift = Boolean(press.shiftKey);
  const alt = Boolean(press.altKey);
  if (command) {
    return key.toLowerCase() === 'd' && !shift && !alt
      ? { kind: 'DUPLICATE' }
      : null;
  }
  if (alt) {
    if (key === 'ArrowUp') return { kind: 'ORDER', by: -1 };
    if (key === 'ArrowDown') return { kind: 'ORDER', by: 1 };
    return null;
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const by = key === 'ArrowLeft' ? -1 : 1;
    return shift ? { kind: 'RESIZE', by } : { kind: 'MOVE', by };
  }
  if (shift) return null;
  if (key === 'Delete' || key === 'Backspace') return { kind: 'REMOVE' };
  if (key === 'Escape') return { kind: 'DESELECT' };
  if (key === '/') return { kind: 'ADD' };
  return null;
}

/** One thing the pointer does on the canvas, with the two other ways of doing it. */
export interface PointerAction {
  readonly pointer: string;
  readonly keys: KeyPress;
  /** The action the keys give, by its kind. */
  readonly action: CanvasAction['kind'];
  /** The control of the inspector that does the same. */
  readonly control: string;
}

export const POINTER_ACTIONS: readonly PointerAction[] = [
  {
    pointer: 'Drag a block sideways to move it by columns',
    keys: { key: 'ArrowRight' },
    action: 'MOVE',
    control: 'Column',
  },
  {
    pointer: 'Drag an edge of a block to resize it',
    keys: { key: 'ArrowRight', shiftKey: true },
    action: 'RESIZE',
    control: 'Width',
  },
  {
    pointer: 'Drag a block up or down to move it earlier or later',
    keys: { key: 'ArrowDown', altKey: true },
    action: 'ORDER',
    control: 'Earlier and Later',
  },
  {
    pointer: 'Press the empty page to let go of a block',
    keys: { key: 'Escape' },
    action: 'DESELECT',
    control: 'Show the settings of the page',
  },
  {
    pointer: 'Press Add block',
    keys: { key: '/' },
    action: 'ADD',
    control: 'Add block',
  },
];

/** The keys of a press, as a person reads them: "Shift and Right arrow". */
export function keyWords({ key, shiftKey, altKey, ctrlKey }: KeyPress): string {
  const names: Readonly<Record<string, string>> = {
    ArrowLeft: 'Left arrow',
    ArrowRight: 'Right arrow',
    ArrowUp: 'Up arrow',
    ArrowDown: 'Down arrow',
    '/': 'Slash',
  };
  return [
    ...(ctrlKey ? ['Ctrl'] : []),
    ...(altKey ? ['Alt'] : []),
    ...(shiftKey ? ['Shift'] : []),
    names[key] ?? key,
  ].join(' and ');
}
