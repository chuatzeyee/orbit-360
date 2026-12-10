import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  ListedItemView,
  StrengthsAndAreasBlockView,
} from '@orbit360/contract';
import { uniqueName } from '../../../../shared/ui';
import { BandLabelComponent } from './band-label.component';

/** One list of the block, with its heading and the class the page and its specs find it by. */
interface ListShown {
  readonly kind: 'strengths' | 'areas';
  readonly heading: string;
  readonly items: readonly ListedItemView[];
}

/**
 * The `STRENGTHS_AND_AREAS` block: the items the
 * server listed as strengths and as areas to develop, each with its others' figure as
 * shown and, chosen by band, its band in words beside its colour. Where the
 * template asks, a table of the counts in each map with a total; each count is the
 * number of items listed, so a list, a count and a colour never disagree. Where
 * nothing can be listed, the server's one sentence stands in place of the lists.
 */
@Component({
  selector: 'app-strengths-areas-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BandLabelComponent],
  host: { class: 'card', role: 'region', '[attr.aria-labelledby]': 'id' },
  template: `
    <div class="card-h">
      <h2 class="item" [id]="id">{{ block().title }}</h2>
    </div>
    <div class="card-b">
      @if (block().note; as note) {
        <p class="small note">{{ note }}</p>
      }
      @if (listed()) {
        <div class="lists">
          @for (list of lists(); track list.kind) {
            <section
              [class]="list.kind"
              [attr.aria-labelledby]="id + '-' + list.kind"
            >
              <h3 class="label" [id]="id + '-' + list.kind">
                {{ list.heading }}
              </h3>
              @if (list.items.length) {
                <ul role="list">
                  @for (item of list.items; track item.key) {
                    <li>
                      <span class="name">{{ item.name }}</span
                      ><span class="vh">: </span>
                      <span class="figure">{{ item.others.text }}</span>
                      @if (item.others.band; as band) {
                        <app-band-label [band]="band" />
                      }
                    </li>
                  }
                </ul>
              } @else {
                <p class="small none">None</p>
              }
            </section>
          }
        </div>
      }
      @if (block().countsPerMap; as counts) {
        <div class="tbl-wrap">
          <table class="tbl">
            <caption class="vh">
              Strengths and areas to develop listed in each map
            </caption>
            <thead>
              <tr>
                <th scope="col">Map</th>
                <th scope="col" class="r">Strengths</th>
                <th scope="col" class="r">Areas to develop</th>
                <th scope="col" class="r">Total</th>
              </tr>
            </thead>
            <tbody>
              @for (map of counts; track map.mapKey) {
                <tr>
                  <th scope="row">{{ map.name }}</th>
                  <td class="r">{{ map.strengths }}</td>
                  <td class="r">{{ map.areas }}</td>
                  <td class="r">{{ map.strengths + map.areas }}</td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td class="r">{{ totals().strengths }}</td>
                <td class="r">{{ totals().areas }}</td>
                <td class="r">{{ totals().strengths + totals().areas }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .note {
      margin: 0 0 var(--space-4);
      color: var(--ink-2);
    }

    .lists {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
      gap: var(--space-5);
    }

    ul {
      display: grid;
      gap: var(--space-2);
      margin: var(--space-2) 0 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
      padding-bottom: var(--space-2);
      border-bottom: var(--border-hair);
      overflow-wrap: anywhere;
    }

    .name {
      flex: 1 1 12rem;
      color: var(--ink);
    }

    .figure {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
      color: var(--ink);
    }

    .none {
      color: var(--ink-2);
    }

    .tbl-wrap {
      margin-top: var(--space-5);
    }
  `,
})
export class StrengthsAreasBlockComponent {
  readonly block = input.required<StrengthsAndAreasBlockView>();

  protected readonly id = uniqueName('strengths-areas');

  protected readonly lists = computed((): readonly ListShown[] => [
    {
      kind: 'strengths',
      heading: 'Strengths',
      items: this.block().strengths,
    },
    { kind: 'areas', heading: 'Areas to develop', items: this.block().areas },
  ]);

  /** Lists are drawn unless both are empty. */
  protected readonly listed = computed(
    () => this.block().strengths.length + this.block().areas.length > 0,
  );

  protected readonly totals = computed(() =>
    (this.block().countsPerMap ?? []).reduce(
      (sum, map) => ({
        strengths: sum.strengths + map.strengths,
        areas: sum.areas + map.areas,
      }),
      { strengths: 0, areas: 0 },
    ),
  );
}
