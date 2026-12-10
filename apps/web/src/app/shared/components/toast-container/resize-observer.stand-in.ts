// Test support. The unit runner's document has no layout and no ResizeObserver, so
// tests that render the toast outlet install this stand-in. Nothing in the application
// imports it.

export interface ResizeObserverStandIn {
  /** Gives the observed element a height and tells whoever observes it. */
  resizeTo(height: number): void;
  /** Whether anything is still being observed. */
  observing(): boolean;
}

/** Installs a ResizeObserver that reports only when the test says the size has changed. */
export function standInForResizeObserver(): ResizeObserverStandIn {
  const observed = new Map<Element, () => void>();

  class StandIn {
    private readonly targets: Element[] = [];

    constructor(private readonly report: () => void) {}

    observe(target: Element): void {
      this.targets.push(target);
      observed.set(target, this.report);
    }

    unobserve(target: Element): void {
      observed.delete(target);
    }

    disconnect(): void {
      this.targets.forEach((target) => observed.delete(target));
    }
  }
  globalThis.ResizeObserver = StandIn as unknown as typeof ResizeObserver;

  return {
    resizeTo(height) {
      observed.forEach((report, target) => {
        Object.defineProperty(target, 'offsetHeight', { configurable: true, value: height });
        report();
      });
    },
    observing: () => observed.size > 0,
  };
}
