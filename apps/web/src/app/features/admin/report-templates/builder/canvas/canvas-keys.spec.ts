import { POINTER_ACTIONS, actionOf, keyWords } from './canvas-keys';

describe('canvas keys', () => {
  it('moves by a column with the left and right arrows', () => {
    expect(actionOf({ key: 'ArrowLeft' })).toEqual({ kind: 'MOVE', by: -1 });
    expect(actionOf({ key: 'ArrowRight' })).toEqual({ kind: 'MOVE', by: 1 });
  });

  it('changes the width with Shift and the arrows', () => {
    expect(actionOf({ key: 'ArrowLeft', shiftKey: true })).toEqual({
      kind: 'RESIZE',
      by: -1,
    });
    expect(actionOf({ key: 'ArrowRight', shiftKey: true })).toEqual({
      kind: 'RESIZE',
      by: 1,
    });
  });

  it('moves earlier and later with Alt and the up and down arrows', () => {
    expect(actionOf({ key: 'ArrowUp', altKey: true })).toEqual({
      kind: 'ORDER',
      by: -1,
    });
    expect(actionOf({ key: 'ArrowDown', altKey: true })).toEqual({
      kind: 'ORDER',
      by: 1,
    });
  });

  it('deletes, duplicates, lets go and opens the list of blocks', () => {
    expect(actionOf({ key: 'Delete' })).toEqual({ kind: 'REMOVE' });
    expect(actionOf({ key: 'Backspace' })).toEqual({ kind: 'REMOVE' });
    expect(actionOf({ key: 'd', ctrlKey: true })).toEqual({ kind: 'DUPLICATE' });
    expect(actionOf({ key: 'D', metaKey: true })).toEqual({ kind: 'DUPLICATE' });
    expect(actionOf({ key: 'Escape' })).toEqual({ kind: 'DESELECT' });
    expect(actionOf({ key: '/' })).toEqual({ kind: 'ADD' });
  });

  it('leaves every other key to the browser', () => {
    expect(actionOf({ key: 'Tab' })).toBeNull();
    expect(actionOf({ key: 'ArrowUp' })).toBeNull();
    expect(actionOf({ key: 'z', ctrlKey: true })).toBeNull();
    expect(actionOf({ key: 'ArrowLeft', altKey: true })).toBeNull();
    expect(actionOf({ key: 'Delete', shiftKey: true })).toBeNull();
  });

  it.each(POINTER_ACTIONS)(
    'has a key and a control for: $pointer',
    ({ keys, action, control }) => {
      expect(actionOf(keys)?.kind).toBe(action);
      expect(control).not.toBe('');
    },
  );

  it('covers moving, resizing and reordering, which a drag does', () => {
    const kinds = POINTER_ACTIONS.map(({ action }) => action);
    expect(kinds).toEqual(
      expect.arrayContaining(['MOVE', 'RESIZE', 'ORDER', 'DESELECT', 'ADD']),
    );
  });

  it('says a press in words', () => {
    expect(keyWords({ key: 'ArrowRight', shiftKey: true })).toBe(
      'Shift and Right arrow',
    );
    expect(keyWords({ key: 'ArrowDown', altKey: true })).toBe(
      'Alt and Down arrow',
    );
    expect(keyWords({ key: 'd', ctrlKey: true })).toBe('Ctrl and d');
  });
});
