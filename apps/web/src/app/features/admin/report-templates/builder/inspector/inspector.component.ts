import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import type { DesignBlock } from '@orbit360/contract';
import {
  IconComponent,
  type IconName,
  TabPanelComponent,
  TabsComponent,
} from '../../../../../shared/ui';
import { BuilderStore, type InspectorTab } from '../builder.store';
import { pageNameOf } from '../canvas/block-names';
import { placeWords } from '../canvas/grid-moves';
import { ThemePanelComponent } from '../theme/theme-panel.component';
import { GlyphComponent, type GlyphName } from '../ui/glyph.component';
import { BLOCK_KINDS, BUILDER, pageWords } from '../words';
import { BlockContentComponent } from './block-content.component';
import { BlockLookComponent, LOOK_KINDS } from './block-look.component';
import { MotionTabComponent } from './motion-tab.component';
import { PageSettingsComponent } from './page-settings.component';
import { PositionGroupComponent } from './position-group.component';
import { QueryTabComponent } from './query-tab.component';

/** The icon of each kind of block, from the product's own set; a line and a space are the builder's. */
export const KIND_ICONS: Readonly<
  Record<DesignBlock['kind'], IconName | null>
> = {
  HEADING: 'title',
  RICH_TEXT: 'text-answer',
  TABLE: 'table',
  FIGURE: 'chart',
  BIG_NUMBER: 'gauge',
  SEPARATOR: null,
  SPACER: null,
  COMMENTS: 'comment',
  WHO_RESPONDED: 'people',
  ANONYMITY: 'anonymity',
  PAGE_NUMBER: 'questions',
  COPYRIGHT: 'info',
  FACTS: 'choice',
  KEY: 'key',
  MARK: 'cycle',
};
export const KIND_GLYPHS: Readonly<
  Partial<Record<DesignBlock['kind'], GlyphName>>
> = { SEPARATOR: 'line', SPACER: 'space' };

const QUERY_KINDS: readonly DesignBlock['kind'][] = [
  'TABLE',
  'FIGURE',
  'BIG_NUMBER',
];
const NO_CONTENT: readonly DesignBlock['kind'][] = [
  'TABLE',
  'FIGURE',
  'SEPARATOR',
  'SPACER',
];

/** The tabs a block of a kind has, in order. */
export function tabsOf(kind: DesignBlock['kind']): readonly InspectorTab[] {
  return [
    ...(NO_CONTENT.includes(kind) ? [] : (['CONTENT'] as const)),
    ...(QUERY_KINDS.includes(kind) ? (['QUERY'] as const) : []),
    ...(LOOK_KINDS.includes(kind) ? (['LOOK'] as const) : []),
    ...(kind === 'SPACER' ? [] : (['MOTION'] as const)),
  ];
}

const PAGE_TABS: readonly InspectorTab[] = ['PAGE', 'LOOK', 'MOTION'];

/**
 * The right-hand column: the settings of what is chosen. A block has up to
 * four tabs (content, query, look, motion) and its position beneath them; a
 * page has its own three; the theme takes the whole column while it is open.
 * A design that cannot be changed is shown with every control disabled.
 */
@Component({
  selector: 'app-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BlockContentComponent,
    BlockLookComponent,
    GlyphComponent,
    IconComponent,
    MotionTabComponent,
    PageSettingsComponent,
    PositionGroupComponent,
    QueryTabComponent,
    TabPanelComponent,
    TabsComponent,
    ThemePanelComponent,
  ],
  templateUrl: './inspector.component.html',
  styleUrl: './inspector.component.scss',
})
export class InspectorComponent {
  protected readonly store = inject(BuilderStore);

  protected readonly words = BUILDER;
  protected readonly kinds = BLOCK_KINDS;
  protected readonly icons = KIND_ICONS;
  protected readonly glyphs = KIND_GLYPHS;

  protected readonly pageName = pageNameOf;
  protected readonly tabs = computed<readonly InspectorTab[]>(() => {
    const block = this.store.block();
    return block ? tabsOf(block.kind) : PAGE_TABS;
  });
  /** The tab asked for, or the first the selection has. */
  protected readonly tab = computed<InspectorTab>(() => {
    const tabs = this.tabs();
    const asked = this.store.tab();
    return tabs.includes(asked) ? asked : tabs[0];
  });
  protected readonly where = computed(() => {
    const block = this.store.block();
    const pages = this.store.design()?.pages.length ?? 0;
    const page = pageWords(this.store.pageIndex(), pages);
    return block ? `${page}, ${placeWords(block)}` : page;
  });
  /** A table, a figure or a big number: a block with a query. */
  protected readonly queried = computed(() => {
    const block = this.store.block();
    return block &&
      (block.kind === 'TABLE' ||
        block.kind === 'FIGURE' ||
        block.kind === 'BIG_NUMBER')
      ? block
      : null;
  });

  protected has(tab: InspectorTab): boolean {
    return this.tabs().includes(tab);
  }

  protected choose(tab: string | undefined): void {
    if (tab !== undefined) this.store.tab.set(tab as InspectorTab);
  }
}
