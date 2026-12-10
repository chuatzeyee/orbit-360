// Test support. The unit runner's document has no Web Animations: no animate() on an
// element, no Animation, no KeyframeEffect and no timeline. Specs of the engine, the
// stage and the takeover install this stand-in, which records what is asked and ends
// it when told. Nothing in the application imports it.

type Frames = Keyframe[] | PropertyIndexedKeyframes | null;
type Options = number | KeyframeAnimationOptions | undefined;
type Listener = (event: Event) => void;

export interface AnimateCall {
  readonly target: Element;
  readonly frames: unknown;
  readonly options: KeyframeAnimationOptions;
}

export interface AnimateStandIn {
  /** Every animation asked for, in order: by animate() on an element, or by a constructed effect. */
  readonly calls: readonly AnimateCall[];
  /** Ends every animation that is running or paused, and what those start as they end. */
  finishAll(): void;
  /** Puts back what the document had. */
  restore(): void;
}

const optionsOf = (options: Options): KeyframeAnimationOptions =>
  typeof options === 'number' ? { duration: options } : (options ?? {});

/** Installs Element.prototype.animate, Animation, KeyframeEffect and document.timeline. */
export function standInForAnimate(): AnimateStandIn {
  const calls: AnimateCall[] = [];
  const live = new Set<FakeAnimation>();

  class FakeEffect {
    constructor(
      readonly target: Element,
      readonly frames: Frames,
      options?: Options,
    ) {
      this.options = optionsOf(options);
      calls.push({ target, frames, options: this.options });
    }
    readonly options: KeyframeAnimationOptions;
    getKeyframes(): unknown {
      return this.frames;
    }
    getTiming(): KeyframeAnimationOptions {
      return this.options;
    }
    getComputedTiming(): KeyframeAnimationOptions {
      return this.options;
    }
  }

  class FakeAnimation {
    playState: AnimationPlayState = 'idle';
    playbackRate = 1;
    currentTime: number | null = null;
    onfinish: Listener | null = null;
    oncancel: Listener | null = null;
    finished!: Promise<FakeAnimation>;
    private settle!: {
      resolve: (animation: FakeAnimation) => void;
      reject: (reason: unknown) => void;
    };
    private readonly listeners = new Map<string, Set<Listener>>();

    constructor(
      readonly effect: FakeEffect | null = null,
      readonly timeline: unknown = null,
    ) {
      this.renew();
    }

    addEventListener(type: string, listener: Listener): void {
      const known = this.listeners.get(type) ?? new Set<Listener>();
      known.add(listener);
      this.listeners.set(type, known);
    }

    removeEventListener(type: string, listener: Listener): void {
      this.listeners.get(type)?.delete(listener);
    }

    play(): void {
      this.playState = 'running';
      live.add(this);
    }

    pause(): void {
      this.playState = 'paused';
      live.add(this);
    }

    reverse(): void {
      this.playbackRate = -this.playbackRate;
      this.play();
    }

    finish(): void {
      if (this.playState === 'finished') {
        return;
      }
      this.playState = 'finished';
      live.delete(this);
      this.tell('finish', this.onfinish);
      this.settle.resolve(this);
    }

    cancel(): void {
      const was = this.playState;
      this.playState = 'idle';
      this.currentTime = null;
      live.delete(this);
      if (was === 'idle') {
        return;
      }
      // As a browser does: the promise is rejected and marked as handled, then renewed.
      this.finished.catch(() => undefined);
      this.settle.reject(new DOMException('cancelled', 'AbortError'));
      this.renew();
      this.tell('cancel', this.oncancel);
    }

    commitStyles(): void {
      // Nothing is drawn, so nothing is committed.
    }

    persist(): void {
      // Nothing is replaced, so nothing is kept.
    }

    private tell(type: string, handler: Listener | null): void {
      const event = new Event(type);
      handler?.(event);
      [...(this.listeners.get(type) ?? [])].forEach((listener) =>
        listener(event),
      );
    }

    private renew(): void {
      this.finished = new Promise<FakeAnimation>((resolve, reject) => {
        this.settle = { resolve, reject };
      });
    }
  }

  function animate(this: Element, frames: Frames, options?: Options) {
    const animation = new FakeAnimation(new FakeEffect(this, frames, options));
    animation.play();
    return animation;
  }

  const installed: readonly (readonly [object, string, unknown])[] = [
    [Element.prototype, 'animate', animate],
    [globalThis, 'Animation', FakeAnimation],
    [globalThis, 'KeyframeEffect', FakeEffect],
    [document, 'timeline', { currentTime: 0 }],
  ];
  const before = installed.map(([holder, name]) =>
    Object.getOwnPropertyDescriptor(holder, name),
  );
  for (const [holder, name, value] of installed) {
    Object.defineProperty(holder, name, {
      value,
      configurable: true,
      writable: true,
    });
  }

  return {
    calls,
    finishAll(): void {
      // What a finished animation starts is ended too; a chain that never ends is a fault of the spec.
      for (let round = 0; live.size > 0; round += 1) {
        if (round > 1000) {
          throw new Error('the animations never came to an end');
        }
        [...live].forEach((animation) => animation.finish());
      }
    },
    restore(): void {
      installed.forEach(([holder, name], at) => {
        const descriptor = before[at];
        if (descriptor) {
          Object.defineProperty(holder, name, descriptor);
        } else {
          Reflect.deleteProperty(holder, name);
        }
      });
    },
  };
}
