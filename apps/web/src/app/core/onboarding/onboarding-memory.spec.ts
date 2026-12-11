import {
  NOTHING_KEPT,
  ONBOARDING_KEY,
  guidesOff,
  personKey,
  remember,
  remembered,
} from './onboarding-memory';

function storage(initial?: string) {
  const kept = new Map<string, string>();
  if (initial !== undefined) {
    kept.set(ONBOARDING_KEY, initial);
  }
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
}

describe('onboarding memory', () => {
  it('keeps nothing for a person it has not met', () => {
    expect(remembered('a/1', storage())).toEqual(NOTHING_KEPT);
  });

  it('keeps one person apart from another, and one organisation from another', () => {
    const kept = storage();
    remember(personKey('north', 'u1'), { welcomed: true }, kept);
    remember(personKey('north', 'u2'), { tours: ['cycle'] }, kept);

    expect(remembered(personKey('north', 'u1'), kept).welcomed).toBe(true);
    expect(remembered(personKey('north', 'u2'), kept).welcomed).toBe(false);
    expect(remembered(personKey('north', 'u2'), kept).tours).toEqual(['cycle']);
    expect(remembered(personKey('south', 'u1'), kept)).toEqual(NOTHING_KEPT);
    expect(remembered(personKey(null, 'u1'), kept)).toEqual(NOTHING_KEPT);
  });

  it('adds to what is kept without losing the rest', () => {
    const kept = storage();
    remember('a/1', { skipped: ['people'], at: 'survey' }, kept);
    const now = remember('a/1', { checklistGone: true }, kept);

    expect(now).toEqual({
      ...NOTHING_KEPT,
      skipped: ['people'],
      at: 'survey',
      checklistGone: true,
    });
    expect(remembered('a/1', kept)).toEqual(now);
  });

  it('reads text that is not what it wrote as nothing kept', () => {
    expect(remembered('a/1', storage('not json'))).toEqual(NOTHING_KEPT);
    expect(remembered('a/1', storage('"text"'))).toEqual(NOTHING_KEPT);
    expect(
      remembered(
        'a/1',
        storage(
          JSON.stringify({
            people: { 'a/1': { tours: 'cycle', skipped: [1, 'people'], at: 4 } },
          }),
        ),
      ),
    ).toEqual({ ...NOTHING_KEPT, skipped: ['people'] });
  });

  it('answers what would be kept where the browser keeps nothing', () => {
    const refusing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    };

    expect(remember('a/1', { welcomed: true }, refusing).welcomed).toBe(true);
    expect(remember('a/1', { welcomed: true }, null).welcomed).toBe(true);
    expect(remembered('a/1', null)).toEqual(NOTHING_KEPT);
  });

  it('knows when guides are switched off on the device, and keeps the switch', () => {
    const kept = storage(JSON.stringify({ off: true }));

    expect(guidesOff(kept)).toBe(true);
    remember('a/1', { welcomed: true }, kept);
    expect(guidesOff(kept)).toBe(true);
    expect(guidesOff(storage())).toBe(false);
  });
});
