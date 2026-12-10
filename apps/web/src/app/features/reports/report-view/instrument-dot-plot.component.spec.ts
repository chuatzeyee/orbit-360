import {
  InstrumentDotPlotComponent,
  type InstrumentDotRow,
} from './instrument-dot-plot.component';
import { render, words, wordsOf } from './testing/render';

const ROWS: readonly InstrumentDotRow[] = [
  {
    label: 'Integrity',
    others: 4.7,
    othersText: '4.7',
    self: 3.9,
    manager: 4.7,
    peers: 4.75,
  },
  {
    label: 'Decision making',
    others: 3.8,
    othersText: '3.8',
    self: 4.8,
    manager: 3.6,
    peers: 3.9,
    flag: 'Blind spot',
  },
  { label: 'All questions', others: 4.1, othersText: '4.1', self: 4.2, strong: true },
];

const plot = (rows: readonly InstrumentDotRow[] = ROWS) =>
  render(InstrumentDotPlotComponent, {
    rows,
    summary: 'Average rating by category and rater group',
  });

describe('InstrumentDotPlotComponent', () => {
  it('hides the drawing and puts the same figures in a table with the summary as its caption', () => {
    const drawn = plot();

    expect(drawn.querySelector('svg.dots')?.getAttribute('aria-hidden')).toBe('true');
    expect(words(drawn.querySelector('caption'))).toBe(
      'Average rating by category and rater group',
    );
    expect(wordsOf(drawn, 'thead th')).toEqual([
      'Category',
      'Self',
      'Manager',
      'Peers',
      'Others',
    ]);
    expect(wordsOf(drawn, 'tbody tr')).toEqual([
      'Integrity 3.9 4.7 4.8 4.7',
      'Decision making, Blind spot 4.8 3.6 3.9 3.8',
      'All questions 4.2 4.1',
    ]);
  });

  it('names the groups with a mark in the key, in the fixed order, and no other', () => {
    expect(wordsOf(plot(), '.key li')).toEqual(['Self', 'Manager', 'Peers']);
    expect(
      wordsOf(plot([{ label: 'Delivery', others: 4, reports: 4.3 }]), '.key li'),
    ).toEqual(['Direct reports']);
  });

  it('writes each group’s figure in the table as the text sent, and rounds nothing of its own', () => {
    const drawn = plot([
      {
        label: 'Delivery',
        others: 4.2,
        othersText: '4.2',
        self: 1.45,
        manager: 4.25,
        texts: { self: '1.5', manager: '4.3' },
      },
    ]);

    expect(wordsOf(drawn, 'tbody tr')).toEqual(['Delivery 1.5 4.3 4.2']);
  });

  it('draws the self-rating as a ring, the manager as a dot and the peers as a diamond, with a span between them', () => {
    const drawn = plot();
    const marks = Array.from(drawn.querySelectorAll('svg.dots .self, svg.dots .manager, svg.dots .peers, svg.dots .reports'));

    expect(drawn.querySelectorAll('svg.dots .span')).toHaveLength(2);
    expect(marks.map((mark) => `${mark.tagName}.${mark.getAttribute('class')}`)).toEqual([
      'rect.peers',
      'circle.manager',
      'circle.self',
      'rect.peers',
      'circle.manager',
      'circle.self',
      'circle.self',
    ]);
    expect(drawn.querySelector('svg.dots rect.peers')?.getAttribute('transform')).toMatch(/^rotate\(45 /);
  });

  it('draws the direct reports as a square, first in the row, and the self-rating as a hollow ring last, on top', () => {
    const drawn = plot([
      { label: 'Delivery', others: 4, self: 4.2, manager: 4, peers: 3.9, reports: 4.3 },
    ]);
    const marks = Array.from(drawn.querySelectorAll('svg.dots .self, svg.dots .manager, svg.dots .peers, svg.dots .reports'));
    const [square] = marks;
    const ring = marks.at(-1);

    expect(marks.map((mark) => mark.getAttribute('class'))).toEqual(['reports', 'peers', 'manager', 'self']);
    expect(square.tagName).toBe('rect');
    expect(square.getAttribute('transform')).toBeNull();
    expect(square.getAttribute('width')).toBe(square.getAttribute('height'));
    expect(ring?.tagName).toBe('circle');
    expect(Number(ring?.getAttribute('r'))).toBeGreaterThan(Number(marks[2].getAttribute('r')));
  });

  it('keeps the drawing in a frame that scrolls sideways rather than shrink it', () => {
    const frame = plot().querySelector('.frame');

    expect(frame?.querySelector('svg.dots')).not.toBeNull();
    expect(frame?.getAttribute('aria-hidden')).toBe('true');
  });

  it('writes the others figure as the text it is given, and the flag under the name', () => {
    const drawn = plot();

    expect(wordsOf(drawn, 'svg.dots .val')).toEqual(['4.7', '3.8', '4.1']);
    expect(wordsOf(drawn, 'svg.dots .flag')).toEqual(['Blind spot']);
  });

  it('places a mark by its value between the ends of the scale', () => {
    const drawn = plot([
      { label: 'Low', others: null, self: 1 },
      { label: 'High', others: null, self: 5 },
    ]);
    const [low, high] = Array.from(drawn.querySelectorAll('svg.dots circle.self'));

    expect(Number(low.getAttribute('cx'))).toBeLessThan(Number(high.getAttribute('cx')));
    expect(wordsOf(drawn, 'svg.dots .axis')).toEqual(['1', '2', '3', '4', '5', 'Others']);
  });
});
