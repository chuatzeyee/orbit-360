import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdminHome } from '@orbit360/contract';
import {
  IconComponent,
  OrbitComponent,
  ProgressRingComponent,
  StatusComponent,
} from '../../../shared/ui';
import { ChaseComponent } from './chase.component';
import { HERO, OTHER_VIEWS } from './dashboard-words';
import { greeting, longDate } from './greeting';
import { headline } from './headline';
import type { NextAction } from './next-actions';
import { OtherStatesComponent } from './other-states.component';
import { PaceGaugeComponent } from './pace-gauge.component';
import { SwitchCycleComponent } from './switch-cycle.component';

/**
 * The hero of the administrators' home: the date
 * and the cycle in view, a greeting, the headline of the rule
 * and, for an active cycle, the pace gauge, then what to do: for an active cycle the chase, whose copy button is the view's one go button;
 * otherwise the next actions. At the right, the share of responses in as a ring inside
 * an Orbit halo. The ring only draws figures that are written beside it, so it is
 * decoration.
 */
@Component({
  selector: 'app-home-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    IconComponent,
    OrbitComponent,
    ProgressRingComponent,
    StatusComponent,
    ChaseComponent,
    OtherStatesComponent,
    PaceGaugeComponent,
    SwitchCycleComponent,
  ],
  host: { class: 'home-hero rise', '[class.compact]': '!ring()' },
  templateUrl: './home-hero.component.html',
  styleUrl: './home-hero.component.scss',
})
export class HomeHeroComponent {
  readonly home = input.required<AdminHome>();
  readonly actions = input.required<readonly NextAction[]>();
  /** The signed-in administrator's display name; null where it is not known. */
  readonly name = input<string | null>(null);

  protected readonly words = HERO;

  protected readonly date = computed(() => longDate(this.home().today));
  /** "Good afternoon, Aster Selby": the full display name, never a guess at a first name. */
  protected readonly hello = computed(() =>
    greeting(this.home().readAt, this.name()),
  );
  protected readonly headline = computed(() => headline(this.home()));
  protected readonly active = computed(() => {
    const view = this.home().view;
    return view?.status === 'ACTIVE' ? view : null;
  });
  protected readonly closed = computed(() => {
    const view = this.home().view;
    return view?.status === 'CLOSED' ? view : null;
  });
  protected readonly archived = computed(() => {
    const { archivedCycleNamed, view } = this.home();
    return archivedCycleNamed
      ? OTHER_VIEWS.archived(archivedCycleNamed, view !== null)
      : '';
  });
  /** The ring: the share drawn, with the figure at its centre as the server gave it. */
  protected readonly ring = computed(() => {
    const active = this.active();
    if (active) {
      const percent = active.completion.percentComplete;
      return percent === null
        ? null
        : { value: percent, figure: `${percent}%`, caption: HERO.ringCaption };
    }
    const closed = this.closed();
    if (closed && closed.totalCount > 0) {
      return {
        // A drawing of the two counts, which the headline states.
        value: (closed.submittedCount / closed.totalCount) * 100,
        figure: String(closed.submittedCount),
        caption: HERO.closedCaption(closed.totalCount),
      };
    }
    return null;
  });
}
