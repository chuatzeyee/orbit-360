import type {
  DesignBlock,
  DesignPage,
  RepeatOver,
  ReportDesign,
} from '@orbit360/contract';

/** A block where it stands: its page, its path in the design, and the repeat it is under. */
export interface PlacedBlock {
  readonly block: DesignBlock;
  readonly page: DesignPage;
  readonly pageIndex: number;
  readonly path: string;
  /** The block's own repeat, or else its page's; `null` for neither. */
  readonly repeat: RepeatOver | null;
}

/** Every block of a design, in order, with where it stands. */
export function blocksOf(
  design: Pick<ReportDesign, 'pages'>,
): readonly PlacedBlock[] {
  return design.pages.flatMap((page, pageIndex) =>
    page.blocks.map((block, at) => ({
      block,
      page,
      pageIndex,
      path: `pages.${pageIndex}.blocks.${at}`,
      repeat: block.repeat ?? page.repeat?.over ?? null,
    })),
  );
}
