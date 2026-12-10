import {
  GATHER_MS,
  HISTORY_DEPTH,
  canRedo,
  canUndo,
  commit,
  redo,
  startHistory,
  undo,
} from './history';

describe('history', () => {
  it('starts with nothing to undo or redo', () => {
    const history = startHistory('a');
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);
    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
  });

  it('undoes and redoes in order', () => {
    const history = commit(commit(startHistory('a'), 'b'), 'c');
    const once = undo(history);
    expect(once.present).toBe('b');
    expect(undo(once).present).toBe('a');
    expect(redo(once).present).toBe('c');
    expect(redo(undo(once)).present).toBe('b');
  });

  it('keeps the same value as no step', () => {
    const history = commit(startHistory('a'), 'b');
    expect(commit(history, 'b')).toBe(history);
  });

  it('forgets what was undone once something new is done', () => {
    const history = commit(undo(commit(startHistory('a'), 'b')), 'c');
    expect(canRedo(history)).toBe(false);
    expect(undo(history).present).toBe('a');
  });

  it('gathers typing in one field into one step', () => {
    let history = startHistory('');
    history = commit(history, 'H', { key: 'name', at: 1000 });
    history = commit(history, 'He', { key: 'name', at: 1200 });
    history = commit(history, 'Hey', { key: 'name', at: 1200 + GATHER_MS - 1 });
    expect(history.past).toEqual(['']);
    expect(undo(history).present).toBe('');
  });

  it('starts a new step after a rest, for another field and after an undo', () => {
    let history = commit(startHistory(''), 'H', { key: 'name', at: 0 });
    history = commit(history, 'He', { key: 'name', at: GATHER_MS });
    expect(history.past).toEqual(['', 'H']);
    history = commit(history, 'He!', { key: 'chapter', at: GATHER_MS + 1 });
    expect(history.past).toEqual(['', 'H', 'He']);
    history = redo(undo(history));
    history = commit(history, 'He!?', { key: 'chapter', at: GATHER_MS + 2 });
    expect(history.past).toEqual(['', 'H', 'He', 'He!']);
  });

  it('keeps no more than its depth', () => {
    let history = startHistory(0);
    for (let n = 1; n <= HISTORY_DEPTH + 20; n += 1) {
      history = commit(history, n);
    }
    expect(history.past).toHaveLength(HISTORY_DEPTH);
    expect(history.past[0]).toBe(20);
  });
});
