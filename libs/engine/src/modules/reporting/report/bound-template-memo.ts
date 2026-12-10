import type { ReportTemplateVersionId } from '@orbit360/contract';
import {
  readBoundTemplate,
  type BoundTemplate,
  type TemplateVersionTable,
} from './bound-template';

/** How many template versions one service keeps read; a cycle is bound to one, and few are in use at once. */
export const REMEMBERED_VERSIONS = 32;

/**
 * Remembers the template versions already read and checked (report templates,: a
 * published version never changes), so that an export, which builds one
 * report for each ratee, reads and checks its cycle's version once rather
 * than once for each ratee. A read that fails is never remembered. The
 * oldest is forgotten once `limit` are held.
 */
export class BoundTemplateMemo {
  private readonly held = new Map<string, Promise<BoundTemplate>>();

  constructor(private readonly limit: number = REMEMBERED_VERSIONS) {}

  read(
    db: TemplateVersionTable,
    versionId: ReportTemplateVersionId,
  ): Promise<BoundTemplate> {
    const known = this.held.get(versionId);
    if (known !== undefined) {
      return known;
    }
    const reading = readBoundTemplate(db, versionId);
    this.remember(versionId, reading);
    reading.catch(() => this.held.delete(versionId));
    return reading;
  }

  private remember(versionId: string, reading: Promise<BoundTemplate>): void {
    if (this.held.size >= this.limit) {
      const oldest = this.held.keys().next().value;
      if (oldest !== undefined) {
        this.held.delete(oldest);
      }
    }
    this.held.set(versionId, reading);
  }
}
