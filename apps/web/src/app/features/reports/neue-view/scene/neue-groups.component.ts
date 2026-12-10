// The table of who answered: a row a rater group, a tick a response, the count as a
// figure that counts up. A group that is not shown, or that did not respond, has its
// words in the figure's place, with no tick and nothing to count.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  input,
} from '@angular/core';
import { NeueCountComponent } from './neue-count.component';
import { NeueTicksComponent } from './neue-ticks.component';

/** One row of the table. */
export interface GroupsRow {
  readonly group: string;
  readonly label: string;
  readonly state: 'shown' | 'withheld' | 'none';
  readonly count: string;
  readonly detail: string | null;
  readonly ticks: number | null;
  readonly carry: string;
}

@Component({
  selector: 'app-neue-groups',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueCountComponent, NeueTicksComponent],
  template: `
    <table class="nv-groups">
      <caption class="vh">
        {{
          caption()
        }}
      </caption>
      <thead class="vh">
        <tr>
          <th scope="col">{{ groupHeader() }}</th>
          <td></td>
          <th scope="col">{{ countHeader() }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.group; let at = $index) {
          <tr
            data-in="rise"
            [attr.data-o]="o() + at"
            [attr.data-state]="row.state"
          >
            <th scope="row">
              <span class="nv-cy" [attr.data-carry]="row.carry">{{
                row.label
              }}</span>
              @if (row.detail; as detail) {
                <span class="nv-sub">{{ detail }}</span>
              }
            </th>
            <td>
              @if (row.ticks !== null) {
                <app-neue-ticks
                  [n]="row.ticks"
                  variant="tall"
                  data-in="ticks"
                  [attr.data-o]="o() + at"
                />
              }
            </td>
            @if (row.state === 'shown') {
              <td class="nv-n nv-num"><app-neue-count [text]="row.count" /></td>
            } @else {
              <td class="nv-n nv-n--words">{{ row.count }}</td>
            }
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class NeueGroupsComponent {
  readonly rows = input.required<readonly GroupsRow[]>();
  /** The name of the table and of its two columns, read out and not drawn. */
  readonly caption = input.required<string>();
  readonly groupHeader = input.required<string>();
  readonly countHeader = input.required<string>();
  /** The stagger order of the first row. */
  readonly o = input(3);
}
