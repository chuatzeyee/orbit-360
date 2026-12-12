import type { Signal } from '@angular/core';

/** What the wizard asks of the step it shows. */
export interface WizardStep {
  /** There is something to carry on with: the step is done, or what it holds can be saved. */
  readonly ready: Signal<boolean>;
  /** A save is in flight. */
  readonly busy: Signal<boolean>;
  /** Saves what the step holds. True when the wizard may move on. */
  carryOn(): Promise<boolean>;
  /** The step is being skipped: what it would lose by that, it keeps. */
  passOver?(): Promise<void>;
}
