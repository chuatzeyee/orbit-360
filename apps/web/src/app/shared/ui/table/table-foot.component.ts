import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

const NO_BREAK_SPACE = '\u00a0';

/**
 * The foot of a table: how many rows are shown out of how many and, where
 * there is more than one page, the page before and the page after. Without a page size
 * it offers no paging, and a link to the full list may be projected in its place.
 */
@Component({
  selector: 'app-table-foot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'tbl-foot' },
  template: `
    <p class="tbl-count">Showing {{ count() }}{{ order() ? ', ' + order() : '' }}</p>
    <ng-content />
    @if (pages() > 1) {
      <nav class="tbl-pages" aria-label="Pages">
        @if (page() > 1) {
          <button type="button" class="btn secondary sm" (click)="pageChange.emit(page() - 1)">
            <app-icon name="chevron-left" [size]="16" />Previous<span class="vh"> page</span>
          </button>
        }
        <span class="tbl-page">{{ position() }}</span>
        @if (page() < pages()) {
          <button type="button" class="btn secondary sm" (click)="pageChange.emit(page() + 1)">
            Next<span class="vh"> page</span><app-icon name="chevron-right" [size]="16" />
          </button>
        }
      </nav>
    }
  `,
})
export class TableFootComponent {
  /** The rows on this page, and the rows there are in all. */
  readonly shown = input.required<number>();
  readonly total = input.required<number>();
  /** The order of the rows, in words: "most surveys first". */
  readonly order = input('');
  /** The page shown, counted from 1, and the most rows a page holds. */
  readonly page = input(1);
  readonly pageSize = input<number>();
  readonly pageChange = output<number>();

  protected readonly pages = computed(() => {
    const size = this.pageSize();
    return size && size > 0 ? Math.ceil(this.total() / size) : 1;
  });
  protected readonly count = computed(() => [this.shown(), 'of', this.total()].join(NO_BREAK_SPACE));
  protected readonly position = computed(() =>
    ['Page', this.page(), 'of', this.pages()].join(NO_BREAK_SPACE),
  );
}
