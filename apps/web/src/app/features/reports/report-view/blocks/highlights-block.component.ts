import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { HighlightKind, HighlightsBlockView } from '@orbit360/contract';
import {
  IconComponent,
  type IconName,
  type Tone,
  uniqueName,
} from '../../../../shared/ui';

const LOOK: Readonly<
  Record<HighlightKind, { label: string; icon: IconName; tone: Tone }>
> = {
  HIGHEST: { label: 'Top strength', icon: 'strength', tone: 'emerald' },
  LOWEST: { label: 'Development area', icon: 'develop', tone: 'amber' },
  HIDDEN_STRENGTH: {
    label: 'Hidden strength',
    icon: 'hidden-strength',
    tone: 'royal',
  },
  BLIND_SPOT: { label: 'Blind spot', icon: 'blind-spot', tone: 'coral' },
};

/**
 * The `HIGHLIGHTS` block: the category
 * others rate highest and the one they rate lowest, then the widest gap each way
 * between self and others, each card as the server sends it. The client finds none:
 * the layout leaves the block out where there is none, and sends the note on
 * the template's gap and the "no gap" line with it.
 */
@Component({
  selector: 'app-highlights-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    class: 'card',
    role: 'region',
    '[attr.aria-labelledby]': 'id',
  },
  template: `
    <div class="card-h">
      <span class="tile t-iris"><app-icon name="computed" /></span>
      <div class="h">
        <h2 class="item" [id]="id">{{ block().title }}</h2>
        <span class="small">{{ block().note }}</span>
      </div>
    </div>
    <div class="card-b">
      <ul class="hl-grid" role="list">
        @for (card of cards(); track card.kind) {
          <li class="hl" [class]="'t-' + card.tone">
            <span class="tile sm"
              ><app-icon [name]="card.icon" [size]="16"
            /></span>
            <span class="overline">{{ card.label }}</span>
            <h3 class="hl-name">{{ card.name }}</h3>
            <p>{{ card.sentence }}</p>
          </li>
        }
      </ul>
      @if (block().noGap; as noGap) {
        <p class="small no-gap">
          <app-icon name="check" [size]="14" />{{ noGap }}
        </p>
      }
    </div>
  `,
  styleUrl: './highlights-block.component.scss',
})
export class HighlightsBlockComponent {
  readonly block = input.required<HighlightsBlockView>();

  protected readonly id = uniqueName('highlights');

  protected readonly cards = computed(() =>
    this.block().items.map((item) => ({ ...item, ...LOOK[item.kind] })),
  );
}
