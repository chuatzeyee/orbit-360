import { ChangeDetectionStrategy, Component, ElementRef, input, model, viewChild } from '@angular/core';
import { uniqueName } from '../choice/unique-name';
import { IconComponent } from '../icon/icon.component';

/**
 * A search field: a pill input with a search icon, a
 * button that clears it once something is typed, and an optional "/" hint for the key
 * that a page binds to focus it. The label is visible to assistive technology only,
 * because the icon and the placeholder say what the field is for; give a visible label
 * with <app-field> where the search is the point of the page. Escape clears it.
 */
@Component({
  selector: 'app-search-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'search' },
  template: `
    <label class="vh" [attr.for]="id">{{ label() }}</label>
    <app-icon name="search" [size]="18" />
    <input
      #box
      type="search"
      autocomplete="off"
      [id]="id"
      [placeholder]="placeholder()"
      [value]="value()"
      (input)="value.set(box.value)"
      (keydown.escape)="clear()"
    />
    @if (value()) {
      <button type="button" class="icon-btn sm" aria-label="Clear search" (click)="clear(); box.focus()">
        <app-icon name="close" [size]="16" />
      </button>
    } @else if (shortcut()) {
      <kbd aria-hidden="true">/</kbd>
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: min(100%, 240px);
      height: 40px;
      padding: 0 4px 0 14px;
      border-radius: var(--radius-round);
      border: var(--border-control);
      background: var(--paper-raised);
      color: var(--ink-3);
      transition: border-color var(--motion-open) var(--ease);
    }

    :host:hover {
      border-color: var(--ink-3);
    }

    :host:focus-within {
      outline: var(--focus-width) solid var(--focus);
      outline-offset: 1px;
    }

    input {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: 0;
      background: none;
      color: var(--ink);
      font-size: 1rem; /* under 16px, iOS zooms the page on focus */
      appearance: none;
    }

    input:focus-visible {
      outline: none;
    }

    input::-webkit-search-cancel-button {
      display: none;
    }

    kbd {
      display: grid;
      place-items: center;
      width: 22px;
      height: 22px;
      margin-right: 6px;
      border-radius: 6px;
      border: 1px solid var(--rule-2);
      background: var(--paper-sunk);
      font: 600 0.75rem/1 var(--font-body);
      color: var(--ink-3);
    }

    @media (pointer: coarse), (max-width: 899px) {
      :host {
        height: 46px; /* the field inside is then a full 44 */
      }

      /* Clear keeps its 32 pixel disc inside the 44 pixel pill; the tap area grows past it. */
      .icon-btn.sm {
        position: relative;
        width: var(--control-h-sm);
        height: var(--control-h-sm);
      }

      .icon-btn.sm::after {
        content: '';
        position: absolute;
        inset: -6px;
        border-radius: var(--radius-round);
      }
    }
  `,
})
export class SearchFieldComponent {
  readonly label = input.required<string>();
  readonly placeholder = input('Search');
  readonly value = model('');
  /** Shows the "/" hint; the page binds the key. */
  readonly shortcut = input(false);

  protected readonly id = uniqueName('search');
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  /** Puts focus in the field, for a page's "/" key. */
  focus(): void {
    this.box()?.nativeElement.focus();
  }

  protected clear(): void {
    this.value.set('');
  }
}
