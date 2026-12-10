import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { CardComponent } from '../card/card.component';
import { DrawerComponent } from '../drawer/drawer.component';
import { IconComponent } from '../icon/icon.component';
import { ProgressRingComponent } from '../ring/progress-ring.component';
import { StatTileComponent } from '../stat/stat-tile.component';
import { StatusComponent } from '../status/status.component';
import { Step, StepperComponent } from '../stepper/stepper.component';
import { LifecycleComponent, Stage } from '../timeline/lifecycle.component';
import {
  TimelineComponent,
  TimelineEvent,
} from '../timeline/timeline.component';

/** Gallery: cards, stat tiles, progress rings, lifecycle, stepper strip, timeline, rule list, drawer. */
@Component({
  selector: 'app-gallery-surfaces',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardComponent,
    DrawerComponent,
    IconComponent,
    LifecycleComponent,
    ProgressRingComponent,
    StatTileComponent,
    StatusComponent,
    StepperComponent,
    TimelineComponent,
  ],
  template: `
    <section class="row" aria-labelledby="g-cards">
      <div class="m">
        <h2 class="side" id="g-cards">Cards</h2>
        <p class="small">Content sits on cards, never on the backdrop.</p>
      </div>
      <div class="c">
        <div class="g-grid g3" data-demo="cards">
          <app-card
            heading="Reviewees"
            sub="24 people, 3 below the minimum"
            icon="people"
            tone="orchid"
            [level]="3"
          >
            <button card-action type="button" class="btn secondary sm">
              <app-icon name="mail" [size]="14" />Email 23 raters
            </button>
            <p class="muted">
              A header of tone tile, heading, sub-line and one action; the body;
              a footer on paper-sunk.
            </p>
            <div card-foot>
              <app-status kind="active">Active</app-status
              ><span class="xs">Closes Friday 12 December</span>
            </div>
          </app-card>
          <app-card
            heading="Engineering 360, Q3 2026"
            sub="Hover: lifts 2 pixels"
            icon="cycle"
            tone="amber"
            [hover]="true"
            [level]="3"
          >
            <p class="muted">A whole-card link lifts on hover.</p>
          </app-card>
          <app-card
            heading="Collaboration"
            sub="Selected: the iris edge"
            icon="category"
            tone="iris"
            [selected]="true"
            [level]="3"
          >
            <p class="muted">The question being edited.</p>
          </app-card>
          <app-card
            heading="Who responded"
            icon="people"
            [loading]="true"
            [level]="3"
          />
          <div class="card pad">
            <p class="overline">Plain classes</p>
            <p class="item" style="margin-top: 6px">.card.pad</p>
            <div class="inset" style="margin-top: var(--space-3)">
              <span class="small">.inset on paper-sunk</span>
            </div>
          </div>
          <div class="card pad">
            <dl class="rl">
              <div>
                <dt><app-icon name="date-range" [size]="16" />Runs</dt>
                <dd>3 Nov to 12 Dec 2026</dd>
              </div>
              <div>
                <dt><app-icon name="survey" [size]="16" />Survey</dt>
                <dd>Team behaviours, version 3</dd>
              </div>
              <div>
                <dt><app-icon name="withheld" [size]="16" />Minimum</dt>
                <dd>3 raters a group</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-stats">
      <div class="m">
        <h2 class="side" id="g-stats">Stat tiles and progress rings</h2>
      </div>
      <div class="c">
        <div class="g-grid g4" data-demo="stats">
          <app-stat-tile
            label="Overall, others"
            value="4.1"
            unit="of 5"
            icon="gauge"
          >
            <app-icon name="people" [size]="14" />Manager and peers, 6 raters
          </app-stat-tile>
          <app-stat-tile
            label="Responses"
            value="68%"
            icon="trend-up"
            tone="emerald"
            [trend]="[4, 9, 15, 22, 30, 41, 52, 61, 68]"
            trendLabel="Responses rose from 4 % to 68 % over nine days"
          >
            <span class="delta"
              ><app-icon name="trend-up" [size]="14" />12 points</span
            >this week
          </app-stat-tile>
          <app-stat-tile
            label="Self-rating"
            [value]="null"
            icon="group-self"
            tone="lavender"
          />
          <app-stat-tile
            label="Groups shown"
            icon="withheld"
            tone="rose"
            [loading]="true"
          />
        </div>
        <div class="line rings" data-demo="rings">
          <app-progress-ring
            [value]="72"
            caption="Submitted"
            label="72 % submitted"
          />
          <app-progress-ring
            [value]="45"
            figure="9/20"
            caption="Answered"
            tone="amber"
            label="9 of 20 answered"
          />
          <app-progress-ring
            [value]="100"
            caption="Complete"
            label="Complete"
          />
          <span class="line"
            ><app-progress-ring [value]="43" [size]="36" />Rajesh Keswick, 6 of
            14</span
          >
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-steps">
      <div class="m">
        <h2 class="side" id="g-steps">Lifecycle, steps and timeline</h2>
      </div>
      <div class="c">
        <div class="demo" data-demo="lifecycle">
          <p class="small">
            Lifecycle of a cycle: Archived is an end note, not a stage
          </p>
          <app-lifecycle [stages]="stages" />
        </div>
        <div class="demo" style="margin-top: var(--space-7)">
          <p class="small">Wizard steps as a pill strip</p>
          <app-stepper
            label="Steps"
            layout="strip"
            [steps]="steps"
            [current]="step()"
            (stepChange)="step.set($event)"
          />
        </div>
        <div class="g-grid g2" style="margin-top: var(--space-7)">
          <div class="demo">
            <p class="small">Sections as a column</p>
            <div class="card" style="padding: var(--space-2)">
              <app-stepper
                label="Sections"
                [steps]="steps"
                [current]="step()"
                (stepChange)="step.set($event)"
              />
            </div>
          </div>
          <div class="demo" data-demo="timeline">
            <p class="small">Timeline: only events the API returns</p>
            <app-timeline [events]="events" />
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-drawer">
      <div class="m">
        <h2 class="side" id="g-drawer">Side panel and drawer</h2>
        <p class="small">
          Beside the table on a wide window; an overlay drawer, holding focus,
          on a narrow one.
        </p>
      </div>
      <div class="c">
        <p class="line">
          <button
            type="button"
            class="btn secondary"
            (click)="panel.set(!panel())"
          >
            <app-icon name="panel" [size]="16" />Toggle the panel
          </button>
          <button
            type="button"
            class="btn secondary"
            data-demo="open-drawer"
            (click)="drawer.set(true)"
          >
            <app-icon name="panel" [size]="16" />Open the drawer
          </button>
        </p>
        <div class="drawer-demo">
          <app-drawer
            heading="Caspian Wrenlow"
            sub="Workshop Lead, Instrument Workshop"
            mode="panel"
            [(open)]="panel"
          >
            <p class="muted">
              9 of 11 raters responded. Direct reports are below the minimum.
            </p>
          </app-drawer>
        </div>
        <app-drawer
          heading="Tansy Wynn Lowe"
          sub="Engineer, Platform"
          mode="overlay"
          [(open)]="drawer"
        >
          <p class="muted">
            Escape or the close button closes it, and focus goes back to the
            button that opened it.
          </p>
        </app-drawer>
      </div>
    </section>
  `,
})
export class GallerySurfacesComponent {
  protected readonly panel = signal(true);
  protected readonly drawer = signal(false);
  protected readonly step = signal('questions');

