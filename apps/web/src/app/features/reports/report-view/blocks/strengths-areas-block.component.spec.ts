import type { StrengthsAndAreasBlockView } from '@orbit360/contract';
import { render, words, wordsOf } from '../testing/render';
import { StrengthsAreasBlockComponent } from './strengths-areas-block.component';

const strong = {
  bandSetKey: 'overview',
  position: 3,
  label: 'Strong',
  meaning: 'STRENGTH' as const,
};
const toBuild = {
  bandSetKey: 'overview',
  position: 1,
  label: 'To build',
  meaning: 'AREA_TO_DEVELOP' as const,
};
const concern = {
  bandSetKey: 'watch-points',
  position: 3,
  label: 'Needs work',
  meaning: 'AREA_TO_DEVELOP' as const,
};

/** as the server lays them out. */
const BY_BAND: StrengthsAndAreasBlockView = {
  kind: 'STRENGTHS_AND_AREAS',
  title: 'Strengths and areas to build',
  beside: false,
  level: 'QUESTION',
  strengths: [
    {
      itemKind: 'QUESTION',
      key: 'q01',
      name: '01. Sets out the plan',
      others: { outcome: 'RELEASED', text: '8.0', band: strong },
    },
  ],
  areas: [
    {
      itemKind: 'QUESTION',
      key: 'q02',
      name: '02. Agrees priorities',
      others: { outcome: 'RELEASED', text: '6.3', band: toBuild },
    },
    {
      itemKind: 'QUESTION',
      key: 'q17',
      name: 'Reworks what others did',
      others: { outcome: 'RELEASED', text: '8.3', band: concern },
    },
  ],
  countsPerMap: [
    { mapKey: 'collab', name: 'Collaboration', strengths: 1, areas: 1 },
    { mapKey: 'watch', name: 'Watch Points', strengths: 0, areas: 1 },
  ],
  note: null,
};

describe('StrengthsAreasBlockComponent', () => {
  it('lists every strength and area to develop with its figure and its band in words', () => {
    const part = render(StrengthsAreasBlockComponent, { block: BY_BAND });

    expect(wordsOf(part, 'h2')).toEqual(['Strengths and areas to build']);
    expect(wordsOf(part, 'h3')).toEqual(['Strengths', 'Areas to develop']);
    expect(wordsOf(part, '.strengths li')).toEqual([
      '01. Sets out the plan: 8.0 Strong',
    ]);
    expect(wordsOf(part, '.areas li')).toEqual([
      '02. Agrees priorities: 6.3 To build',
      'Reworks what others did: 8.3 Needs work',
    ]);
  });

  it('every band is told in words beside its colour', () => {
    const part = render(StrengthsAreasBlockComponent, { block: BY_BAND });

    for (const band of Array.from(part.querySelectorAll('app-band-label'))) {
      expect(words(band)).not.toBe('');
    }
  });

  it('counts per map in a table with a total, each count a number of questions listed', () => {
    const part = render(StrengthsAreasBlockComponent, { block: BY_BAND });

    expect(wordsOf(part, 'thead th')).toEqual([
      'Map',
      'Strengths',
      'Areas to develop',
      'Total',
    ]);
    expect(wordsOf(part, 'tbody tr')).toEqual([
      'Collaboration 1 1 2',
      'Watch Points 0 1 1',
    ]);
    expect(wordsOf(part, 'tfoot tr')).toEqual(['Total 1 2 3']);
  });

  it('says the server’s sentence where nothing is listed, and draws no empty lists', () => {
    const part = render(StrengthsAreasBlockComponent, {
      block: {
        ...BY_BAND,
        strengths: [],
        areas: [],
        countsPerMap: null,
        note: 'There is no figure from others to list.',
      },
    });

    expect(wordsOf(part, '.note')).toEqual([
      'There is no figure from others to list.',
    ]);
    expect(part.querySelector('ul')).toBeNull();
    expect(part.querySelector('table')).toBeNull();
  });

  it('says "None" under a list that is empty while the other is not', () => {
    const part = render(StrengthsAreasBlockComponent, {
      block: { ...BY_BAND, strengths: [], countsPerMap: null },
    });

    expect(wordsOf(part, '.strengths .none')).toEqual(['None']);
  });

  it('uses no word for ranking or scoring', () => {
    const part = render(StrengthsAreasBlockComponent, { block: BY_BAND });

    expect(words(part)).not.toMatch(/score|grade|rank/i);
  });
});
