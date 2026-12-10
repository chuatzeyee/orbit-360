import type {
  AnonymityDesignBlock,
  AnonymityView,
  CommentsDesignBlock,
  CommentsGroupView,
  CommentsQuestionView,
  CommentsView,
  KeyDesignBlock,
  KeyView,
  WhoRespondedDesignBlock,
  WhoRespondedGroupView,
  WhoRespondedView,
} from '@orbit360/contract';
import { capitalised } from '../../reporting/report/template/layout-labels';
import { bandLegendOf } from '../../reporting/report/template/layout-legend';
import { responsesShown } from '../calc/calculations';
import { isShown, scaleWords } from '../calc/format';
import type { ReleasedComments, ReleasedReport } from '../calc/released-types';
import type { BlockContext, ViewBase } from './context';
import { RESOLVE_WORDS } from './words';

/**
 * The blocks about people as views: comments by question and by group, who
 * responded, the account of anonymity and its notice, and the keys. A
 * comment of an anonymous group carries no name; only an identified group
 * is attributed, to the rater the report itself names. Every sentence about
 * a group that is not shown is the report's own and holds its minimum and
 * no count.
 */

/** Whom a group's comments are from: the rater of an identified group that is shown; never anyone for an anonymous group. */
function attributedTo(
  released: ReleasedReport,
  raterGroupType: CommentsGroupView['raterGroupType'],
): string | null {
  const group = released.groups.find(
    (each) => each.raterGroupType === raterGroupType,
  );
  return group !== undefined &&
    !group.anonymous &&
    group.state.outcome === 'SHOWN'
    ? group.state.by
    : null;
}

function questionViewOf(
  question: ReleasedComments,
  block: CommentsDesignBlock,
  released: ReleasedReport,
): CommentsQuestionView {
  return {
    id: question.id,
    title: question.title,
    text: question.text,
    section: question.section,
    groups: question.cells
      .filter(
        ({ raterGroupType }) =>
          block.groups === null || block.groups.includes(raterGroupType),
      )
      .map(({ raterGroupType, cell }): CommentsGroupView => {
        const label = released.words.name[raterGroupType];
        if (cell.outcome === 'RELEASED') {
          return {
            raterGroupType,
            label,
            outcome: 'RELEASED',
            by: attributedTo(released, raterGroupType),
            comments: cell.comments,
          };
        }
        return cell.outcome === 'WITHHELD'
          ? {
              raterGroupType,
              label,
              outcome: 'WITHHELD',
              minimum: cell.minimum,
            }
          : { raterGroupType, label, outcome: 'NO_ANSWER' };
      }),
  };
}

export function commentsViewOf(
  block: CommentsDesignBlock,
  base: ViewBase,
  context: BlockContext,
): CommentsView {
  const { released, subject } = context;
  const chosen = block.questions;
  const asked = released.comments.filter(({ id }) => {
    if (chosen === 'ALL') return true;
    if (chosen === 'SUBJECT') {
      return subject?.over === 'QUESTION_WITH_COMMENTS' && subject.key === id;
    }
    return (chosen as readonly string[]).includes(id);
  });
  const questions = asked.map((question) =>
    questionViewOf(question, block, released),
  );
  const any = questions.some(({ groups }) =>
    groups.some((group) => group.outcome === 'RELEASED'),
  );
  return {
    ...base,
    kind: 'COMMENTS',
    questions,
    leftOut: released.people.leftOut(block.groups),
    empty: any ? null : RESOLVE_WORDS.noComments,
  };
}

export function whoRespondedViewOf(
  block: WhoRespondedDesignBlock,
  base: ViewBase,
  context: BlockContext,
): WhoRespondedView {
  const { released } = context;
  const groups = released.groups.map(
    ({ raterGroupType, state }): WhoRespondedGroupView => {
      const label = released.words.name[raterGroupType];
      if (state.outcome === 'WITHHELD') {
        return {
          raterGroupType,
          label,
          outcome: 'WITHHELD',
          minimum: state.minimum,
        };
      }
      if (state.outcome === 'NO_RESPONSE') {
        return { raterGroupType, label, outcome: 'NO_RESPONSE' };
      }
      const counted = released.people.commentCounts.find(
        (each) => each.raterGroupType === raterGroupType,
      );
      return {
        raterGroupType,
        label,
        outcome: 'SHOWN',
        responses: String(state.responseCount),
        by: state.by,
        comments:
          block.commentCounts && counted !== undefined
            ? String(counted.count)
            : null,
      };
    },
  );
  const shown = responsesShown(released.groups);
  const said = groups.map((group) =>
    group.outcome === 'SHOWN'
      ? `${group.label} ${group.responses}`
      : `${group.label} ${group.outcome === 'WITHHELD' ? RESOLVE_WORDS.notShown.toLowerCase() : RESOLVE_WORDS.noResponse.toLowerCase()}`,
  );
  return {
    ...base,
    kind: 'WHO_RESPONDED',
    style: block.style,
    groups,
    responsesShown: isShown(shown) ? shown.text : null,
    summary: `${RESOLVE_WORDS.whoResponded}: ${said.join(', ')}`,
  };
}

/** The account of how anonymity works, or the notice of the groups not shown; `null` for a notice with no group to name. */
export function anonymityViewOf(
  block: AnonymityDesignBlock,
  base: ViewBase,
  context: BlockContext,
): AnonymityView | null {
  const { account, notice } = context.released.people;
  if (block.variant === 'ACCOUNT') {
    return {
      ...base,
      kind: 'ANONYMITY',
      variant: 'ACCOUNT',
      heading: null,
      lines: account,
      needed: null,
    };
  }
  return notice === null
    ? null
    : {
        ...base,
        kind: 'ANONYMITY',
        variant: 'NOTICE',
        heading: notice.heading,
        lines: [{ sentence: notice.explanation, identified: false }],
        needed: notice.needed,
      };
}

/** A key: the scale with its ends, the marks of others and self, or a band scheme's legend. */
export function keyViewOf(
  block: KeyDesignBlock,
  base: ViewBase,
  context: BlockContext,
): KeyView {
  const { released } = context;
  const scale = released.mainScale;
  const steps: number[] = [];
  if (scale !== null) {
    for (let value = scale.min; value <= scale.max; value += scale.step) {
      steps.push(value);
    }
  }
  const hasScheme =
    block.bandSchemeKey !== null &&
    released.bands.bandSchemes.some(({ key }) => key === block.bandSchemeKey);
  return {
    ...base,
    kind: 'KEY',
    variant: block.variant,
    scale:
      block.variant === 'SCALE' && scale !== null
        ? {
            min: scale.min,
            max: scale.max,
            minLabel: scale.minLabel ?? null,
            maxLabel: scale.maxLabel ?? null,
            words: scaleWords(scale),
            steps,
          }
        : null,
    marks:
      block.variant === 'MARKS'
        ? {
            others: capitalised(released.words.others),
            self: released.groups.some(
              ({ raterGroupType }) => raterGroupType === 'SELF',
            )
              ? released.words.name.SELF
              : null,
          }
        : null,
    bandSets:
      block.variant === 'BANDS' && hasScheme && block.bandSchemeKey !== null
        ? bandLegendOf(
            {
              kind: 'BAND_LEGEND',
              beside: false,
              title: 'Bands',
              bandSchemeKey: block.bandSchemeKey,
            },
            released.bands,
            released.places,
            scale,
          ).bandSets
        : [],
  };
}