  protected readonly steps: readonly Step[] = [
    { id: 'details', name: 'Details', state: 'done', note: 'Complete' },
    { id: 'sections', name: 'Sections', state: 'done', note: '5 sections' },
    {
      id: 'questions',
      name: 'Questions',
      state: 'error',
      note: '2 need attention',
    },
    {
      id: 'review',
      name: 'Review and publish',
      state: 'todo',
      note: 'Not yet',
    },
  ];

  protected readonly stages: readonly Stage[] = [
    { label: 'Draft', state: 'done', note: '28 Oct' },
    { label: 'Active', state: 'done', note: '3 Nov' },
    { label: 'Closed', state: 'now', note: '12 Dec' },
    { label: 'Results computed', state: 'todo' },
    { label: 'Released', state: 'todo' },
  ];

  protected readonly events: readonly TimelineEvent[] = [
    {
      text: 'Cycle activated by Barnaby Quillfeather',
      when: '3 Nov, 09:12',
      icon: 'activate',
      tone: 'royal',
    },
    {
      text: 'Assignments generated: 214',
      when: '3 Nov, 09:14',
      icon: 'people',
      tone: 'orchid',
    },
    {
      text: 'Cycle closed',
      when: '12 Dec, 18:00',
      icon: 'closed',
      tone: 'amber',
    },
    {
      text: 'Results computed',
      when: '13 Dec, 07:28',
      icon: 'computed',
      tone: 'iris',
    },
  ];
}
