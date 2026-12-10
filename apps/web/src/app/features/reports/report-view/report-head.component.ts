import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  HeadBlockView,
  RateeReportDetail,
  ReportGroup,
} from '@orbit360/contract';
import {
  AvatarComponent,
  HeroBandComponent,
  IconComponent,
  OrbitComponent,
  type OrbitGroup,
  StatusComponent,
} from '../../../shared/ui';
import { headLede, resultsComputed } from './report-sentences';

const ORBIT_GROUP: Readonly<Record<ReportGroup['raterGroupType'], OrbitGroup>> =
  {
    SELF: 'self',
    MANAGER: 'manager',
    PEER: 'peer',
    DIRECT_REPORT: 'report',
  };

/**
 * The cover of a report: a hero band with the
 * reviewee's avatar inside the Orbit, its withheld groups' arcs dotted in rose; whether
 * the results are released and the cycle as pills; the reviewee's name as the page's
 * one main heading; the job title and the Division, the cycle and the date it closed; when
 * the results were computed, how many responses are counted and the template the report
 * was built with, as the `HEAD` block says it. What the page puts
 * beside the report (the export) is projected at the right.
 */
@Component({
  selector: 'app-report-head',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    HeroBandComponent,
    IconComponent,
    OrbitComponent,
    StatusComponent,
  ],
  template: `
    @let shown = report();
    <app-hero-band class="cover rise">
      <div class="cover-grid">
        <div class="who-ring" aria-hidden="true">
          <app-orbit variant="halo" [size]="148" [withheld]="withheld()" />
          <app-avatar [name]="shown.ratee.displayName" size="xl" />
        </div>
        <div class="cover-text">
          <div class="pills">
            @if (shown.resultsReleased) {
              <app-status kind="released">Released</app-status>
            } @else {
              <app-status kind="computed">Not released</app-status>
            }
            <span class="pill outline"
              ><app-icon name="cycle" [size]="14" />{{ shown.cycle.name }}</span
            >
          </div>
          <h1 class="headline">{{ shown.ratee.displayName }}</h1>
          <p class="lede">{{ lede() }}</p>
          <ul class="meta" role="list">
            <li class="computed">
              <app-icon name="computed" [size]="16" />{{ computed() }}
            </li>
            @if (counted()) {
              <li><app-icon name="people" [size]="16" />{{ counted() }}</li>
            }
            @if (head(); as head) {
              <li class="template-line">
                <app-icon name="report-file" [size]="16" />{{ head.templateLine }}
              </li>
            }
          </ul>
        </div>
        <div class="cover-acts"><ng-content /></div>
      </div>
    </app-hero-band>
  `,
  styleUrl: './report-head.component.scss',
})
export class ReportHeadComponent {
  readonly report = input.required<RateeReportDetail>();
  /** The layout's head; `null` draws the cover without the template's line. */
  readonly head = input<HeadBlockView | null>(null);

  protected readonly lede = computed(() => headLede(this.report()));
  protected readonly computed = computed(() =>
    resultsComputed(this.report().resultsComputedAt),
  );

  /** The arcs of the groups that are not shown, drawn dotted in rose. */
  protected readonly withheld = computed(() =>
    this.report()
      .groups.filter((group) => group.outcome === 'WITHHELD')
      .map((group) => ORBIT_GROUP[group.raterGroupType]),
  );

  /** "7 responses counted": the responses of the shown groups. */
  protected readonly counted = computed(() => {
    const total = this.report().groups.reduce(
      (sum, group) =>
        group.outcome === 'SHOWN' ? sum + group.responseCount : sum,
      0,
    );
    if (!total) {
      return '';
    }
    return total === 1 ? 'One response counted' : `${total} responses counted`;
  });
}
