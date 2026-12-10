import type { ParamMap, Params } from '@angular/router';
import {
  type AssignmentStatus,
  type RaterGroupType,
  isAssignmentStatus,
  isRaterGroupType,
} from '@orbit360/contract';
import type { PageQuery } from '../../../../shared/ui/list/paged-list';

/**
 * The query of a cycle's assignment list as the address holds it (the route's `search`,
 * `raterGroupType` and `status`): the page, the words
 * searched for, and one rater group and one status when they are chosen.
 */
export interface AssignmentQuery extends PageQuery {
  readonly search?: string;
  readonly raterGroupType?: RaterGroupType;
  readonly status?: AssignmentStatus;
}

/** `?page=2&search=ann&group=PEER&status=PENDING`; nothing for what is left at its default. */
export const BY_PAGE_AND_FILTERS = {
  fromAddress: (params: ParamMap): AssignmentQuery => {
    const page = Number(params.get('page'));
    const search = params.get('search')?.trim();
    const group = params.get('group');
    const status = params.get('status');
    return {
      page: Number.isInteger(page) && page > 1 ? page : 1,
      ...(search ? { search } : {}),
      ...(isRaterGroupType(group) ? { raterGroupType: group } : {}),
      ...(isAssignmentStatus(status) ? { status } : {}),
    };
  },
  toAddress: (query: AssignmentQuery): Params => ({
    page: query.page > 1 ? query.page : null,
    search: query.search || null,
    group: query.raterGroupType ?? null,
    status: query.status ?? null,
  }),
} as const;

/** Whether any filter narrows the list: an empty list then means "no match", not "none". */
export function isNarrowed(query: AssignmentQuery): boolean {
  return !!query.search || !!query.raterGroupType || !!query.status;
}
