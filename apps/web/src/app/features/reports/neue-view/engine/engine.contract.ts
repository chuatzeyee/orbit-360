// The contract of Neue's motion engine: what the stage, the takeover and a scene's own
// entrances compile against. Types only; nothing here runs. The engine is plain
// TypeScript fed by the attributes a scene's template writes, and it holds no number of
// its own: every duration, curve and stagger is a stage token, read once.

/** The motion tokens of the stage: durations and the stagger in ms, curves as cubic-bezier(...) text. */
export interface MotionTokens {
  readonly micro: number;
  readonly exit: number;
  readonly short: number;
  readonly long: number;
  readonly back: number;
  readonly line: number;
  readonly stage: number;
  readonly draw: number;
  readonly dwell: number;
  readonly step: number;
  readonly fade: number;
  readonly arrive: string;
  readonly leave: string;
  readonly travel: string;
  readonly spring: string;
}

/** A curve read both ways: progress at a share of the time, and the share of the time at a progress. */
export interface Curve {
  at(x: number): number;
  when(p: number): number;
}

/** Where the strip draws one page's tick. */
export interface Bar {
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
  readonly cx: number;
  readonly cy: number;
}

export interface KindContext {
  readonly t: MotionTokens;
  readonly travel: Curve;
  /** From now: when the scene's first thing may move. */
  readonly base: number;
  /** From now: when the field has covered the stage. */
  readonly clear: number;
  /** Queues an animation on el, or on its parts when something inside el is being carried in. Defaults: fill 'backwards', easing t.arrive. */
  add(
    el: Element | null,
    frames: Keyframe[] | PropertyIndexedKeyframes,
    options: KeyframeAnimationOptions,
  ): void;
  /** Queues an animation on exactly el. */
  raw(
    el: Element | null,
    frames: Keyframe[] | PropertyIndexedKeyframes,
    options: KeyframeAnimationOptions,
  ): void;
  carried(el: Element): boolean;
  later(run: () => void, ms: number): void;
  /** Where the strip draws page i, or null when the strip is not on stage. */
  tickBar(i: number): Bar | null;
  /** The centre of the switch during a takeover. */
  readonly origin: { readonly x: number; readonly y: number } | null;
}

export interface Kind {
  /** Layout reads only. Called for every element of the scene before anything is animated. */
  measure?(el: HTMLElement, ctx: KindContext): unknown;
  /** Queues the element's animations through ctx; returns when the last one ends, from now. No layout read here. */
  plan(
    el: HTMLElement,
    at: number,
    ctx: KindContext,
    measured: unknown,
  ): number;
}

export type Kinds = Readonly<Record<string, Kind>>;

export type MoveExtras = (
  ctx: Pick<KindContext, 't' | 'tickBar'>,
) => readonly Animation[];

export interface Dwell {
  pause(): void;
  play(): void;
  cancel(): void;
}

export interface NeueEngine {
  readonly t: MotionTokens;
  reduced(): boolean;
  /** Plays a scene's entrance; returns when it ends, from now; 0 under reduced motion. */
  enter(
    scene: HTMLElement,
    options: {
      readonly kinds: Kinds;
      readonly base?: number;
      readonly clear?: number;
      readonly carried?: ReadonlySet<Element>;
      /** The centre of the switch, for a takeover's own entrance; a kind reads it as ctx.origin. */
      readonly origin?: { readonly x: number; readonly y: number } | null;
    },
  ): number;
  settle(scene: HTMLElement): void;
  /** One move between two scenes that are both laid out. `done` resolves when the stage may drop `from`. */
  move(m: {
    readonly from: HTMLElement;
    readonly to: HTMLElement;
    readonly dir: 1 | -1;
    readonly kinds: Kinds;
    readonly chrome: HTMLElement;
    readonly ghost: HTMLElement | null;
    readonly extras?: MoveExtras;
  }): { readonly done: Promise<void>; readonly entranceEnd: number };
  /** Ends whatever move is running, at rest, and resolves its `done`. */
  finish(): void;
  /** `ms` is how long the page holds; the token's hold where it is not given. */
  dwell(run: HTMLElement, lead: number, ended: () => void, ms?: number): Dwell;
  after(ms: number, run: () => void): { cancel(): void };
  tickBar(i: number): Bar | null;
  /** Ends the move at rest, cancels every dwell and every after(), removes every listener the engine added. No callback runs after it. */
  destroy(): void;
}

export interface Takeover {
  /** Beats 1 and 2; beat 2 waits for `ready` (the stage's faces). Resolves with the splash's section for the stage to move from (beat 3) and the ring's flight, or nulls where there is no splash. */
  open(
    origin: DOMRect | null,
    ready?: Promise<void>,
  ): Promise<{
    readonly from: HTMLElement | null;
    readonly extras: MoveExtras | null;
  }>;
  /** Folds the stage back into origin; resolves when the dialog may close. */
  close(origin: DOMRect | null): Promise<void>;
  /** Cancels everything, leaves no splash, resolves what is pending. Also what the component does when it is destroyed. */
  settle(): void;
}
