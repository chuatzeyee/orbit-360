import type { ReportDesign, StoredReportDefinition } from '@orbit360/contract';
import { designFromV1 } from './from-v1';

/** The design of a stored definition: a design as it is, a version 1 read as one. Nothing is rewritten. */
export function designOf(stored: StoredReportDefinition): ReportDesign {
  return stored.schemaVersion === 2 ? stored : designFromV1(stored);
}
