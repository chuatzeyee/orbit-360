import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { MeterComponent } from '../progress/meter.component';
import { EmptyStateComponent } from '../state/empty-state.component';
import { SkeletonComponent } from '../state/skeleton.component';
import { Step, StepperComponent } from '../stepper/stepper.component';
import { TableFootComponent } from '../table/table-foot.component';
import { FIELD } from '../field/field-control.directive';
import { TabPanelComponent, TabsComponent } from '../tabs/tabs.component';
import { PAGE_HEADER } from '../page/page-header.component';

interface Row {
  readonly name: string;
  readonly division: string;
  readonly manager: string;
  readonly open: number;
  readonly done: number;
}

/** Gallery: table, tabs, stepper, meter, skeleton, empty state and the loading page header. */
@Component({
  selector: 'app-gallery-data',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FIELD,
    PAGE_HEADER,
    MeterComponent,
    EmptyStateComponent,
    SkeletonComponent,
    StepperComponent,
    TableFootComponent,
    TabsComponent,
    TabPanelComponent,
  ],
  template: `
    <section class="row" aria-labelledby="g-table">
      <div class="m">
        <h2 class="side" id="g-table">Table</h2>
        <p class="small">Second-priority columns go under 600 pixels of the table's own frame, third-priority under 440.</p>
      </div>
      <div class="c span">
        <div class="tbl-wrap" data-demo="table">
          <table class="tbl">
            <caption class="vh">Reviewers who have not started</caption>
            <thead>
              <tr>
                <th scope="col"><span class="vh">Select</span></th>
                <th scope="col">Name</th>
                <th scope="col" class="col-3">Division</th>
                <th scope="col" class="col-2">Manager</th>
                <th scope="col" class="r">Not started</th>
                <th scope="col" class="col-3">Complete</th>
                <th scope="col"><span class="vh">Action</span></th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows; track row.name) {
                <tr>
                  <td>
                    <label class="check"><input type="checkbox" [checked]="$index === 1" [attr.aria-label]="'Select ' + row.name" /></label>
                  </td>
                  <th scope="row" class="name">
                    {{ row.name }}
                    <span class="sub">{{ row.division }}, Manager: {{ row.manager }}</span>
                  </th>
                  <td class="col-3">{{ row.division }}</td>
                  <td class="col-2 soft">{{ row.manager }}</td>
                  <td class="r strong">{{ row.open }}</td>
                  <td class="col-3 bar-cell">
                    <app-meter [value]="row.done" /><span class="pct">{{ row.done }}%</span>
                  </td>
                  <td class="r">
                    <button type="button" class="btn quiet sm">E-mail<span class="vh"> {{ row.name }}</span></button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-table-foot [shown]="rows.length" [total]="58" order="most surveys first" [page]="page()" [pageSize]="4" (pageChange)="page.set($event)" data-demo="table-foot" />

        <div class="demos">
          <div class="demo demo-wide">
            <p class="small">Loading: the real head over skeleton rows</p>
            <div class="tbl-wrap">
              <table class="tbl">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col" class="col-2">Division</th>
                    <th scope="col" class="r">Not started</th>
                  </tr>
                </thead>
                <tbody aria-busy="true">
                  @for (row of [1, 2, 3]; track row) {
                    <tr>
                      <td><span class="skel"></span></td>
                      <td class="col-2"><span class="skel"></span></td>
                      <td><span class="skel"></span></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
          <div class="demo frame-narrow" data-demo="table-narrow">
            <p class="small">In a frame under 440 pixels</p>
            <div class="tbl-wrap">
              <table class="tbl">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col" class="col-3">Division</th>
                    <th scope="col" class="col-2">Manager</th>
                    <th scope="col" class="r">Not started</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of rows; track row.name) {
                    <tr>
                      <th scope="row" class="name">
                        {{ row.name }}
                        <span class="sub">{{ row.division }}, Manager: {{ row.manager }}</span>
                      </th>
                      <td class="col-3">{{ row.division }}</td>
                      <td class="col-2 soft">{{ row.manager }}</td>
                      <td class="r strong">{{ row.open }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <app-table-foot [shown]="4" [total]="4" />
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-tabs">
      <div class="m"><h2 class="side" id="g-tabs">Tabs</h2></div>
      <div class="c" data-demo="tabs">
        <app-tabs label="Comments, one for each reviewee" [(selected)]="tab">
          <app-tab-panel key="tw" label="Tansy Wynn Lowe" note="20 words">
            <app-field label="Your comment about Tansy Wynn Lowe" wordCountOf="Explains the reasoning behind a design, not only the decision, so the rest of the team can build on it.">
              <textarea appFieldControl>Explains the reasoning behind a design, not only the decision, so the rest of the team can build on it.</textarea>
            </app-field>
          </app-tab-panel>
          <app-tab-panel key="rk" label="Rajesh Keswick" note="Nothing yet">
            <app-field label="Your comment about Rajesh Keswick" wordCountOf=""><textarea appFieldControl></textarea></app-field>
          </app-tab-panel>
          <app-tab-panel key="nh" label="Nurul Hartley">
            <p class="muted">A tab without a second line.</p>
          </app-tab-panel>
        </app-tabs>
      </div>
    </section>

    <section class="row" aria-labelledby="g-stepper">
      <div class="m"><h2 class="side" id="g-stepper">Stepper</h2></div>
      <div class="c" data-demo="stepper">
        <div class="frame-narrow">
          <app-stepper label="Steps of the survey" [steps]="steps" [current]="step()" (stepChange)="step.set($event)" />
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-meter">
      <div class="m"><h2 class="side" id="g-meter">Meter</h2></div>
      <div class="c">
        <div class="demos" data-demo="meters">
          <div class="demo">
            <p class="small">A share, with its figure beside it</p>
            <app-meter [value]="63" />
            <p class="muted">63% in, 604 responses</p>
          </div>
          <div class="demo">
            <p class="small">Standing alone, with its figure as its label</p>
            <app-meter [value]="78" label="78% of self-assessments are submitted" />
          </div>
          <div class="demo">
            <p class="small">Nothing, and everything</p>
            <app-meter [value]="0" label="0 of 12 required answers" />
            <p class="muted">0 of 12</p>
            <app-meter [value]="100" label="12 of 12 required answers" />
            <p class="muted">12 of 12</p>
          </div>
          <div class="demo">
            <p class="small">Thicker and thinner</p>
            <app-meter class="lg" [value]="56" />
            <p class="muted">56%</p>
            <app-meter class="sm" [value]="56" />
            <p class="muted">56%</p>
          </div>
          <div class="demo">
            <p class="small">With a hatched part: saved but not submitted</p>
            <span class="meter" aria-hidden="true" [style.--v]="61" [style.--v2]="14"><i></i><i class="part"></i></span>
            <p class="muted">61% submitted, 14% in progress</p>
          </div>
          <div class="demo">
            <p class="small">Outlined: a self-rating on a scale of 1 to 7</p>
            <span class="meter score self" aria-hidden="true" [style.--s]="5.2" [style.--lo]="1" [style.--hi]="7"><i></i></span>
            <p class="muted">5.2, on a scale of 1 to 7</p>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-empty">
      <div class="m"><h2 class="side" id="g-empty">Empty state</h2></div>
      <div class="c">
        <div class="demos" data-demo="empty">
          <div class="demo">
            <app-empty-state heading="There are no surveys yet." detail="A survey is the set of questions a cycle asks.">
              <button type="button" class="btn primary">New survey</button>
            </app-empty-state>
          </div>
          <div class="demo">
            <app-empty-state
              heading="Nothing needs your feedback right now."
              detail="You will see it here when a review that includes you is active."
            />
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-skeleton">
      <div class="m"><h2 class="side" id="g-skeleton">Skeleton</h2></div>
      <div class="c">
        <div class="demos" data-demo="skeleton">
          <div class="demo">
            <p class="small">Blocks, then a line of text after one second</p>
            <app-skeleton label="Loading the report" />
          </div>
          <div class="demo">
            <p class="small">Standing for an opening sentence</p>
            <app-skeleton class="skeleton-headline" label="Loading your surveys" [lines]="2" />
          </div>
        </div>
      </div>
    </section>

    <app-page-header [loading]="true" loadingLabel="Loading the report" data-demo="page-header-loading">
      <h2 appPageLocator class="side">Page header, loading</h2>
      <div appPageAside>
        <p class="small">A third column appears only when something is given for it.</p>
      </div>
    </app-page-header>

    <app-page-header data-demo="page-header-nothing">
      <h2 appPageLocator class="side">Page header, with no heading to give yet</h2>
    </app-page-header>
  `,
})
export class GalleryDataComponent {
  protected readonly page = signal(2);
  protected readonly tab = signal<string | undefined>(undefined);
  protected readonly step = signal('questions');

  protected readonly rows: readonly Row[] = [
    { name: 'Victor Marlow', division: 'DELIVERY', manager: 'Dr Lev Hale Sorrel', open: 6, done: 0 },
    { name: 'Gil Kade Xavier', division: 'Human Resources (HRD)', manager: 'Dr Oda Bea Linden', open: 5, done: 17 },
    { name: 'Sable Amity van Rowan', division: 'Finance (FIN)', manager: 'Tam Bram Keel', open: 4, done: 33 },
    { name: 'Dana Kestrel', division: 'DELIVERY', manager: 'Dr Oda Bea Linden', open: 5, done: 100 },
  ];

  protected readonly steps: readonly Step[] = [
    { id: 'details', name: 'Details', state: 'done', note: 'Complete' },
    { id: 'sections', name: 'Sections', state: 'done', note: '3 sections' },
    { id: 'questions', name: 'Questions', state: 'error', note: '2 questions need a title' },
    { id: 'review', name: 'Review', state: 'todo', note: 'Not started' },
  ];
}
