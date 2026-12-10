import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import {
  IllustrationComponent,
  IllustrationName,
} from '../illustration/illustration.component';
import { SignInDiagramComponent } from '../illustration/sign-in-diagram.component';
import { SuccessSealComponent } from '../illustration/success-seal.component';
import { EmptyStateComponent } from '../state/empty-state.component';

/** Gallery: the graphic set of the design and the empty states built on it. */
@Component({
  selector: 'app-gallery-graphics',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    IconComponent,
    IllustrationComponent,
    SignInDiagramComponent,
    SuccessSealComponent,
  ],
  template: `
    <section class="row" aria-labelledby="g-graphics">
      <div class="m">
        <h2 class="side" id="g-graphics">Graphics</h2>
        <p class="small">
          Drawn from the Orbit: arcs, dots, ripples and one glyph tile. No
          people, no faces, no mascots.
        </p>
      </div>
      <div class="c">
        <ul class="ills" data-demo="illustrations">
          @for (name of names; track name) {
            <li>
              <app-illustration [name]="name" />
              <span class="xs">{{ name }}</span>
            </li>
          }
          @for (area of areas; track area.word) {
            <li>
              <app-illustration
                name="empty-list"
                [icon]="area.icon"
                [tone]="area.tone"
              />
              <span class="xs">empty-list, {{ area.word }}</span>
            </li>
          }
        </ul>
        <div class="g-grid seal-row" style="margin-top: var(--space-7)">
          <div class="demo seal-demo" data-demo="success-seal">
            <p class="small">
              Success seal: closes, pops and bursts once, then holds still
            </p>
            <app-success-seal />
          </div>
          <div class="demo demo-wide">
            <p class="small">Sign-in diagram, on the navy panel</p>
            <div class="navy">
              <app-sign-in-diagram />
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-empty-states">
      <div class="m">
        <h2 class="side" id="g-empty-states">
          Empty, filtered, error and no access
        </h2>
      </div>
      <div class="c">
        <div class="g-grid g2" data-demo="empty-states">
          <div class="card">
            <app-empty-state
              illustration="empty-inbox"
              heading="Nothing to answer"
              detail="You are all caught up. New forms appear here when a cycle starts."
            />
          </div>
          <div class="card">
            <app-empty-state
              illustration="empty-list"
              icon="cycle"
              tone="amber"
              heading="No cycles yet"
              detail="A cycle sends a survey to the people you choose, for a set time."
            >
              <button type="button" class="btn go">
                <app-icon name="add" [size]="16" />New cycle
              </button>
            </app-empty-state>
          </div>
          <div class="card">
            <app-empty-state
              illustration="empty-search"
              heading="No matches for “Wrenlo”"
              detail="Check the spelling, or clear the filters to see everyone."
            >
              <button type="button" class="btn secondary">
                <app-icon name="close" [size]="16" />Clear the filters
              </button>
            </app-empty-state>
          </div>
          <div class="card">
            <app-empty-state
              illustration="error"
              heading="This page did not load"
              detail="The server did not answer. Your work is saved."
            >
              <button type="button" class="btn secondary">
                <app-icon name="history" [size]="16" />Try again
              </button>
            </app-empty-state>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: `
    .ills {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
      gap: var(--space-4);
    }

    .ills li {
      display: grid;
      justify-items: center;
      gap: var(--space-3);
      padding: var(--space-5) var(--space-3);
      border: var(--border-hair);
      border-radius: var(--radius-control);
      text-align: center;
    }

    .seal-demo {
      display: grid;
      justify-items: center;
      align-content: start;
      gap: var(--space-5);
    }

    .seal-row {
      grid-template-columns: minmax(0, 1fr);
    }

    .navy {
      padding: var(--space-6) var(--space-4);
      border-radius: var(--radius-hero);
      background: linear-gradient(
        150deg,
        var(--indigo),
        color-mix(in srgb, var(--indigo) 55%, var(--iris))
      );
      overflow: hidden;
    }
  `,
})
export class GalleryGraphicsComponent {
  protected readonly names: readonly IllustrationName[] = [
    'empty-inbox',
    'empty-search',
    'not-found',
    'no-access',
    'error',
    'offline',
    'session-ended',
    'anonymity-explainer',
  ];

  protected readonly areas = [
    { word: 'surveys', icon: 'survey', tone: 'iris' },
    { word: 'cycles', icon: 'cycle', tone: 'amber' },
    { word: 'people', icon: 'people', tone: 'orchid' },
    { word: 'reports', icon: 'report', tone: 'emerald' },
  ] as const;
}
