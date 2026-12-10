import type { SelfAndOthersBlockView } from '@orbit360/contract';
import { render, words, wordsOf } from '../testing/render';
import { SelfAndOthersBlockComponent } from './self-and-others-block.component';

const strong = {
  bandSetKey: 'overview',
  position: 3,
  label: 'Strong',
  meaning: 'STRENGTH' as const,
};

/** as the server lays it out: only the items whose gap reaches the threshold. */
const LISTED: SelfAndOthersBlockView = {
  kind: 'SELF_AND_OTHERS',
  title: 'Self and others',
  beside: false,
  level: 'COMPETENCY',
  items: [
    {
      itemKind: 'COMPETENCY',
      key: 'listening',
      name: 'Listening',
      self: {
        raterGroupType: 'SELF',
        outcome: 'RELEASED',
        text: '4.5',
        band: strong,
        ratingCount: 2,
      },
      others: { outcome: 'RELEASED', text: '3.2', band: null },
      gap: {
        direction: 'SELF_ABOVE',
        text: '1.3',
        words: 'Self higher',
        line: 'Self-rating 4.5 is 1.3 higher than others’ average of 3.2',
      },
    },
    {
      itemKind: 'COMPETENCY',
      key: 'planning',
      name: 'Planning',
      self: {
        raterGroupType: 'SELF',
        outcome: 'RELEASED',
        text: '2.0',
        band: null,
        ratingCount: 1,
      },
      others: { outcome: 'WITHHELD' },
      gap: null,
    },
  ],
  note: null,
};

describe('SelfAndOthersBlockComponent', () => {
  it('lists each item with self beside others and the gap as the server words it', () => {
    const root = render(SelfAndOthersBlockComponent, { block: LISTED });
    expect(words(root.querySelector('h2'))).toBe('Self and others');
    expect(wordsOf(root, 'tbody th[scope="row"]')).toEqual([
      'Listening',
      'Planning',
    ]);
    expect(words(root.querySelector('tbody tr'))).toContain('4.5');
    expect(words(root.querySelector('tbody tr'))).toContain('Strong');
    expect(words(root.querySelector('tbody tr'))).toContain(
      'Self-rating 4.5 is 1.3 higher than others’ average of 3.2',
    );
  });

  it('marks a figure not shown in its cell, never as a number', () => {
    const root = render(SelfAndOthersBlockComponent, { block: LISTED });
    const planning = root.querySelectorAll('tbody tr')[1];
    expect(words(planning)).toContain('Not shown');
    expect(words(planning)).not.toMatch(/\d\.\d.*\d\.\d/);
  });

  it('says the server’s sentence where no item is listed', () => {
    const root = render(SelfAndOthersBlockComponent, {
      block: { ...LISTED, items: [], note: 'No self-rating to compare.' },
    });
    expect(root.querySelector('table')).toBeNull();
    expect(words(root.querySelector('.note'))).toBe(
      'No self-rating to compare.',
    );
  });
});
