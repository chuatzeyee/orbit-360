// The example report the front door shows and plays: the engine's own five-section
// example, built in the browser with the Reel design. Nobody in it has a name, no
// figure of it is written here, and nothing is read from or sent to any service.
import type { RateeReportDetail } from '@orbit360/contract';
import {
  reportDesignDefaultsReelDesign,
  reportingBoundTemplate,
  reportingExampleReport,
} from '@orbit360/engine';

/** The example the front door is drawn on. */
export const LANDING_EXAMPLE = 'FIVE_SECTIONS' as const;

/** What the example's report says it was built with. It is no stored template, so its identifiers name nothing. */
const IDENTITY = {
  templateId: 'example' as never,
  templateVersionId: 'example' as never,
  name: 'Reel',
  versionNumber: 1,
  isStandard: false,
};

let built: RateeReportDetail | undefined;

/** The example's report with the Reel design, built once. */
export function exampleReelReport(): RateeReportDetail {
  built ??= reportingExampleReport.exampleReport(
    LANDING_EXAMPLE,
    reportingBoundTemplate.boundTemplateFrom(
      reportDesignDefaultsReelDesign.REEL_REPORT_DESIGN,
      IDENTITY,
    ),
  );
  return built;
}
