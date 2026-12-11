import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { assistPrompts } from '@orbit360/engine';
import { DialogComponent, IconComponent } from '../ui';

/** One thing asked before a prompt is written. */
export interface PromptField {
  readonly key: string;
  readonly label: string;
  readonly kind: 'text' | 'number';
  readonly value: string;
  /** Nothing is copied while this field is empty. */
  readonly required?: boolean;
}

/** How text reaches the clipboard. Replaced in tests. */
export type CopyText = (text: string) => Promise<void>;

/**
 * Two buttons for work done with a model of the person's own choosing,
 * outside Orbit: one copies a prompt written from a few fields, the other
 * takes the result as pasted text and hands it to the page's own check.
 * Orbit calls no model and sends this text nowhere.
 */
@Component({
  selector: 'app-prompt-paste',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, IconComponent],
  template: `
    <button type="button" class="btn quiet sm" (click)="open('PROMPT')">
      <app-icon name="copy" [size]="16" />Copy a prompt
    </button>
    <button type="button" class="btn quiet sm" (click)="open('PASTE')">
      <app-icon name="download" [size]="16" />Paste the result
    </button>

    <app-dialog
      heading="Copy a prompt"
      backLabel="Close"
      [confirmLabel]="copied() ? 'Copied' : 'Copy'"
      [open]="shown() === 'PROMPT'"
      (openChange)="$event || shown.set(null)"
      (confirmed)="copy()"
    >
      <div class="form">
        @for (field of fields(); track field.key) {
          <label>
            <span>{{ field.label }}</span>
            <input
              [type]="field.kind"
              autocomplete="off"
              [attr.maxlength]="limit"
              [value]="valueOf(field)"
              (input)="set(field.key, $event)"
            />
          </label>
        }
        <p class="rule" [class.bad]="stop()" [attr.role]="stop() ? 'alert' : null">
          {{ stop() || 'No names of people' }}
        </p>
      </div>
    </app-dialog>

    <app-dialog
      heading="Paste the result"
      confirmLabel="Use"
      backLabel="Close"
      [open]="shown() === 'PASTE'"
      (openChange)="$event || shown.set(null)"
      (confirmed)="use()"
    >
      <div class="form">
        <textarea
          rows="8"
          aria-label="Result"
          spellcheck="false"
          [value]="pasted()"
          (input)="pasted.set($any($event.target).value)"
        ></textarea>
        @if (replaces()) {
          <p class="rule">{{ replaces() }}</p>
        }
        @if (problems().length) {
          <ul class="problems" role="alert">
            @for (problem of problems(); track $index) {
              <li>{{ problem }}</li>
            }
          </ul>
        }
      </div>
    </app-dialog>
  `,
  styles: `
    :host {
      display: contents;
    }
    .form {
      display: grid;
      gap: var(--space-3);
      min-width: min(28rem, 80vw);
    }
    label {
      display: grid;
      gap: var(--space-1);
    }
    label span {
      font: var(--type-label);
    }
    input,
    textarea {
      min-height: var(--control-h);
      padding: var(--space-2) var(--space-3);
      border: var(--border-control);
      border-radius: var(--radius-control);
      background: var(--paper);
      color: var(--ink);
      font: inherit;
    }
    textarea {
      font: var(--type-small);
      font-family: ui-monospace, monospace;
      resize: vertical;
    }
    .rule {
      margin: 0;
      color: var(--ink-3);
      font: var(--type-small);
    }
    .rule.bad {
      color: var(--bad);
    }
    .problems {
      display: grid;
      gap: var(--space-1);
      max-height: 10rem;
      margin: 0;
      padding-left: var(--space-5);
      overflow: auto;
      color: var(--bad);
      font: var(--type-small);
    }
  `,
})
export class PromptPasteComponent {
  readonly fields = input.required<readonly PromptField[]>();
  /** The prompt, from the fields as typed. */
  readonly promptOf = input.required<(values: Readonly<Record<string, string>>) => string>();
  /** Takes the pasted text; answers with what is wrong with it, or nothing once it is used. */
  readonly take = input.required<(text: string) => readonly string[]>();
  /** A sentence where using the result replaces work that cannot be brought back. */
  readonly replaces = input('');
  readonly copier = input<CopyText>((text) => navigator.clipboard.writeText(text));
  /** What else is wrong with the fields as typed, as a label line; '' where nothing is. */
  readonly refuse = input<(values: Readonly<Record<string, string>>) => string>(
    () => '',
  );

  protected readonly limit = assistPrompts.PROMPT_LIMITS.field;
  protected readonly shown = signal<'PROMPT' | 'PASTE' | null>(null);
  protected readonly values = signal<Readonly<Record<string, string>>>({});
  protected readonly copied = signal(false);
  protected readonly pasted = signal('');
  protected readonly problems = signal<readonly string[]>([]);

  private readonly typed = computed(() => ({
    ...Object.fromEntries(this.fields().map(({ key, value }) => [key, value])),
    ...this.values(),
  }));
  /** A field seems to name a person: nothing is copied until it does not. */
  protected readonly named = computed(() =>
    Object.values(this.typed()).some(assistPrompts.namesAPerson),
  );

  /** Copy was pressed: from then an empty field is said. */
  private readonly tried = signal(false);
  /** Why nothing is copied, as a label line; '' where the prompt can be copied. */
  protected readonly stop = computed(() => {
    if (this.named()) {
      return 'No names of people';
    }
    const typed = this.typed();
    const refused = this.refuse()(typed);
    if (refused) {
      return refused;
    }
    const missing = this.fields().find(
      ({ key, required }) => required && (typed[key] ?? '').trim() === '',
    );
    return missing && this.tried() ? `${missing.label} needed` : '';
  });
  private readonly blocked = computed(
    () =>
      this.named() ||
      this.refuse()(this.typed()) !== '' ||
      this.fields().some(
        ({ key, required }) =>
          required && (this.typed()[key] ?? '').trim() === '',
      ),
  );

  protected valueOf(field: PromptField): string {
    return this.typed()[field.key] ?? field.value;
  }

  protected open(which: 'PROMPT' | 'PASTE'): void {
    this.copied.set(false);
    this.tried.set(false);
    this.problems.set([]);
    this.shown.set(which);
  }

  protected set(key: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.values.update((values) => ({ ...values, [key]: value }));
    this.copied.set(false);
  }

  protected async copy(): Promise<void> {
    this.tried.set(true);
    if (this.blocked()) {
      return;
    }
    try {
      await this.copier()(this.promptOf()(this.typed()));
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }

  protected use(): void {
    const problems = this.take()(this.pasted());
    this.problems.set(problems);
    if (problems.length === 0) {
      this.pasted.set('');
      this.shown.set(null);
    }
  }
}
