import { AISHA_REPORT } from '../../report-view/testing/report-fixtures';
import { deckOf, deckOfDesign, shortOf } from './deck-of';

describe('the deck of a design', () => {
  const design = AISHA_REPORT.design;

  it('has a page a page of the design, key for key, under the design’s chapters', () => {
    const deck = deckOf(AISHA_REPORT);

    expect(deck.entries.map(({ key }) => key)).toEqual(
      design.pages.map(({ key }) => key),
    );
    expect(deck.entries.map(({ index }) => index)).toEqual(
      design.pages.map((_, at) => at),
    );
    expect(deck.chapters).toEqual(design.chapters);
    expect(deck.entries.every(({ module }) => module === 'design')).toBe(true);
  });

  it('reads the field, the transition, the anchor, the hold and whether it goes on from each page', () => {
    const [first, ...rest] = design.pages;
    const deck = deckOfDesign({
      ...design,
      pages: [
        {
          ...first,
          field: { role: 'ACCENT', colours: null },
          transition: 'CUT',
          align: 'TOP',
          dwellMs: 9000,
          auto: false,
        },
        ...rest,
      ],
    });

    expect(deck.entries[0]).toMatchObject({
      field: 'royal',
      enter: 'cut',
      placement: 'data',
      dwellMs: 9000,
      auto: false,
      vars: null,
    });
  });

  it('carries the colours of a page that has a pair of its own', () => {
    const colours = {
      background: '#101010',
      ink: '#fafafa',
      inkQuiet: '#dddddd',
      inkFaint: '#bbbbbb',
      line: '#333333',
      lineStrong: '#555555',
      panel: '#1a1a1a',
      hover: '#222222',
      markOthers: '#88aaff',
      markSelf: '#ffffff',
    };
    const [first, ...rest] = design.pages;
    const deck = deckOfDesign({
      ...design,
      pages: [
        {
          ...first,
          field: { role: 'CUSTOM', colours: { light: colours, dark: null } },
        },
        ...rest,
      ],
    });

    expect(deck.entries[0].field).toBe('paper');
    expect(deck.entries[0].vars).toMatchObject({
      '--nv-field': '#101010',
      '--nv-fg': '#fafafa',
    });
  });

  it('holds no figure, count or comment: names, colours and timings only', () => {
    const text = JSON.stringify(deckOf(AISHA_REPORT));
    expect(text).not.toMatch(/Make more time to coach|\b3\.8\b/);
  });

  it('cuts a long name on a word for Back and forward', () => {
    expect(shortOf('Cover')).toBe('Cover');
    expect(shortOf('Comments on working with other people')).toBe(
      'Comments on working with…',
    );
  });
});
