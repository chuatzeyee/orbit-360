import type { ReportDesign, StartingDesign } from '@orbit360/contract';
import { BLANK_REPORT_DESIGN } from './blank-design';
import { REEL_REPORT_DESIGN } from './reel-design';
import { STANDARD_REPORT_DESIGN } from './standard-design';

/** The designs a new template may start from. */
export const STARTING_DESIGNS_BY_NAME: Readonly<
  Record<StartingDesign, ReportDesign>
> = {
  REEL: REEL_REPORT_DESIGN,
  STANDARD: STANDARD_REPORT_DESIGN,
  BLANK: BLANK_REPORT_DESIGN,
};

export function startingDesignOf(name: StartingDesign): ReportDesign {
  return STARTING_DESIGNS_BY_NAME[name];
}
