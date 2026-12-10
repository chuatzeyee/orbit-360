import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BarChartComponent, BarRow } from '../chart/bar-chart.component';
import { GroupChipComponent } from '../chip/group-chip.component';
import { IconComponent } from '../icon/icon.component';
import { IllustrationComponent } from '../illustration/illustration.component';
import { ScaleComponent } from '../rating/scale.component';
import { ProgressRingComponent } from '../ring/progress-ring.component';
import { StatTileComponent } from '../stat/stat-tile.component';
import { StatusComponent } from '../status/status.component';

/**
 * Gallery: the same composition in dark, beside the theme the page is in. Dark is a token
 * swap only, so a panel with `data-theme="dark"` takes the dark values for everything
 * inside it.
 */
@Component({
  selector: 'app-gallery-dark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BarChartComponent,
    GroupChipComponent,
    IconComponent,
    IllustrationComponent,
    ProgressRingComponent,
    ScaleComponent,
    StatTileComponent,
    StatusComponent,
  ],
  template: `
    <section class="row dark-panel" data-theme="dark" aria-labelledby="g-dark">
      <div class="m">
        <h2 class="side" id="g-dark">Dark, beside the page</h2>
        <p class="small">
          A token swap of the same composition, never a different design.
        </p>
      </div>
      <div class="c">
        <p class="line">
          <button type="button" class="btn go">
            <app-icon name="submit" [size]="16" />Submit feedback
          </button>
          <button type="button" class="btn primary">Save draft</button>
          <button type="button" class="btn secondary">Preview</button>
          <button type="button" class="btn danger">Delete draft</button>
          <app-status kind="active">Active</app-status>
          <app-status kind="released">Results released</app-status>
          <app-status kind="not-started">Not started</app-status>
          <app-group-chip group="peer" />
          <app-group-chip group="report" [withheld]="true" />
        </p>
        <div class="g-grid g3" style="margin-top: var(--space-7)">
          <app-stat-tile
            label="Overall, others"
            value="4.1"
            unit="of 5"
            icon="gauge"
          >
            <app-icon name="people" [size]="14" />Manager and peers, 6 raters
          </app-stat-tile>
          <div class="card pad">
            <app-bar-chart [rows]="bars" label="Average by group" />
          </div>
          <div class="card pad centred">
            <app-progress-ring
              [value]="72"
              caption="Submitted"
              label="72 % submitted"
            />
            <app-illustration name="empty-inbox" [size]="110" />
          </div>
        </div>
        <div style="margin-top: var(--space-7); max-width: 560px">
          <app-scale
            label="Shares information with the people who need it"
            [min]="1"
            [max]="5"
            [valueWords]="words"
            [value]="4"
            [who]="2"
          />
        </div>
      </div>
    </section>
  `,
  styles: `
    /* The aliases are computed where they are declared, on the root, so inside a dark
       panel on a light page they are declared again to take the dark hues. */
    .dark-panel {
      --group-self-deep: var(--lavender-deep);
      --group-self-wash: var(--lavender-wash);
      --group-manager-deep: var(--royal-deep);
      --group-manager-wash: var(--royal-wash);
      --group-peer-deep: var(--iris-deep);
      --group-peer-wash: var(--iris-wash);
      --group-report-deep: var(--coral-deep);
      --group-report-wash: var(--coral-wash);
      --withheld-deep: var(--rose-deep);
      --withheld-wash: var(--rose-wash);
      --who-2-deep: var(--orchid-deep);
      --who-2-wash: var(--orchid-wash);
      --good: var(--emerald-deep);
      --good-wash: var(--emerald-wash);
      --caution: var(--amber-deep);
      --caution-wash: var(--amber-wash);
      --bad: var(--rose-deep);
      --bad-wash: var(--rose-wash);
      --hatch: repeating-linear-gradient(
        135deg,
        var(--paper-sunk) 0 7px,
        var(--paper-sunk-2) 7px 8px
      );
      --hatch-withheld: repeating-linear-gradient(
        135deg,
        var(--rose-wash) 0 10px,
        var(--paper-raised) 10px 13px
      );
      color: var(--ink);
      background: var(--paper) !important;
    }

    .centred {
      display: flex;
      align-items: center;
      justify-content: space-around;
      gap: var(--space-4);
    }
  `,
})
export class GalleryDarkComponent {
  protected readonly words = (value: number) =>
    ['Rarely', 'Sometimes', 'Often', 'Usually', 'Consistently'][value - 1];
  protected readonly bars: readonly BarRow[] = [
    { label: 'Manager', group: 'manager', value: 4, n: 1 },
    { label: 'Peers', group: 'peer', value: 4.2, n: 5 },
    { label: 'Self', group: 'self', value: 3, n: 1 },
  ];
}
