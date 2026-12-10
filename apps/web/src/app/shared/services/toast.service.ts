import { Injectable, signal } from '@angular/core';

export type ToastKind = 'confirmation' | 'failure';

export interface Toast {
  readonly id: number;
  readonly kind: ToastKind;
  /** One sentence. A failure also says what to do next. */
  readonly text: string;
}

const STAY_MS = 5000;
const MOST_AT_ONCE = 3;

/**
 * Toasts say that something happened away from where the person is looking. A confirmation leaves after 5 seconds, waiting while the
 * pointer or focus is on it; a failure stays until it is closed. At most three are
 * shown, the newest last. A toast is never the only record of a failure that stops the
 * person, and is not used for the saving of a form.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly list = signal<readonly Toast[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private nextId = 0;

  readonly toasts = this.list.asReadonly();

  confirm(sentence: string): void {
    this.add('confirmation', sentence);
  }

  fail(sentence: string): void {
    this.add('failure', sentence);
  }

  dismiss(id: number): void {
    this.hold(id);
    this.list.update((toasts) => toasts.filter((toast) => toast.id !== id));
  }

  /** The pointer or focus is on the toast: it does not leave. */
  hold(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
  }

  /** The pointer and focus have left: a confirmation leaves 5 seconds from now. */
  release(id: number): void {
    this.hold(id);
    const toast = this.list().find((candidate) => candidate.id === id);
    if (toast?.kind === 'confirmation') {
      this.timers.set(
        id,
        setTimeout(() => this.dismiss(id), STAY_MS),
      );
    }
  }

  /** @deprecated Use `confirm` with one sentence. Kept until the last screen of the first build is moved. */
  success(summary: string, detail?: string): void {
    this.confirm(sentence(summary, detail));
  }

  /** @deprecated Use `confirm` with one sentence. */
  info(summary: string, detail?: string): void {
    this.confirm(sentence(summary, detail));
  }

  /** @deprecated Use `fail` with a sentence that says what to do next. */
  warn(summary: string, detail?: string): void {
    this.fail(sentence(summary, detail));
  }

  /** @deprecated Use `fail` with a sentence that says what to do next. */
  error(summary: string, detail?: string): void {
    this.fail(sentence(summary, detail));
  }

  private add(kind: ToastKind, text: string): void {
    const id = this.nextId++;
    const all = [...this.list(), { id, kind, text }];
    for (const oldest of all.slice(0, -MOST_AT_ONCE)) this.hold(oldest.id);
    this.list.set(all.slice(-MOST_AT_ONCE));
    this.release(id);
  }
}

/** The first build's summary and detail, read as one piece of text. */
function sentence(summary: string, detail?: string): string {
  return detail ? `${summary}. ${detail}` : summary;
}
