import type { ReportTemplateDefinition } from '@orbit360/contract';
import { STANDARD_DEFINITION } from '../testing/templates.testing';
import {
  addBlock,
  canMove,
  isRemovable,
  moveBlock,
  removeBlock,
  replaceBlock,
} from './definition-edits';

const kinds = (definition: ReportTemplateDefinition) =>
  definition.blocks.map((block) => block.kind);

describe('editing the blocks of a definition', () => {
  it('adds a block just before the account of anonymity, which stays last', () => {
    const added = addBlock(STANDARD_DEFINITION, 'STRENGTHS_AND_AREAS');

    expect(kinds(added).slice(-2)).toEqual([
      'STRENGTHS_AND_AREAS',
      'ANONYMITY_ACCOUNT',
    ]);
    expect(added.blocks.at(-2)).toEqual({
      kind: 'STRENGTHS_AND_AREAS',
      beside: false,
      title: 'Strengths and areas to develop',
      level: 'COMPETENCY',
      selection: { kind: 'HIGHEST_AND_LOWEST', strengths: 3, areas: 3 },
    });
    expect(kinds(STANDARD_DEFINITION)).not.toContain('STRENGTHS_AND_AREAS');
  });

  it('moves a block up and down without touching the head or the last block', () => {
    const byCompetency = kinds(STANDARD_DEFINITION).indexOf('BY_COMPETENCY');
    const moved = moveBlock(STANDARD_DEFINITION, byCompetency, -1);

    expect(kinds(moved)[byCompetency - 1]).toBe('BY_COMPETENCY');
    expect(kinds(moved)[byCompetency]).toBe('WHO_RESPONDED');
    expect(moved.blocks[0].kind).toBe('HEAD');
    expect(moveBlock(moved, byCompetency - 1, 1)).toEqual(STANDARD_DEFINITION);
  });

  it('lets nothing move the head, move past it, or move the account of anonymity', () => {
    const last = STANDARD_DEFINITION.blocks.length - 1;

    expect(canMove(STANDARD_DEFINITION, 0, 1)).toBe(false);
    expect(canMove(STANDARD_DEFINITION, 1, -1)).toBe(false);
    expect(canMove(STANDARD_DEFINITION, last, -1)).toBe(false);
    expect(canMove(STANDARD_DEFINITION, last - 1, 1)).toBe(false);
    expect(canMove(STANDARD_DEFINITION, 2, 1)).toBe(true);
    expect(moveBlock(STANDARD_DEFINITION, 0, 1)).toBe(STANDARD_DEFINITION);
  });

  it('cannot remove the head, who responded or the account of anonymity', () => {
    const removable = STANDARD_DEFINITION.blocks.map(isRemovable);

    expect(
      STANDARD_DEFINITION.blocks
        .filter((_, i) => !removable[i])
        .map((b) => b.kind),
    ).toEqual(['HEAD', 'WHO_RESPONDED', 'ANONYMITY_ACCOUNT']);
    expect(removeBlock(STANDARD_DEFINITION, 0)).toBe(STANDARD_DEFINITION);
  });

  it('removes the spread of ratings and keeps the rest in order', () => {
    const spread = kinds(STANDARD_DEFINITION).indexOf('SPREAD');
    const removed = removeBlock(STANDARD_DEFINITION, spread);

    expect(kinds(removed)).toEqual(
      kinds(STANDARD_DEFINITION).filter((kind) => kind !== 'SPREAD'),
    );
  });

  it('keeps each part over the same blocks when a block before it is added or removed', () => {
    const withPart: ReportTemplateDefinition = {
      ...STANDARD_DEFINITION,
      parts: [{ name: 'Detail', firstBlockIndex: 7, lastBlockIndex: 9 }],
    };

    expect(removeBlock(withPart, 1).parts).toEqual([
      { name: 'Detail', firstBlockIndex: 6, lastBlockIndex: 8 },
    ]);
    expect(removeBlock(withPart, 8).parts).toEqual([
      { name: 'Detail', firstBlockIndex: 7, lastBlockIndex: 8 },
    ]);
  });

  it('replaces one block with its new settings, a new definition each time', () => {
    const titled = replaceBlock(STANDARD_DEFINITION, 1, {
      kind: 'SUMMARY',
      beside: false,
      title: 'Where you stand out',
    });

    expect(titled.blocks[1]).toEqual({
      kind: 'SUMMARY',
      beside: false,
      title: 'Where you stand out',
    });
    expect(STANDARD_DEFINITION.blocks[1]).toEqual({
      kind: 'SUMMARY',
      beside: false,
      title: 'Summary',
    });
  });
});
