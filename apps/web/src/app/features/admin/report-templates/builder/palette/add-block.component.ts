import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  model,
  signal,
} from '@angular/core';
import type { StoredDesignBlockKind } from '@orbit360/contract';
import {
  DialogComponent,
  IconComponent,
  SearchFieldComponent,
} from '../../../../../shared/ui';
import { BuilderActions } from '../builder.actions';
import { KIND_GLYPHS, KIND_ICONS } from '../inspector/inspector.component';
import { GlyphComponent } from '../ui/glyph.component';
import { BLOCK_KINDS, BLOCK_PURPOSES, BUILDER } from '../words';

const ALL_KINDS = Object.keys(BLOCK_KINDS) as StoredDesignBlockKind[];

/**
 * The blocks that can be added: every kind with what it shows, found by
 * typing. A press adds the block after the one chosen and closes the list.
 */
@Component({
  selector: 'app-add-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, GlyphComponent, IconComponent, SearchFieldComponent],
  template: `
    <app-dialog
      [(open)]="open"
      [heading]="words.addBlock"
      confirmLabel="Close"
      [backLabel]="null"
      kind="primary"
      [closeOnScrim]="true"
      (confirmed)="open.set(false)"
    >
      <!-- Keys of the list: Escape closes, Down goes from the search into the list, Enter in the search adds the first found. -->
      <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus, @angular-eslint/template/click-events-have-key-events -->
      <div class="find" (keydown)="key($event)">
        <app-search-field
          [label]="words.searchBlocks"
          [value]="search()"
          (valueChange)="search.set($event)"
        />
      </div>
      <ul class="kinds" role="list" (keydown.escape)="open.set(false)">
        @for (kind of found(); track kind) {
          <li>
            <button type="button" class="kind" (click)="add(kind)">
              <span class="tile sm t-royal">
                @if (icons[kind]; as icon) {
                  <app-icon [name]="icon" [size]="16" />
                } @else if (glyphs[kind]; as glyph) {
                  <app-glyph [name]="glyph" [size]="16" />
                }
              </span>
              <span class="text">
                <span class="name">{{ kinds[kind] }}</span>
                <span class="purpose">{{ purposes[kind] }}</span>
              </span>
            </button>
          </li>
        } @empty {
          <li class="none">{{ words.noBlockFound }}</li>
        }
      </ul>
    </app-dialog>
  `,
  styles: `
    .find {
      margin-top: var(--space-3);
    }

    .kinds {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-2);
      margin: var(--space-3) 0 var(--space-4);
      padding: 2px;
      list-style: none;
      /* whole rows: six of them, or four in a low window */
      max-height: 380px;
      overflow-y: auto;
      scroll-snap-type: y proximity;
      scroll-padding: 2px;

      @media (max-height: 760px) {
        max-height: 252px;
      }

      > li {
        scroll-snap-align: start;
      }
    }

    .kind {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      width: 100%;
      height: 100%;
      min-height: 56px;
      padding: var(--space-2) var(--space-3);
      border: var(--border-hair);
      border-radius: var(--radius-sm);
      background: var(--paper-raised);
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .kind:hover {
      border-color: var(--royal);
      background: var(--royal-wash);
    }

    .kind:focus-visible {
      outline: var(--focus-width) solid var(--focus);
      outline-offset: 2px;
    }

    .text {
      display: grid;
      min-width: 0;
    }

    .name {
      font: var(--type-small);
      font-weight: 600;
      color: var(--ink);
    }

    .purpose {
      font: var(--type-xs);
      color: var(--ink-3);
    }

    .none {
      grid-column: 1 / -1;
      padding: var(--space-5) 0;
      font: var(--type-small);
      color: var(--ink-3);
      text-align: center;
    }
  `,
})
export class AddBlockComponent {
  readonly open = model(false);

  private readonly actions = inject(BuilderActions);
  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly words = BUILDER;
  protected readonly kinds = BLOCK_KINDS;
  protected readonly purposes = BLOCK_PURPOSES;
  protected readonly icons = KIND_ICONS;
  protected readonly glyphs = KIND_GLYPHS;
  protected readonly search = signal('');

  protected readonly found = computed(() => {
    const asked = this.search().trim().toLowerCase();
    return ALL_KINDS.filter(
      (kind) =>
        asked === '' ||
        BLOCK_KINDS[kind].toLowerCase().includes(asked) ||
        BLOCK_PURPOSES[kind].toLowerCase().includes(asked),
    );
  });

  protected key(event: KeyboardEvent): void {
    const [first] = this.found();
    if (event.key === 'Escape') {
      this.open.set(false);
    } else if (event.key === 'Enter' && first) {
      event.preventDefault();
      this.add(first);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.host.querySelector<HTMLElement>('.kind')?.focus();
    }
  }

  protected add(kind: StoredDesignBlockKind): void {
    this.actions.addBlock(kind);
    this.search.set('');
    this.open.set(false);
  }
}
