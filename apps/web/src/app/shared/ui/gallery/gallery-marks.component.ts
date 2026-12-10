import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { CalloutComponent } from '../callout/callout.component';
import { CoverageCellComponent } from '../chip/coverage-cell.component';
import { GroupChipComponent } from '../chip/group-chip.component';
import { IconComponent } from '../icon/icon.component';
import { GROUPS, GROUP_ICON, GROUP_WORDS, Group } from '../illustration/arcs';
import { WithheldBannerComponent } from '../illustration/withheld-banner.component';
import { SearchFieldComponent } from '../search/search-field.component';
import { SegmentedComponent } from '../segmented/segmented.component';

/** Gallery: pills, badges, group chips, filter chips, coverage cells, segmented control, search, callouts. */
@Component({
  selector: 'app-gallery-marks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CalloutComponent,
    CoverageCellComponent,
    GroupChipComponent,
    IconComponent,
    SearchFieldComponent,
    SegmentedComponent,
    WithheldBannerComponent,
  ],
  template: `
    <section class="row" aria-labelledby="g-chips">
      <div class="m">
        <h2 class="side" id="g-chips">Pills, badges and chips</h2>
        <p class="small">
          Every rater group keeps one hue and one glyph; withheld keeps the lock
          and the hatch.
        </p>
      </div>
      <div class="c">
        <div class="demos">
          <div class="demo">
            <p class="small">Group chips</p>
            <p class="line" data-demo="group-chips">
              @for (group of groups; track group) {
                <app-group-chip [group]="group" />
              }
              <app-group-chip
                group="report"
                [withheld]="true"
                text="2 of 3 needed"
              />
            </p>
          </div>
          <div class="demo">
            <p class="small">As filters: pressed is the wash</p>
            <p class="line">
              @for (group of groups; track group) {
                <button
                  type="button"
                  class="grp"
                  [class]="'g-' + group"
                  [attr.aria-pressed]="shown().includes(group)"
                  (click)="toggle(group)"
                >
                  <span class="gi"
                    ><app-icon [name]="icons[group]" [size]="14" /></span
                  >{{ words[group] }}
                </button>
              }
            </p>
          </div>
          <div class="demo">
            <p class="small">Filter chips with counts</p>
            <p class="line">
              @for (chip of filters; track chip.label) {
                <button
                  type="button"
                  class="fchip"
                  [attr.aria-pressed]="filter() === chip.label"
                  (click)="filter.set(chip.label)"
                >
                  {{ chip.label }}<span class="n">{{ chip.n }}</span>
                </button>
              }
            </p>
          </div>
          <div class="demo">
            <p class="small">Count badges and outline pills</p>
            <p class="line">
              <span class="badge">3</span>
              <span class="badge t-amber">12</span>
              <span class="badge t-emerald">214</span>
              <span class="pill outline"
                ><app-icon name="questions" [size]="14" />14 questions</span
              >
              <span class="pill t-iris"
                ><app-icon name="hidden-strength" [size]="14" />Hidden
                strength</span
              >
              <span class="pill t-coral"
                ><app-icon name="blind-spot" [size]="14" />Blind spot</span
              >
            </p>
          </div>
          <div class="demo demo-wide">
            <p class="small">Coverage cells, with their key</p>
            <p class="line" data-demo="coverage">
              <app-coverage-cell group="self" state="ok" [count]="1" />
              <app-coverage-cell group="manager" state="ok" [count]="1" />
              <app-coverage-cell group="peer" state="under" [count]="2" />
              <app-coverage-cell group="report" state="none" [count]="0" />
              <app-coverage-cell group="report" state="off" />
            </p>
            <p class="line xs key">
              <span><span class="cov ok">S</span> Enough answers</span>
              <span
                ><span class="cov under">P</span> Below the minimum,
                withheld</span
              >
              <span><span class="cov none">DR</span> Nothing submitted</span>
              <span><span class="cov off">DR</span> Not asked</span>
            </p>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-controls">
      <div class="m">
        <h2 class="side" id="g-controls">Segmented control and search</h2>
      </div>
      <div class="c">
        <div class="demos">
          <div class="demo">
            <p class="small">Theme: a radio group with icons</p>
            <app-segmented
              label="Theme"
              [options]="themes"
              [(value)]="theme"
              data-demo="segmented"
            />
          </div>
          <div class="demo">
            <p class="small">Small, two options</p>
            <app-segmented
              label="Order"
              size="sm"
              [options]="orders"
              [(value)]="order"
            />
          </div>
          <div class="demo">
            <p class="small">Search, with its shortcut hint</p>
            <app-search-field
              label="Search people"
              placeholder="Search by name or e-mail"
              [shortcut]="true"
              [(value)]="query"
            />
          </div>
          <div class="demo">
            <p class="small">Search, with text and its clear button</p>
            <app-search-field label="Search cycles" value="Engineering" />
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-callouts">
      <div class="m">
        <h2 class="side" id="g-callouts">Callouts</h2>
        <p class="small">
          A note in a tinted wash. Errors that need action are alerts.
        </p>
      </div>
      <div class="c">
        <div class="demos" data-demo="callouts">
          <app-callout heading="You are editing version 4, a new draft">
            Team 360, Q4 2026 keeps version 3 exactly as it was.
          </app-callout>
          <app-callout tone="anonymity" heading="Combined with other peers">
            Each colleague sees peer ratings only as a group of 3 or more.
          </app-callout>
          <app-callout tone="warning" heading="Everyone got a 4 here">
            That is fine if it is accurate; side-by-side ratings can blur real
            differences.
          </app-callout>
          <app-callout tone="success" heading="Results released">
            Reviewees can now read their reports.
          </app-callout>
          <app-callout tone="withheld" heading="Direct reports withheld"
            >2 of 3 needed</app-callout
          >
          <div class="alert" role="alert">
            <app-icon name="error" />
            <div>
              <p class="alert-title">The report could not be loaded</p>
              <p>Try again in a moment.</p>
            </div>
          </div>
        </div>
        <div class="demo" style="margin-top: var(--space-6)">
          <p class="small">Withheld banner, once per report</p>
          <app-withheld-banner
            heading="Direct reports are kept private in this report"
            needed="2 of 3 needed"
          >
            2 of Caspian's direct reports answered and 3 are needed, so their
            ratings and comments are left out of every figure, chart and export.
            This protects them; it is not an error.
          </app-withheld-banner>
        </div>
      </div>
    </section>
  `,
  styles: `
    .key {
      margin-top: var(--space-3);
      gap: var(--space-2) var(--space-5);
    }

    .key > span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
  `,
})
export class GalleryMarksComponent {
  protected readonly groups = GROUPS;
  protected readonly icons = GROUP_ICON;
  protected readonly words = GROUP_WORDS;
  protected readonly shown = signal<readonly Group[]>(['manager', 'peer']);
  protected readonly filter = signal('All');
  protected readonly filters = [
    { label: 'All', n: 14 },
    { label: 'Manager', n: 2 },
    { label: 'Peers', n: 9 },
    { label: 'Self', n: 3 },
  ];
  protected readonly theme = signal('light');
  protected readonly themes = [
    { value: 'light', label: 'Light', icon: 'theme-light' as const },
    { value: 'dark', label: 'Dark', icon: 'theme-dark' as const },
    { value: 'device', label: 'Device', icon: 'theme-device' as const },
  ];
  protected readonly order = signal('gap');
  protected readonly orders = [
    { value: 'gap', label: 'Largest gap', icon: 'gap' as const },
    { value: 'survey', label: 'Survey order', icon: 'questions' as const },
  ];
  protected readonly query = signal('');

  protected toggle(group: Group): void {
    const shown = this.shown();
    this.shown.set(
      shown.includes(group)
        ? shown.filter((g) => g !== group)
        : [...shown, group],
    );
  }
}
