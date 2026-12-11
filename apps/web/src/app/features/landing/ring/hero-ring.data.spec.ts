import { exampleReelReport } from '../example/example-reel';
import {
  EXAMPLE_CHAPTERS,
  RING_TICKS,
  STRIP_CHAPTERS,
} from './hero-ring.data';

describe('the ring of the front door', () => {
  it('has the chapters of the deck the report engine gives for the example, page for page', () => {
    const { chapters, pages } = exampleReelReport().design;
    expect(EXAMPLE_CHAPTERS).toEqual(
      chapters.map(({ start, end }) => ({ start, end })),
    );
    expect(RING_TICKS).toHaveLength(pages.length);
  });

  it('gives each page one tick on the ring and one in the strip, in order', () => {
    expect(RING_TICKS.map(({ index }) => index)).toEqual(
      STRIP_CHAPTERS.flat(),
    );
    expect(new Set(RING_TICKS.map(({ degrees }) => degrees)).size).toBe(
      RING_TICKS.length,
    );
  });
});
