import type { QuerySeries, RaterGroupType } from '@orbit360/contract';
import type { ReportWords } from '../../reporting/report/template/layout-labels';
import { capitalised } from '../../reporting/report/template/layout-labels';
import type { Member } from './calculations';
import type { ReleasedGroup } from './released-types';

/**
 * The columns a series gives: whose figure each is, and its heading in the
 * report's words. A group the cycle does not use has no column. Which
 * groups have a column is read from the cycle's groups and the query alone,
 * never from a result, so a column is there whether its group is shown or
 * withheld.
 */
export interface SeriesColumn {
  readonly key: string;
  readonly label: string;
  /** Whose figure; `null` for the one column of a calculation that takes no series. */
  readonly member: Member | null;
}

const groupColumn = (
  type: RaterGroupType,
  words: ReportWords,
): SeriesColumn => ({
  key: type,
  label: words.name[type],
  member: type,
});

const othersColumn = (words: ReportWords): SeriesColumn => ({
  key: 'OTHERS',
  label: capitalised(words.others),
  member: 'OTHERS',
});

/** The rater groups the cycle uses that a choice of groups keeps, in the fixed order; all for `null`. */
export function groupsKept(
  groups: readonly ReleasedGroup[],
  chosen: readonly RaterGroupType[] | null,
): readonly ReleasedGroup[] {
  return groups.filter(
    ({ raterGroupType }) => chosen === null || chosen.includes(raterGroupType),
  );
}

export function columnsOf(
  series: QuerySeries,
  groups: readonly ReleasedGroup[],
  words: ReportWords,
  valueLabel: string,
): readonly SeriesColumn[] {
  switch (series.kind) {
    case 'NONE':
      return [{ key: 'VALUE', label: valueLabel, member: null }];
    case 'ALL_OTHERS':
      return [othersColumn(words)];
    case 'SELF_AND_OTHERS':
      return [
        othersColumn(words),
        ...(groups.some(({ raterGroupType }) => raterGroupType === 'SELF')
          ? [groupColumn('SELF', words)]
          : []),
      ];
    case 'RATER_GROUPS':
      return groupsKept(groups, series.groups).map(({ raterGroupType }) =>
        groupColumn(raterGroupType, words),
      );
  }
}
