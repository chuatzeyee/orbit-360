import type { ReportDesign } from '@orbit360/contract';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../report-template/standard-template';
import { designFromV1 } from '../migrate/from-v1';
import { deepFreeze } from './make';

/** The standard report as a design: the standard template read as one, kept as a value so it can be offered and tested. */
export const STANDARD_REPORT_DESIGN: ReportDesign = deepFreeze(
  designFromV1(STANDARD_REPORT_TEMPLATE_DEFINITION),
);
