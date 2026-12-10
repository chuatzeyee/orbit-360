// Who responded, as a table or as the orbit of the cover: a row or a ring a rater
// group, a tick a response. A group that is not shown keeps its row or its ring, with
// the stand-in and no tick: there is no count in its view to draw. The count in the
// middle of the orbit is of the groups shown, as the report gives it.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type {
  WhoRespondedGroupView,
  WhoRespondedView,
} from '@orbit360/contract';
import { numberWord } from '../../report-view/format-figure';
import { NeueCountComponent } from '../kit/neue-count.component';
import { NeueTicksComponent } from '../kit/neue-ticks.component';
import { DESIGN_WORDS } from '../words';
import { blockIn, stepOf } from './block-motion';
import { ticksOf } from './data-shape';
import { WithheldComponent } from './withheld.component';

/** How far out the innermost ring stands, and how far each next one stands beyond it, in hundredths of the figure's width. */
const INNER = 18;
const APART = 9;
/** Each ring starts a little further round than the one inside it, so the ticks of two rings do not line up. */
const TURN = 24;

interface Ring {
  readonly group: WhoRespondedGroupView;
  readonly state: 'shown' | 'withheld' | 'none';
  readonly radius: string;
  /** Where each tick stands on the ring, in degrees from the top. */
  readonly angles: readonly number[];
}

const stateOf = (group: WhoRespondedGroupView): Ring['state'] =>
  group.outcome === 'SHOWN'
    ? 'shown'
    : group.outcome === 'WITHHELD'
      ? 'withheld'
      : 'none';

@Component({
  selector: 'app-dv-who-responded',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueCountComponent, NeueTicksComponent, WithheldComponent],
  host: { class: 'dv-who' },
  templateUrl: './who-responded.block.html',
})
export class WhoRespondedBlockComponent {
  readonly view = input.required<WhoRespondedView>();

  protected readonly words = DESIGN_WORDS;
  protected readonly motion = computed(() => blockIn(this.view()));
  protected readonly ticksOf = ticksOf;
  protected readonly stateOf = stateOf;

  protected readonly rings = computed((): readonly Ring[] =>
    this.view().groups.map((group, at) => {
      const count =
        group.outcome === 'SHOWN' ? (ticksOf(group.responses) ?? 0) : 0;
      return {
        group,
        state: stateOf(group),
        radius: `${INNER + at * APART}cqw`,
        angles: Array.from({ length: count }, (_, tick) =>
          Number(((360 / count) * tick + at * TURN).toFixed(2)),
        ),
      };
    }),
  );

  /** The orbit opens ring by ring where it is drawn in; otherwise it comes on whole. */
  protected readonly orbitIn = computed(() => {
    const { entrance, part } = this.motion();
    return entrance === 'DRAW' ? 'orbit' : part;
  });

  protected readonly hasComments = computed(() =>
    this.view().groups.some(
      (group) => group.outcome === 'SHOWN' && group.comments !== null,
    ),
  );

  protected step(at: number): number {
    return stepOf(this.motion().o, at);
  }

  /** Under a group that is not shown: how many would have had to respond, the cycle's own minimum. */
  protected fewerThan(minimum: number): string {
    return DESIGN_WORDS.fewerThan(numberWord(minimum));
  }
}
