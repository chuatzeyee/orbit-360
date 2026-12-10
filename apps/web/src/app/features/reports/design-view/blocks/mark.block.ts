// A mark: the ring of the design's pages, one tick a page, grouped by chapter as the
// strip of the stage is, with a few lines in its middle. On the stage the ticks of the
// strip come down into it; elsewhere it is drawn at rest. It says what it is in words.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { MarkView } from '@orbit360/contract';
import { ringAngles } from '../kit/ring-angles';
import { blockIn } from './block-motion';

/** The chapters of a ring's ticks, as where each starts and ends. */
function chaptersOf(
  ticks: MarkView['ticks'],
): readonly { readonly start: number; readonly end: number }[] {
  const chapters: { start: number; end: number; chapter: number }[] = [];
  ticks.forEach(({ index, chapter }) => {
    const last = chapters[chapters.length - 1];
    if (last && last.chapter === chapter) {
      last.end = index + 1;
    } else {
      chapters.push({ start: index, end: index + 1, chapter });
    }
  });
  return chapters;
}

@Component({
  selector: 'app-dv-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'dv-mark' },
  template: `
    @let shown = view();
    @let m = motion();
    <div
      class="nv-ring"
      role="img"
      [attr.aria-label]="shown.label"
      [attr.data-in]="ringIn()"
    >
      @for (tick of ticks(); track tick.index) {
        <i
          class="nv-ring__t"
          [attr.data-i]="tick.index"
          [attr.data-g]="tick.chapter"
          [style.--nv-a]="tick.degrees + 'deg'"
        ></i>
      }
    </div>
    @if (shown.lines.length) {
      <p
        class="dv-mark__lines"
        [attr.data-in]="m.still ? null : 'fade'"
        [attr.data-o]="m.o + 5"
      >
        @for (line of shown.lines; track $index; let at = $index) {
          @if (at === strong()) {
            <b>{{ line }}</b>
          } @else {
            <span [class.nv-sub]="at < strong()">{{ line }}</span>
          }
        }
      </p>
    }
  `,
})
export class MarkBlockComponent {
  readonly view = input.required<MarkView>();

  protected readonly motion = computed(() => blockIn(this.view()));
  protected readonly ticks = computed(() =>
    ringAngles(chaptersOf(this.view().ticks)),
  );
  /** The line set large: the only one, or the second where a quiet line leads. */
  protected readonly strong = computed(() =>
    this.view().lines.length === 1 ? 0 : 1,
  );

  /** The ticks come down from the strip where the mark is drawn in; otherwise it comes on whole. */
  protected readonly ringIn = computed(() => {
    const { entrance, part } = this.motion();
    return entrance === 'DRAW' || entrance === 'TICKS' ? 'ring' : part;
  });
}
