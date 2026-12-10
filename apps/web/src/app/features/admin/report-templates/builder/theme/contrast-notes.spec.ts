import { reportDesignDefaultsThemePresets as presets } from '@orbit360/engine';
import { hexOf, notesOf, pairNote } from './contrast-notes';

const INK = presets.PALETTE_PRESET_COLOURS.INK.light;

describe('contrast notes', () => {
  it('notes text against each of the three surfaces it stands on', () => {
    const notes = notesOf(INK, 'text');
    expect(notes.map(({ on }) => on)).toEqual(['paper', 'raised', 'tint']);
    expect(notes.every(({ passes, least }) => passes && least === 4.5)).toBe(
      true,
    );
    expect(notes[0].ratio).toMatch(/^\d+\.\d to 1$/);
  });

  it('notes a mark against the surfaces at three to one', () => {
    expect(notesOf(INK, 'markSelf').every(({ least }) => least === 3)).toBe(
      true,
    );
  });

  it('has no note for a surface, which is what others stand on', () => {
    expect(notesOf(INK, 'paper')).toEqual([]);
  });

  it('says where a colour fails, never rounding a failure up to a pass', () => {
    const [note] = notesOf({ ...INK, text: '#777777', paper: '#ffffff' }, 'text');
    expect(note.passes).toBe(false);
    expect(note.ratio).toBe('4.4 to 1');
  });

  it('holds a page of its own to seven to one', () => {
    expect(pairNote('#ffffff', '#000000')).toEqual({
      ratio: '21.0 to 1',
      least: 7,
      passes: true,
    });
    expect(pairNote('#ffffff', '#767676').passes).toBe(false);
  });

  it('reads a colour as typed', () => {
    expect(hexOf('#A1B2C3')).toBe('#a1b2c3');
    expect(hexOf('a1b2c3')).toBe('#a1b2c3');
    expect(hexOf(' #abc ')).toBe('#aabbcc');
    expect(hexOf('#12345')).toBeNull();
    expect(hexOf('red')).toBeNull();
  });
});
