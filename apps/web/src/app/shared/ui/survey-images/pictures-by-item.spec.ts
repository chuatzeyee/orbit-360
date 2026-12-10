import type { SurveyImage, SurveyImageId } from '@orbit360/contract';
import { NO_PICTURES, picturesByItem } from './pictures-by-item';
import { aPicture } from './testing';

const id = (n: number) =>
  `7e0d2c51-3b9a-4f6e-8d21-5a4c9b0e1f${String(n).padStart(2, '0')}` as SurveyImageId;

describe('pictures by item', () => {
  const second = aPicture({
    id: id(1),
    kind: 'SECTION',
    itemId: 's-1',
    position: 2,
  });
  const first = aPicture({
    id: id(2),
    kind: 'SECTION',
    itemId: 's-1',
    position: 1,
  });
  const other = aPicture({
    id: id(3),
    kind: 'SECTION',
    itemId: 's-2',
    position: 1,
  });
  const ofQuestion = aPicture({
    id: id(4),
    kind: 'QUESTION',
    itemId: 'q-1',
    position: 1,
  });
  const sameIdAsSection = aPicture({
    id: id(5),
    kind: 'QUESTION',
    itemId: 's-1',
    position: 1,
  });

  it('gives each section its pictures in the order of their positions', () => {
    const found = picturesByItem([second, other, first]);
    expect(found.ofSection('s-1')).toEqual([first, second]);
    expect(found.ofSection('s-2')).toEqual([other]);
  });

  it('keeps the pictures of a question apart from those of a section', () => {
    const found = picturesByItem([first, ofQuestion, sameIdAsSection]);
    expect(found.ofQuestion('q-1')).toEqual([ofQuestion]);
    expect(found.ofQuestion('s-1')).toEqual([sameIdAsSection]);
    expect(found.ofSection('s-1')).toEqual([first]);
    expect(found.ofSection('q-1')).toEqual([]);
  });

  it('gives an item without pictures an empty list', () => {
    expect(picturesByItem([first]).ofQuestion('q-9')).toEqual([]);
    expect(picturesByItem([])).toBe(NO_PICTURES);
    expect(NO_PICTURES.ofSection('s-1')).toEqual([]);
  });

  it('leaves the list it is given as it was', () => {
    const given: readonly SurveyImage[] = Object.freeze([second, first]);
    picturesByItem(given);
    expect(given).toEqual([second, first]);
  });
});
