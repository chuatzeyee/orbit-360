// Test support. A fixture report as it would be under another template: one block of
// its layout changed, or left out. Nothing in the application imports it.
import type { RateeReportDetail, ReportBlockView } from '@orbit360/contract';

type Kind = ReportBlockView['kind'];
type Block<K extends Kind> = Extract<ReportBlockView, { kind: K }>;

/** The report with one block of its layout changed. */
export function withBlock<K extends Kind>(
  report: RateeReportDetail,
  kind: K,
  change: (block: Block<K>) => Block<K>,
): RateeReportDetail {
  return {
    ...report,
    layout: {
      ...report.layout,
      blocks: report.layout.blocks.map((block) =>
        block.kind === kind ? change(block as Block<K>) : block,
      ),
    },
  };
}

/** The report under a template that leaves a block out. */
export function withoutBlock(
  report: RateeReportDetail,
  ...kinds: readonly Kind[]
): RateeReportDetail {
  return {
    ...report,
    layout: {
      ...report.layout,
      blocks: report.layout.blocks.filter(
        (block) => !kinds.includes(block.kind),
      ),
    },
  };
}

/** The report with a block added after its head. */
export function withAdded(
  report: RateeReportDetail,
  block: ReportBlockView,
): RateeReportDetail {
  const [head, ...rest] = report.layout.blocks;
  return {
    ...report,
    layout: { ...report.layout, blocks: [head, block, ...rest] },
  };
}
