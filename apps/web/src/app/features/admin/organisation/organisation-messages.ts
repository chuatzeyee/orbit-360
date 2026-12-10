import { ApiFailure } from '../../../core/api/api-failure';
import { type Notice, explain } from '../users/people-messages';
import type { DraftField } from './organisation-tree';

/** A refusal on the Organisation page: beside the name or the code, or in an alert. */
export interface OrgExplained {
  readonly fields: Readonly<Partial<Record<DraftField, string>>>;
  readonly notice: Notice | null;
}

const TAKEN: Readonly<Record<DraftField, string>> = {
  name: 'Another entry here already has this name.',
  code: 'Another entry here already has this code.',
};

const DRAFT_FIELDS: readonly string[] = ['name', 'code'];

/**
 * A refused or failed call of the organisation routes in the page's words. A name or a
 * code that is taken, and a field the server finds at fault, are said beside that
 * field; everything else is said as the people directory says it, so that
 * the two pages never disagree.
 */
export function explainOrg(error: unknown, general: string): OrgExplained {
  if (error instanceof ApiFailure) {
    if (error.code === 'ORG_UNIT_TAKEN') {
      const field = error.detailsFor('ORG_UNIT_TAKEN')?.field ?? 'name';
      return { fields: { [field]: TAKEN[field] }, notice: null };
    }
    if (error.code === 'VALIDATION_FAILED') {
      const named = (
        error.detailsFor('VALIDATION_FAILED')?.fields ?? []
      ).filter(({ path }) => DRAFT_FIELDS.includes(path));
      if (named.length > 0) {
        return {
          fields: Object.fromEntries(
            named.map(({ path, message }) => [path, message]),
          ),
          notice: null,
        };
      }
    }
  }
  return { fields: {}, notice: explain(error, general).notice };
}
