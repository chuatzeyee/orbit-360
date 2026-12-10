import type {
  FigureRowView,
  QuestionByQuestionBlockView,
} from '@orbit360/contract';
import { render, words, wordsOf } from '../testing/render';
import { GroupedQuestionsBlockComponent } from './grouped-questions-block.component';

const strong = {
  bandSetKey: 'overview',
  position: 3,
  label: 'Strong',
  meaning: 'STRENGTH' as const,
};

const question = (
  key: string,
  name: string,
  others: FigureRowView['others'],
): FigureRowView => ({
  itemKind: 'QUESTION',
  key,
  name,
  questionCount: 1,
  others,
  groups: [
    {
      raterGroupType: 'MANAGER',
      outcome: 'RELEASED',
      text: '8.0',
      band: strong,
      ratingCount: 1,
    },
    {
      raterGroupType: 'PEER',
      outcome: 'WITHHELD',
      reason: 'TOO_FEW_RESPONSES',
      minimum: 3,
    },
  ],
  children: [],
});

/** as the server lays them out: band only, under competencies. */
const GROUPED: QuestionByQuestionBlockView = {
  kind: 'QUESTION_BY_QUESTION',
  title: 'Your items',
  beside: false,
  questionIds: [],
  showDistributions: false,
  showOthersFigure: false,
  showBand: true,
  showGroupFigures: false,
  grouped: true,
  note: null,
  rows: [
    {
      itemKind: 'COMPETENCY',
      key: 'Planning',
      name: 'Planning',
      questionCount: 3,
      others: { outcome: 'RELEASED', text: '7.1', band: null },
      groups: [],
      children: [
        question('q01', '01. Sets out the plan', {
          outcome: 'RELEASED',
          text: '8.0',
          band: strong,
        }),
        question('q03', '03. Follows up on work', { outcome: 'WITHHELD' }),
      ],
    },
  ],
};

describe('GroupedQuestionsBlockComponent', () => {
  it('each question under its competency with its band in words and no figure', () => {
    const part = render(GroupedQuestionsBlockComponent, { block: GROUPED });

    expect(wordsOf(part, 'h2')).toEqual(['Your items']);
    expect(wordsOf(part, 'h3')).toEqual(['Planning']);
    expect(wordsOf(part, 'li')).toEqual([
      '01. Sets out the plan: Strong',
      '03. Follows up on work: Not shown',
    ]);
  });

  it('a question with no others’ figure carries the not-shown marker, never "No rating", nought or a band', () => {
    const part = render(GroupedQuestionsBlockComponent, { block: GROUPED });
    const third = part.querySelectorAll('li')[1];

    expect(words(third)).not.toMatch(/No rating|\b0\b|To build/);
    expect(third.querySelector('app-band-label')).toBeNull();
  });

  it('shows the figure with its band, and each group’s figure under the template’s labels, where the block says so', () => {
    const part = render(GroupedQuestionsBlockComponent, {
      block: { ...GROUPED, showOthersFigure: true, showGroupFigures: true },
      labels: {
        groups: [{ raterGroupType: 'MANAGER', label: 'Line lead' }],
        others: 'Colleagues',
        comments: 'Remarks',
      },
    });

    expect(wordsOf(part, 'li')[0]).toBe(
      '01. Sets out the plan: 8.0 Strong , Line lead 8.0 Strong , Peers Not shown',
    );
  });

  it('not grouped, the questions stand in one list with no competency heading', () => {
    const part = render(GroupedQuestionsBlockComponent, {
      block: { ...GROUPED, grouped: false, rows: GROUPED.rows[0].children },
    });

    expect(part.querySelector('h3')).toBeNull();
    expect(wordsOf(part, 'li')).toHaveLength(2);
  });

  it('under maps, each map opens with its heading and its competencies follow under their own', () => {
    const [planning] = GROUPED.rows;
    const part = render(GroupedQuestionsBlockComponent, {
      block: {
        ...GROUPED,
        rows: [
          {
            itemKind: 'MAP',
            key: 'collaboration',
            name: 'Collaboration',
            questionCount: 3,
            others: { outcome: 'RELEASED', text: '7.2', band: null },
            groups: [],
            children: [planning],
          },
          { ...planning, key: 'Alone', name: 'In no map' },
        ],
      },
    });

    expect(wordsOf(part, 'h3')).toEqual(['Collaboration', 'In no map']);
    expect(wordsOf(part, 'h4')).toEqual(['Planning']);
    expect(wordsOf(part, 'li')[0]).toBe(
      '01. Sets out the plan: Strong',
    );
    expect(wordsOf(part, 'li')).toHaveLength(4);
  });
});
