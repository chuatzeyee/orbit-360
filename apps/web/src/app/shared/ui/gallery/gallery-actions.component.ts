import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvatarGroupComponent } from '../avatar/avatar-group.component';
import { AvatarComponent, Who } from '../avatar/avatar.component';
import { BusyDirective } from '../button/busy.directive';
import { UnavailableDirective } from '../button/unavailable.directive';
import { ICON_NAMES } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';
import { StatusComponent, StatusKind } from '../status/status.component';
import { TooltipDirective } from '../tooltip/tooltip.directive';

interface Person {
  readonly name: string;
  readonly who?: Who;
}

/** Gallery: icons, buttons, tooltip, avatars and avatar groups, status pills. */
@Component({
  selector: 'app-gallery-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AvatarComponent,
    AvatarGroupComponent,
    BusyDirective,
    UnavailableDirective,
    IconComponent,
    StatusComponent,
    TooltipDirective,
  ],
  template: `
    <section class="row" aria-labelledby="g-icons">
      <div class="m">
        <h2 class="side" id="g-icons">Icons</h2>
        <p class="small">Every name in the sprite: Lucide at 1.75, drawn at 20 and 16 pixels. Names are product concepts.</p>
      </div>
      <div class="c">
        <ul class="icon-grid" data-demo="icons">
          @for (name of icons; track name) {
            <li>
              <span class="tile sm t-royal"><app-icon [name]="name" [size]="18" /></span>
              <app-icon [name]="name" [size]="16" />
              <span class="xs">{{ name }}</span>
            </li>
          }
        </ul>
      </div>
    </section>

    <section class="row" aria-labelledby="g-buttons">
      <div class="m">
        <h2 class="side" id="g-buttons">Buttons</h2>
        <p class="small">One go button per view for the next action; primary is the default filled button, never beside it.</p>
      </div>
      <div class="c">
        <div class="demos" data-demo="buttons">
          <div class="demo">
            <p class="small">Go: the one next action</p>
            <button type="button" class="btn go"><app-icon name="submit" [size]="16" />Submit feedback</button>
          </div>
          <div class="demo">
            <p class="small">Primary</p>
            <button type="button" class="btn primary"><app-icon name="save" [size]="16" />Save draft</button>
          </div>
          <div class="demo">
            <p class="small">Secondary</p>
            <button type="button" class="btn secondary"><app-icon name="date" [size]="16" />Change the end date</button>
          </div>
          <div class="demo">
            <p class="small">Ghost</p>
            <button type="button" class="btn ghost"><app-icon name="preview" [size]="16" />Preview</button>
          </div>
          <div class="demo">
            <p class="small">Danger, only inside a dialog</p>
            <button type="button" class="btn danger"><app-icon name="delete" [size]="16" />Delete draft</button>
          </div>
          <div class="demo">
            <p class="small">Sizes: small 32, medium 40, large 48</p>
            <p class="line">
              <button type="button" class="btn secondary sm">E-mail<span class="vh"> Victor Marlow</span></button>
              <button type="button" class="btn secondary">Open</button>
              <button type="button" class="btn go lg">Start<app-icon name="next" [size]="16" /></button>
            </p>
          </div>
          <div class="demo">
            <p class="small">Link, as a link and as a button</p>
            <div class="line">
              <a class="link" [routerLink]="[]">See all 58 people</a>
              <button type="button" class="link">Submit for one reviewee</button>
            </div>
          </div>
          <div class="demo">
            <p class="small">Icon only, its name in a tooltip</p>
            <p class="line">
              <button type="button" class="icon-btn" aria-label="Copy the addresses" appTooltip="Copy the addresses" data-demo="tooltip">
                <app-icon name="copy" />
              </button>
              <button type="button" class="icon-btn bordered" aria-label="More actions" appTooltip="More actions">
                <app-icon name="more" />
              </button>
              <button type="button" class="icon-btn sm" aria-label="Close" appTooltip="Close">
                <app-icon name="close" [size]="16" />
              </button>
            </p>
          </div>
        </div>
        <div class="demos">
          <div class="demo">
            <p class="small">Disabled</p>
            <p class="line">
              <button type="button" class="btn primary" disabled>Save draft</button>
              <button type="button" class="btn quiet sm" disabled>Open report</button>
            </p>
          </div>
          <div class="demo">
            <p class="small">Unavailable</p>
            <button
              type="button"
              class="btn send"
              aria-describedby="g-unavailable-why"
              data-demo="unavailable"
              [appUnavailable]="true"
              (unavailablePress)="missingShown.set(true)"
            >
              <app-icon name="withheld" [size]="16" />Submit feedback
            </button>
            <p class="small" id="g-unavailable-why">Opens when every required answer is in.</p>
            @if (missingShown()) {
              <p class="field-error" role="alert" data-demo="unavailable-missing">
                <app-icon name="warning" [size]="16" />
                3 required answers are still missing in this section.
              </p>
            }
          </div>
          <div class="demo">
            <p class="small">Busy: go, primary, secondary and small</p>
            <p class="line">
              <button type="button" class="btn send" [appBusy]="true">Submit feedback</button>
              <button type="button" class="btn primary" [appBusy]="true">Start export</button>
              <button type="button" class="btn quiet" [appBusy]="true">Close the cycle</button>
              <button type="button" class="btn quiet sm" [appBusy]="true">Open report</button>
            </p>
          </div>
          <div class="demo">
            <p class="small">Busy keeps the label and the width</p>
            <p class="line">
              <button type="button" class="btn primary" data-demo="busy-button" [appBusy]="busy()" (click)="presses.set(presses() + 1)">
                Start export
              </button>
              <button type="button" class="btn quiet sm" data-demo="busy-toggle" (click)="busy.set(!busy())">
                {{ busy() ? 'Finish the request' : 'Send the request' }}
              </button>
            </p>
            <p class="small" data-demo="busy-presses">Pressed {{ presses() }} times.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-avatars">
      <div class="m"><h2 class="side" id="g-avatars">Avatar</h2></div>
      <div class="c">
        <div class="demos" data-demo="avatars">
          <div class="demo">
            <p class="small">Any person</p>
            <p class="line"><app-avatar name="Kolby Jay Webb" /> Kolby Jay Webb</p>
          </div>
          @for (person of reviewees; track person.name) {
            <div class="demo">
              <p class="small">Reviewee {{ person.who }}</p>
              <p class="line"><app-avatar [name]="person.name" [who]="person.who" /> {{ person.name }}</p>
            </div>
          }
          <div class="demo">
            <p class="small">Sizes: 28, 36, 56 and 84</p>
            <p class="line">
              <app-avatar name="Tansy Wynn Lowe" [who]="1" size="sm" />
              <app-avatar name="Caspian Wrenlow" />
              <app-avatar name="Imogen Fathomley" size="lg" />
              <app-avatar name="Barnaby Quillfeather" size="xl" />
            </p>
          </div>
          <div class="demo">
            <p class="small">A group: overlap under 30 %, "+N" after three</p>
            <p class="line">
              <app-avatar-group [people]="reviewees.slice(0, 3)" />
              <app-avatar-group [people]="reviewees" />
              <app-avatar-group [people]="reviewees" size="sm" />
            </p>
          </div>
        </div>
        <div class="demos">
          @for (person of reviewees; track person.name) {
            <div class="demo">
              <p class="small">With completion</p>
              <p class="line">
                <app-avatar [name]="person.name" [who]="person.who" [progress]="progress[$index] / 12 * 100" />
                <span>{{ person.name }}<br /><span class="muted">{{ progress[$index] }} of 12</span></span>
              </p>
            </div>
          }
        </div>
        <div class="demos">
          @for (person of names; track person.name) {
            <div class="demo">
              <p class="line"><app-avatar [name]="person.name" [who]="person.who" /> {{ person.name }}</p>
            </div>
          }
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-status">
      <div class="m">
        <h2 class="side" id="g-status">Status</h2>
        <p class="small">A pill of wash, icon and word. Named statuses fix their own hue and icon; shapes keep the first build's mapping.</p>
      </div>
      <div class="c">
        <div class="line" data-demo="status-kinds">
          @for (kind of kinds; track kind.kind) {
            <app-status [kind]="kind.kind">{{ kind.word }}</app-status>
          }
          <app-status kind="active" [large]="true">Active, large</app-status>
        </div>
        <div class="demos" data-demo="status">
          <div class="demo"><p class="small">Hollow</p><app-status shape="hollow">Not started</app-status></div>
          <div class="demo"><p class="small">Half</p><app-status shape="half">In progress</app-status></div>
          <div class="demo"><p class="small">Filled, with a tick</p><app-status shape="filled">Submitted</app-status></div>
          <div class="demo"><p class="small">Alert</p><app-status shape="alert">Failed</app-status></div>
          <div class="demo"><p class="small">No shape</p><app-status shape="plain">Archived</app-status></div>
          <div class="demo">
            <p class="small">With a second fact beneath</p>
            <app-status shape="filled">Published</app-status>
            <p class="small">Draft in progress</p>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class GalleryActionsComponent {
  protected readonly icons = ICON_NAMES;
  protected readonly kinds: readonly { kind: StatusKind; word: string }[] = [
    { kind: 'draft', word: 'Draft' },
    { kind: 'active', word: 'Active' },
    { kind: 'closed', word: 'Closed' },
    { kind: 'computing', word: 'Results computing' },
    { kind: 'computed', word: 'Results computed' },
    { kind: 'released', word: 'Results released' },
    { kind: 'published', word: 'Published' },
    { kind: 'not-started', word: 'Not started' },
    { kind: 'in-progress', word: 'In progress' },
    { kind: 'submitted', word: 'Submitted' },
    { kind: 'below-minimum', word: '2 of 3 needed' },
    { kind: 'failed', word: 'Failed' },
    { kind: 'archived', word: 'Archived' },
  ];
  protected readonly busy = signal(false);
  protected readonly presses = signal(0);
  protected readonly missingShown = signal(false);

  protected readonly reviewees: readonly Person[] = [
    { name: 'Tansy Wynn Lowe', who: 1 },
    { name: 'Rajesh Keswick', who: 2 },
    { name: 'Nurul Hartley', who: 3 },
    { name: 'Lise Jo Hurst', who: 4 },
    { name: 'Ada Yarrow', who: 5 },
  ];
  protected readonly progress = [0, 4, 6, 9, 12];

  // The names of the edge cases: four parts, a title, one part, and
  // names in Chinese, in Tamil and with accented Latin letters.
  protected readonly names: readonly Person[] = [
    { name: 'Sable Amity van Rowan', who: 3 },
    { name: 'Dr Oda Bea Linden' },
    { name: 'Sukarno' },
    { name: '陈伟玲', who: 2 },
    { name: 'தமிழ்செல்வன் ராஜேந்திரன்', who: 4 },
    { name: 'Zoë Müller-Štěpánek', who: 5 },
  ];
}
