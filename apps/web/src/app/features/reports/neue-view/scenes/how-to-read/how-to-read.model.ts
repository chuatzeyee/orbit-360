// What the page of how to read the report draws: who answered, how anonymity works for
// the groups this cycle uses, and the scale the ratings are on. A group that is not
// shown has its words and its minimum in words, and never a count or a tick. The
// account of anonymity is the layout's own, sentence for sentence, and a group is named
// as the report's template names it.
import type {
  RateeReportDetail,
  RaterGroupType,
  ReportGroup,
} from '@orbit360/contract';
import { numberWord } from '../../../report-view/format-figure';
import { blockOf } from '../../../report-view/layout-find';
import { NOT_SHOWN } from '../../../report-view/stand-ins/anonymity-words';
import { isAnonymous } from '../../../report-view/stand-ins/group-words';
import { groupNameIn } from '../../scene/figures';
import { WHO_CARRY } from '../../scene/scene.contract';
import { HOW_WORDS } from './how-to-read.words';

export interface GroupRow {
  readonly group: RaterGroupType;
  readonly label: string;
  readonly state: 'shown' | 'withheld' | 'none';
  /** The count of a shown group as text, or the words that stand in its place. */
  readonly count: string;
  /** A line under the label: why a group is not shown. */
  readonly detail: string | null;
  /** A tick a response for a shown group; null for any other. */
  readonly ticks: number | null;
  /** Whether the group's answers are shown as its own: self and the manager. */
  readonly attributed: boolean;
  readonly carry: string;
}

export interface ScaleModel {
  readonly min: string;
  readonly max: string;
  readonly minLabel: string | null;
  readonly maxLabel: string | null;
  /** How many values the scale has: a tick each. */
  readonly steps: number;
}

export interface HowToReadModel {
  readonly groups: readonly GroupRow[];
  /** The layout's account of anonymity, sentence for sentence; empty where its template has none. */
  readonly anonymity: readonly string[];
  readonly scale: ScaleModel | null;
  /** The statement of a report about whom nothing can be shown; null otherwise. */
  readonly statement: string | null;
}

function rowOf(report: RateeReportDetail, group: ReportGroup): GroupRow {
  const type = group.raterGroupType;
  const base = {
    group: type,
    label: groupNameIn(report, type),
    attributed: !isAnonymous(type),
    carry: WHO_CARRY[type],
  };
  if (group.outcome === 'SHOWN') {
    return {
      ...base,
      state: 'shown',
      count: String(group.responseCount),
      detail: null,
      ticks: group.responseCount,
    };
  }
  if (group.outcome === 'WITHHELD') {
    return {
      ...base,
      state: 'withheld',
      count: NOT_SHOWN,
      detail: HOW_WORDS.fewerThan(numberWord(group.minimum)),
      ticks: null,
    };
  }
  return {
    ...base,
    state: 'none',
    count: HOW_WORDS.noResponse,
    detail: null,
    ticks: null,
  };
}

export function howToReadModel(report: RateeReportDetail): HowToReadModel {
  const main = report.combined?.mainScale ?? null;
  return {
    groups: report.groups.map((group) => rowOf(report, group)),
    anonymity: (blockOf(report.layout, 'ANONYMITY_ACCOUNT')?.lines ?? []).map(
      (line) => line.sentence,
    ),
    scale: main
      ? {
          min: String(main.min),
          max: String(main.max),
          minLabel: main.minLabel,
          maxLabel: main.maxLabel,
          steps: Math.round((main.max - main.min) / main.step) + 1,
        }
      : null,
    statement: report.layout.nothingToShow,
  };
}
