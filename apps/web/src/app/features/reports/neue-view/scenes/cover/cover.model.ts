// What the cover draws, from the report alone: whose report it is, and the orbit of
// who answered, a ring a rater group and a tick a response. A group that is not shown
// has a ring with no tick, the same whatever lies behind it, since its entry holds no
// count to draw. The count in the middle is the summary's own, and a group is named as
// the report's template names it.
import type { RateeReportDetail, RaterGroupType } from '@orbit360/contract';
import { formatDate } from '../../../../../shared/ui/format/date';
import { blockOf } from '../../../report-view/layout-find';
import { NOT_SHOWN } from '../../../report-view/stand-ins/anonymity-words';
import { groupNameIn } from '../../scene/figures';
import { COVER_WORDS } from './cover.words';

export interface CoverRing {
  readonly group: RaterGroupType;
  readonly label: string;
  readonly state: 'shown' | 'withheld' | 'none';
  /** The responses of a shown group; null for any other. */
  readonly ticks: number | null;
  /** Where each tick stands on the ring, in degrees from the top. */
  readonly angles: readonly number[];
}

export interface CoverModel {
  readonly name: string;
  /** A name set one size down, or two: it wraps, and is never cut. Null for a name set at the cover's own size. */
  readonly len: 'long' | 'longer' | null;
  readonly jobTitle: string | null;
  readonly division: string | null;
  readonly cycle: string;
  readonly closedOn: string;
  readonly template: string;
  readonly rings: readonly CoverRing[];
  /** The responses of the shown groups together, as the summary counts them; null where the layout has no summary or no group is shown. */
  readonly answered: string | null;
  /** Whether that count is one: the word after it is then singular. */
  readonly one: boolean;
  /** The figure in words, for a reader who does not see it. */
  readonly summary: string;
}

/** The longest word the cover's own size holds on a line, and the most words. */
const WORD_MOST = 8;
const WORDS_MOST = 2;
/** The longest word and the longest name one size down holds; anything longer is set two sizes down. */
const LONG_WORD_MOST = 12;
const LONG_MOST = 26;

/** How far down a name is set so that it stands in no more than three lines beside the figure. */
export function lengthOf(name: string): CoverModel['len'] {
  const words = name.trim().split(/\s+/);
  const longest = Math.max(...words.map((word) => word.length));
  if (words.length <= WORDS_MOST && longest <= WORD_MOST) {
    return null;
  }
  return longest <= LONG_WORD_MOST && name.trim().length <= LONG_MOST
    ? 'long'
    : 'longer';
}

/** Each ring starts a little further round than the one outside it, so the ticks of two rings do not line up. */
const TURN = 24;

const anglesOf = (count: number, ring: number): readonly number[] =>
  Array.from({ length: count }, (_, at) =>
    Number(((360 / count) * at + ring * TURN).toFixed(2)),
  );

export function coverModel(report: RateeReportDetail): CoverModel {
  const rings = report.groups.map((group, at): CoverRing => {
    const base = {
      group: group.raterGroupType,
      label: groupNameIn(report, group.raterGroupType),
    };
    if (group.outcome === 'SHOWN') {
      return {
        ...base,
        state: 'shown',
        ticks: group.responseCount,
        angles: anglesOf(group.responseCount, at),
      };
    }
    return {
      ...base,
      state: group.outcome === 'WITHHELD' ? 'withheld' : 'none',
      ticks: null,
      angles: [],
    };
  });
  const summary = blockOf(report.layout, 'SUMMARY');
  const total = summary && summary.groupsShown > 0 ? summary.responses : null;
  const said = rings.map((ring) => {
    const state =
      ring.state === 'shown'
        ? String(ring.ticks)
        : ring.state === 'withheld'
          ? NOT_SHOWN
          : COVER_WORDS.none;
    return `${ring.label} ${state}`;
  });
  return {
    name: report.ratee.displayName,
    len: lengthOf(report.ratee.displayName),
    jobTitle: report.ratee.jobTitle,
    division: report.ratee.division,
    cycle: report.cycle.name,
    closedOn: formatDate(report.cycle.closedAt),
    template: report.template.name,
    rings,
    answered: total === null ? null : String(total),
    one: total === 1,
    summary: `${COVER_WORDS.figure}: ${said.join(', ')}`,
  };
}
