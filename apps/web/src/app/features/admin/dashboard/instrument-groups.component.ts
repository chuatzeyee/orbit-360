import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { ActiveCycleHome, RaterGroupCompletion } from '@orbit360/contract';
import {
  type DialGroup,
  IconComponent,
  TickDialComponent,
  TickStripComponent,
  type TickTone,
  uniqueName,
} from '../../../shared/ui';
import { RATER_GROUP_WORD, outOf } from '../users/stand-ins';
import { GROUPS } from './instrument-words';
import { GROUP_OF } from './rater-group-table.component';

const DIAL_SIZE = 236;
/** The most ticks a legend strip draws: 24 ticks and their gaps are 118 pixels. */
const LEGEND_TICKS = 24;

/** One row of the legend: the group's name, its ticks and its figures in words. */
interface LegendRow {
  readonly name: string;
  readonly tone: TickTone;
  readonly n: number;
  readonly on: number;
  readonly saved: number;
  readonly figures: string;
  readonly label: string;
}

function legendRow(group: RaterGroupCompletion): LegendRow {
  const name = RATER_GROUP_WORD[group.raterGroupType];
  return {
    name,
    tone: GROUP_OF[group.raterGroupType],
    n: group.totalCount,
    on: group.submittedCount,
    saved: group.inProgressCount,
    figures: outOf(group.submittedCount, group.totalCount),
    label: GROUPS.legend(name, group.submittedCount, group.totalCount),
  };
}

/**
 * The "By rater group" panel of the Instrument dashboard: the
 * Dial, one tick per form round a circle, the ticks of each rater group together and
 * the ones in filled in the group's tone, with the share in at its centre; then a
 * legend of one tick strip per group with its figures; then the anonymity note with the
 * cycle's own minimum. Every figure is the server's, in the server's order of groups.
 */
@Component({
  selector: 'app-instrument-groups',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TickDialComponent, TickStripComponent],
  template: `
    <section
      class="panel dial-panel"
      role="region"
      [attr.aria-labelledby]="headingId"
    >
      <header>
        <div>
          <h2 [id]="headingId">{{ words.heading }}</h2>
          <p>{{ words.sub }}</p>
        </div>
      </header>
      <app-tick-dial
        [groups]="dial()"
        [size]="dialSize"
        [big]="big()"
        [small]="big() ? words.formsIn : ''"
        [label]="dialLabel()"
      />
      <div class="legend">
        @for (row of legend(); track row.name) {
          <div>
            <span>{{ row.name }}</span>
            <app-tick-strip
              [n]="row.n"
              [on]="row.on"
              [saved]="row.saved"
              [tone]="row.tone"
              [label]="row.label"
              [most]="legendTicks"
            />
            <span class="num">{{ row.figures }}</span>
          </div>
        }
      </div>
      @if (note(); as note) {
        <p class="note"><app-icon name="withheld" [size]="16" />{{ note }}</p>
      }
    </section>
  `,
  styles: `
    @use '../../../shared/ui/instrument/instrument';

    :host {
      display: block;
      min-width: 0;
    }

    .dial-panel {
      display: grid;
      justify-items: center;
      align-content: start;
    }

    .dial-panel > header,
    .dial-panel > .legend,
    .dial-panel > .note {
      justify-self: stretch;
    }

    .dial-panel > .legend {
      margin-top: var(--space-4);
    }

    // The strip is capped so that the name, the strip and the figures share one line.
    .legend div {
      grid-template-columns: 100px minmax(0, 1fr) auto;
    }

    .dial-panel > .note {
      margin-top: var(--space-4);
    }

    .note app-icon {
      flex: none;
      margin-top: 2px;
      color: var(--ink-3);
    }
  `,
})
export class InstrumentGroupsComponent {
  readonly view = input.required<ActiveCycleHome>();

  protected readonly words = GROUPS;
  protected readonly dialSize = DIAL_SIZE;
  /** At most this many ticks per legend strip, so that it fits beside its name. */
  protected readonly legendTicks = LEGEND_TICKS;
  protected readonly headingId = uniqueName('by-rater-group');

  protected readonly dial = computed((): readonly DialGroup[] =>
    this.view().byRaterGroup.map((group) => ({
      n: group.totalCount,
      done: group.submittedCount,
      tone: GROUP_OF[group.raterGroupType],
    })),
  );
  protected readonly big = computed(() => {
    const percent = this.view().completion.percentComplete;
    return percent === null ? '' : `${percent}%`;
  });
  protected readonly dialLabel = computed(() => {
    const { submittedCount, totalCount, percentComplete } =
      this.view().completion;
    return GROUPS.dial(submittedCount, totalCount, percentComplete);
  });
  protected readonly legend = computed(() =>
    this.view().byRaterGroup.map(legendRow),
  );
  protected readonly note = computed(() => {
    const minimum = this.view().reportsAtRisk.minimum;
    return minimum === null ? '' : GROUPS.note(minimum);
  });
}
