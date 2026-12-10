/**
 * Orbit wire contract: the query of a table, a figure or a big number of a
 * report design. It is built from choices: nothing is typed and there is no
 * expression language. The grain is the released cell, a question and a
 * rater group; no choice here cuts finer, so no design can separate one
 * rater of an anonymous group.
 */
import type {
  Calculation,
  QueryFormat,
  QueryOnly,
  QuerySortBy,
  RaterGroupType,
  QuerySortDirection,
} from './enums';
import type { DecimalPlaces } from './figures/exact-figure';

/** One chosen item: a section by its key, or a question by its identifier. */
export interface QueryItem {
  readonly kind: 'SECTION' | 'QUESTION';
  readonly key: string;
}

export type QueryRows =
  | { readonly source: 'OVERALL' }
  /** `null` is every section. */
  | { readonly source: 'SECTIONS'; readonly keys: readonly string[] | null }
  | {
      readonly source: 'QUESTIONS';
      /** Every question, those of the repeat's subject, or those of one section. */
      readonly of: 'ALL' | 'SUBJECT' | { readonly section: string };
    }
  | {
      readonly source: 'RATER_GROUPS';
      readonly groups: readonly RaterGroupType[] | null;
    }
  | { readonly source: 'ITEMS'; readonly items: readonly QueryItem[] }
  /** The values of the main scale: the spread of ratings. */
  | { readonly source: 'SCALE_VALUES' }
  /** The one section or rater group a repeat is at. */
  | { readonly source: 'SUBJECT' };

export type QuerySeries =
  | { readonly kind: 'NONE' }
  | { readonly kind: 'ALL_OTHERS' }
  | { readonly kind: 'SELF_AND_OTHERS' }
  | {
      readonly kind: 'RATER_GROUPS';
      readonly groups: readonly RaterGroupType[] | null;
    };

export type QueryPickRule =
  | { readonly kind: 'ALL' }
  | {
      readonly kind: 'TOP' | 'BOTTOM';
      /** 1 to 10. */
      readonly n: number;
      readonly by: Calculation;
    };

export interface QuerySort {
  readonly by: QuerySortBy;
  readonly direction: QuerySortDirection;
}

export interface QueryFormatRule {
  /** `null` takes the design's own decimal places. */
  readonly decimals: DecimalPlaces | null;
  readonly as: QueryFormat;
}

export interface DesignQuery {
  readonly rows: QueryRows;
  readonly series: QuerySeries;
  readonly calculation: Calculation;
  readonly pick: QueryPickRule;
  readonly only: QueryOnly;
  readonly sort: QuerySort;
  /** 1 to 60; `null` for no limit. */
  readonly limit: number | null;
  readonly format: QueryFormatRule;
}
