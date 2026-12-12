import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import {
  LEVEL_HUES,
  type DrawnLevel,
} from '../../admin/organisation/structure/structure-editor.component';
import { STRUCTURE } from '../../admin/organisation/structure/structure-words';
import { NO_STAGE, SETUP_STAGE } from '../motion/setup-stage';

/** The most dots a level's rail carries. */
const BEADS_MOST = 6;

interface Drawn {
  readonly keys: readonly number[];
  readonly names: ReadonlyMap<number, string>;
  /** Where each level's name stood, by the level. */
  readonly tops: ReadonlyMap<number, number>;
}

/**
 * The structure as it is being typed, drawn with the product's own mark:
 * the orbit with a ring for each level, and beneath it each level as a rail
 * that is wider than the one above, with dots for what it will hold. The
 * mark unrolls into the rails when a shape is chosen; a level added grows
 * its rail, a level moved carries its name across, a level renamed changes
 * its word where it stands. A picture of what the fields beside it say, so
 * it is hidden from assistive technology.
 */
@Component({
  selector: 'app-structure-diagram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './structure-diagram.component.scss',
  template: `
    <div
      #dg
      class="dg"
      aria-hidden="true"
      data-in="unroll"
      data-o="1"
      [class.flat]="levels().length === 0"
      [class.settled]="flat()"
      [style.--n]="levels().length"
    >
      <div class="mark">
        @for (level of levels(); track $index) {
          <i class="wz-mr" [class]="'h-' + hues[$index]" [style.--i]="$index"></i>
        }
        <i class="wz-one"></i>
        <i class="wz-hub"></i>
        @for (level of levels(); track $index) {
          <i class="wz-fly" [class]="'h-' + hues[$index]" [style.--i]="$index"></i>
        }
      </div>
      <ol class="tiers">
        @for (level of levels(); track $index; let i = $index) {
          <li class="wz-tier" [class]="'h-' + hues[i]" [style.--i]="i">
            <span class="wz-lab">{{ level.name || words.level(i + 1) }}</span>
            <span class="box">
              @if (i > 0) {
                <i class="wz-trunk"></i>
              }
              <i class="wz-rail"></i>
              <span class="beads">
                @for (bead of beads(level, i); track bead) {
                  <i class="wz-bead"></i>
                }
              </span>
            </span>
          </li>
        } @empty {
          <li class="wz-tier none">
            <span class="box">
              <i class="wz-rail"></i>
              <span class="beads">
                @for (bead of everyone; track bead) {
                  <i class="wz-bead"></i>
                }
              </span>
            </span>
          </li>
        }
      </ol>
    </div>
  `,
})
export class StructureDiagramComponent {
  private readonly stage = inject(SETUP_STAGE, { optional: true }) ?? NO_STAGE;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dg = viewChild.required<ElementRef<HTMLElement>>('dg');

  /** The levels as typed, from the top. */
  readonly levels = input.required<readonly DrawnLevel[]>();
  /** No levels, and that is what was chosen: everyone stands in one ring. */
  readonly flat = input(false);

  protected readonly hues = LEVEL_HUES;
  protected readonly words = STRUCTURE;
  /** With no levels, everyone stands on one rail. */
  protected readonly everyone = [0, 1, 2, 3, 4];

  private was: Drawn | null = null;
  private wasFlat = false;

  constructor() {
    afterRenderEffect(() => {
      const levels = this.levels();
      const flat = this.flat();
      untracked(() => {
        this.drawn(levels);
        this.settled(flat);
      });
    });
  }

  /** No levels was chosen: the ring closes round the hub, and everyone lands on the one rail. */
  private settled(flat: boolean): void {
    const was = this.wasFlat;
    this.wasFlat = flat;
    if (!flat || was || !this.stage.moves()) {
      return;
    }
    const root = this.dg().nativeElement;
    this.stage.play(root.querySelector('.wz-one'), 'node');
    this.stage.play(root.querySelector('.wz-tier.none .wz-rail'), 'tier');
    this.stage.play(root.querySelector('.wz-tier.none .beads'), 'nodes');
  }

  /** One dot more a level, until real entries say how many. */
  protected beads(level: DrawnLevel, at: number): readonly number[] {
    const count = Math.min(BEADS_MOST, level.units > 0 ? level.units : at + 1);
    return Array.from({ length: count }, (_, bead) => bead);
  }

  /** The drawing has been made again: what changed in it is what moves. */
  private drawn(levels: readonly DrawnLevel[]): void {
    const root = this.dg().nativeElement;
    const labs = Array.from(root.querySelectorAll<HTMLElement>('.wz-lab'));
    const now: Drawn = {
      keys: levels.map(({ key }) => key),
      names: new Map(levels.map(({ key, name }) => [key, name])),
      tops: new Map(
        levels.map(({ key }, at) => [
          key,
          labs[at]?.getBoundingClientRect().top ?? 0,
        ]),
      ),
    };
    const was = this.was;
    this.was = now;
    if (!was || !this.stage.moves()) {
      return;
    }
    const kept = now.keys.filter((key) => was.keys.includes(key));
    if (kept.length === 0) {
      // A shape was chosen, or the first level added: the mark unrolls into it.
      if (now.keys.length > 0 || was.keys.length > 0) {
        this.stage.replay(this.host.nativeElement);
      }
      return;
    }
    const tiers = Array.from(root.querySelectorAll('.wz-tier'));
    const marks = Array.from(root.querySelectorAll('.wz-mr'));
    // The rails keep their places; a level added is a rail more at the foot, and a ring more round the mark.
    for (let at = was.keys.length; at < now.keys.length; at += 1) {
      this.stage.play(tiers[at], 'tier-in');
      this.stage.play(marks[at], 'arc');
    }
    now.keys.forEach((key, at) => {
      const lab = labs[at];
      if (!was.keys.includes(key)) {
        this.stage.play(lab, 'swap');
      } else {
        // A name crosses to its level's new place, and a name typed over changes where it stands.
        this.stage.slide(lab, 0, (was.tops.get(key) ?? 0) - (now.tops.get(key) ?? 0));
        if (was.names.get(key) !== now.names.get(key)) {
          this.stage.play(lab, 'swap');
        }
      }
    });
  }
}
