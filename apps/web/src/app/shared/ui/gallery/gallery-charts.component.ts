import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BarChartComponent, BarRow } from '../chart/bar-chart.component';
import { DistributionComponent, Bucket } from '../chart/distribution.component';
import { DivergingComponent, GapRow } from '../chart/diverging.component';
import { DotPlotComponent, DotRow } from '../chart/dot-plot.component';
import { RadarComponent, RadarSeries } from '../chart/radar.component';
import {
  GroupResponse,
  WhoRespondedComponent,
} from '../chart/who-responded.component';

/** Gallery: every chart, with sample data. */
@Component({
  selector: 'app-gallery-charts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BarChartComponent,
    DistributionComponent,
    DivergingComponent,
    DotPlotComponent,
    RadarComponent,
    WhoRespondedComponent,
  ],
  template: `
    <section class="row" aria-labelledby="g-dots">
      <div class="m">
        <h2 class="side" id="g-dots">Dot plot</h2>
        <p class="small">
          Sorted by others' average. Manager a circle, peers a diamond, self a
          hollow ring; the table is the accessible equivalent.
        </p>
      </div>
      <div class="c" data-demo="dot-plot">
        <app-dot-plot
          [rows]="dots"
          summary="Others rate Caspian highest on integrity (4.7) and lowest on developing others (3.4)."
        />
      </div>
    </section>

    <section class="row" aria-labelledby="g-bars">
      <div class="m">
        <h2 class="side" id="g-bars">Bars, gaps and spreads</h2>
      </div>
      <div class="c">
        <div class="g-grid g2">
          <div class="demo" data-demo="bars">
            <p class="small">Group bars with n, and a withheld group</p>
            <app-bar-chart [rows]="bars" label="Average by group" />
          </div>
          <div class="demo" data-demo="diverging">
            <p class="small">
              Self against others: gaps of a point or more at full strength
            </p>
            <app-diverging
              [rows]="gaps"
              label="Self minus others, by category"
            />
          </div>
          <div class="demo" data-demo="histogram">
            <p class="small">Spread of ratings: histogram</p>
            <app-distribution
              [buckets]="spread"
              summary="84 ratings; most often 4, Usually."
            />
          </div>
          <div class="demo">
            <p class="small">Spread per question: 100 % strip</p>
            <app-distribution
              variant="strip"
              [buckets]="strip"
              summary="6 ratings from others: one 3, three 4s, two 5s."
            />
            <div style="margin-top: var(--space-5)">
              <app-distribution
                variant="strip"
                [buckets]="strip2"
                summary="6 ratings from others: one 2, two 3s, three 4s."
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-radar">
      <div class="m">
        <h2 class="side" id="g-radar">Radar and who responded</h2>
      </div>
      <div class="c">
        <div class="g-grid g2">
          <div class="demo" data-demo="radar">
            <app-radar
              [axes]="axes"
              [series]="radar"
              summary="Others against self across six categories."
            />
          </div>
          <div class="demo who" data-demo="who-responded">
            <app-who-responded [groups]="who" [counted]="7" />
            <p class="small">
              Each arc is as long as the share of the group that answered; the
              withheld group is dotted, with a lock.
            </p>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: `
    .who {
      display: grid;
      justify-items: center;
      align-content: center;
      gap: var(--space-4);
      text-align: center;
    }

    .who .small {
      max-width: 36ch;
    }
  `,
})
export class GalleryChartsComponent {
  protected readonly dots: readonly DotRow[] = [
    {
      label: 'Collaboration',
      others: 4.4,
      manager: 4.5,
      peers: 4.4,
      self: 3.2,
    },
    { label: 'Integrity', others: 4.7, manager: 5, peers: 4.8, self: 4 },
    { label: 'Delivery', others: 4.1, manager: 4.6, peers: 3.9, self: 4.2 },
    {
      label: 'Decision making',
      others: 3.8,
      manager: 3.6,
      peers: 3.8,
      self: 4.8,
    },
    {
      label: 'Developing others',
      others: 3.4,
      manager: 3.7,
      peers: 3.9,
      self: 2.5,
    },
  ];

  protected readonly bars: readonly BarRow[] = [
    { label: 'Manager', group: 'manager', value: 4, n: 1 },
    { label: 'Peers', group: 'peer', value: 4.2, n: 5 },
    { label: 'Self', group: 'self', value: 3, n: 1 },
    {
      label: 'Direct reports',
      group: 'report',
      value: null,
      withheld: true,
      note: 'Not shown, 2 of 3 needed',
    },
  ];

  protected readonly gaps: readonly GapRow[] = [
    { label: 'Decision making', gap: 1 },
    { label: 'Delivery', gap: 0.1 },
    { label: 'Communication', gap: -0.7 },
    { label: 'Integrity', gap: -0.7 },
    { label: 'Developing others', gap: -0.8 },
    { label: 'Collaboration', gap: -1.2 },
  ];

  protected readonly spread: readonly Bucket[] = [
    { value: 1, count: 1, words: 'Rarely' },
    { value: 2, count: 4, words: 'Sometimes' },
    { value: 3, count: 14, words: 'Often' },
    { value: 4, count: 35, words: 'Usually' },
    { value: 5, count: 30, words: 'Consistently' },
  ];

  protected readonly strip: readonly Bucket[] = [
    { value: 1, count: 0, words: 'Rarely' },
    { value: 2, count: 0 },
    { value: 3, count: 1 },
    { value: 4, count: 3 },
    { value: 5, count: 2, words: 'Consistently' },
  ];

  protected readonly strip2: readonly Bucket[] = [
    { value: 1, count: 0, words: 'Rarely' },
    { value: 2, count: 1 },
    { value: 3, count: 2 },
    { value: 4, count: 3 },
    { value: 5, count: 0, words: 'Consistently' },
  ];

  protected readonly axes = [
    'Integrity',
    'Collaboration',
    'Delivery',
    'Communication',
    'Decision making',
    'Developing others',
  ];

  protected readonly radar: readonly RadarSeries[] = [
    { name: 'Others', kind: 'others', values: [4.7, 4.4, 4.1, 4.1, 3.8, 3.4] },
    { name: 'Self', kind: 'self', values: [4, 3.2, 4.2, 3.4, 4.8, 2.5] },
  ];

  protected readonly who: readonly GroupResponse[] = [
    { group: 'self', answered: 1, asked: 1 },
    { group: 'manager', answered: 1, asked: 1 },
    { group: 'peer', answered: 5, asked: 6 },
    { group: 'report', answered: 2, asked: 3, withheld: true },
  ];
}
