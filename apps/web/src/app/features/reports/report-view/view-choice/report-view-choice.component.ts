import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  viewChildren,
} from '@angular/core';
import { NEUE_WORDS } from '../../neue-view/neue.words';
import {
  type ReportView,
  ReportViewChoiceService,
} from './report-view-choice.service';

interface Option {
  readonly view: ReportView;
  readonly label: string;
}

const OPTIONS: readonly Option[] = [
  { view: 'web', label: NEUE_WORDS.web },
  { view: 'neue', label: NEUE_WORDS.view },
];

const WEB_AT = OPTIONS.findIndex((option) => option.view === 'web');
const NEUE_AT = OPTIONS.findIndex((option) => option.view === 'neue');

/**
 * The view control of the report page: a segmented control, Web /
 * Neue, as a radio group named "Report view". Built like the look control, so the
 * keyboard works the same way: one tab stop, and the arrows move and choose, except
 * towards Neue, where an arrow only moves and a press chooses. It is
 * product chrome, drawn in the tokens of the look in force, whichever view is shown.
 * The control gives its Neue button to the
 * choice service as the anchor Neue opens out of and folds back into, and takes focus
 * back to Web when Neue closes while that button holds it, or while nothing does (a
 * Neue that an address opened has no control to give focus back to).
 */
@Component({
  selector: 'app-report-view-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="seg" role="radiogroup" [attr.aria-label]="words.viewChoice">
      @for (option of options; track option.view; let i = $index) {
        <button
          #option
          type="button"
          role="radio"
          [attr.aria-checked]="service.view() === option.view"
          [tabindex]="stop(option, i) ? 0 : -1"
          (click)="service.choose(option.view, true)"
          (keydown)="pressed($event, i)"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .seg {
      display: flex;
      gap: 2px;
      padding: 3px;
      border: var(--border-hair);
      border-radius: var(--radius-round);
      background: var(--paper-sunk);
    }
    button {
      flex: 1;
      min-height: 32px;
      padding: 6px 12px;
      border: 0;
      border-radius: var(--radius-round);
      background: none;
      color: var(--ink-3);
      font: var(--type-xs);
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      transition:
        background var(--motion-open),
        color var(--motion-open);
    }
    button:hover {
      color: var(--ink);
    }
    button:focus-visible {
      outline: var(--focus-width) solid var(--focus);
      outline-offset: -2px;
    }
    button[aria-checked='true'] {
      background: var(--paper-raised);
      color: var(--ink);
      box-shadow: var(--shadow-1);
    }
  `,
})
export class ReportViewChoiceComponent {
  protected readonly service = inject(ReportViewChoiceService);
  protected readonly options = OPTIONS;
  protected readonly words = NEUE_WORDS;
  private readonly buttons =
    viewChildren<ElementRef<HTMLButtonElement>>('option');

  constructor() {
    const button = (at: number) => this.buttons()[at]?.nativeElement ?? null;
    effect(() => this.service.anchor.set(button(NEUE_AT)));
    let was = this.service.view();
    effect(() => {
      const view = this.service.view();
      const from = was;
      was = view;
      if (view !== 'web') return;
      const neue = button(NEUE_AT);
      const held = document.activeElement;
      // A Neue that an address opened leaves focus nowhere when it closes.
      const nowhere = held === null || held === document.body;
      if ((neue && held === neue) || (from === 'neue' && nowhere)) {
        button(WEB_AT)?.focus();
      }
    });
    inject(DestroyRef).onDestroy(() => this.service.anchor.set(null));
  }

  /** The chosen option holds the tab stop; the first does when the view is not offered here. */
  protected stop(option: Option, at: number): boolean {
    const view = this.service.view();
    return (
      view === option.view ||
      (at === 0 && !OPTIONS.some((other) => other.view === view))
    );
  }

  protected pressed(event: KeyboardEvent, at: number): void {
    const last = OPTIONS.length - 1;
    const to: Record<string, number> = {
      ArrowRight: at === last ? 0 : at + 1,
      ArrowDown: at === last ? 0 : at + 1,
      ArrowLeft: at === 0 ? last : at - 1,
      ArrowUp: at === 0 ? last : at - 1,
      Home: 0,
      End: last,
    };
    const next = to[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (next !== NEUE_AT) {
      // Neue opens over the whole page and takes the focus: an arrow only moves to it,
      // and a press (Enter, Space, the pointer) opens it.
      this.service.choose(OPTIONS[next].view, true);
    }
    this.buttons()[next]?.nativeElement.focus();
  }
}
