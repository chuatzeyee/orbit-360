import { NEUE_REPORTS } from '../testing/neue-reports';
import { deckOf } from './deck-of';
import { NEUE_SCENES } from './neue-scenes';

describe('the registry of scenes', () => {
  it('has a loader for every module a deck may name', () => {
    const modules = new Set(
      Object.values(NEUE_REPORTS).flatMap((report) =>
        deckOf(report).entries.map((entry) => entry.module),
      ),
    );
    for (const module of modules) {
      expect(typeof NEUE_SCENES[module]).toBe('function');
    }
    expect(Object.keys(NEUE_SCENES).sort()).toEqual(
      [
        'closing',
        'cover',
        'how-to-read',
        'overall',
        'section',
        'standouts',
        'comments',
      ].sort(),
    );
  });

  it('loads each module as a scene: a component, and entrances of its own where it has any', async () => {
    for (const load of Object.values(NEUE_SCENES)) {
      const module = await load();
      expect(typeof module.SCENE).toBe('function');
      if (module.KINDS) {
        for (const kind of Object.values(module.KINDS)) {
          expect(typeof kind.plan).toBe('function');
        }
      }
    }
  });

  it('gives the cover its orbit', async () => {
    const cover = await NEUE_SCENES.cover();
    expect(Object.keys(cover.KINDS ?? {})).toEqual(['orbit']);
  });
});
