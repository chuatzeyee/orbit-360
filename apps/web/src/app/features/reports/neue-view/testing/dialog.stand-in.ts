// Test support. The unit runner's dialog has no showModal and no close. Specs of the
// stage install this stand-in: showModal sets `open`; close removes it and tells
// whoever listens. Nothing in the application imports it.

const METHODS = ['showModal', 'close'] as const;

/** Installs HTMLDialogElement.prototype.showModal and close. */
export function standInForDialog(): { restore(): void } {
  const prototype = HTMLDialogElement.prototype;
  const before = METHODS.map((name) =>
    Object.getOwnPropertyDescriptor(prototype, name),
  );
  const install = (name: (typeof METHODS)[number], value: unknown): void => {
    Object.defineProperty(prototype, name, {
      value,
      configurable: true,
      writable: true,
    });
  };

  install('showModal', function showModal(this: HTMLDialogElement): void {
    this.setAttribute('open', '');
  });
  install('close', function close(this: HTMLDialogElement): void {
    if (!this.hasAttribute('open')) {
      return;
    }
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  });

  return {
    restore(): void {
      METHODS.forEach((name, at) => {
        const descriptor = before[at];
        if (descriptor) {
          Object.defineProperty(prototype, name, descriptor);
        } else {
          Reflect.deleteProperty(prototype, name);
        }
      });
    },
  };
}
