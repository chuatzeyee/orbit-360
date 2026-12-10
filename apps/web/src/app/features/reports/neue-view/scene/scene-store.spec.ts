import { deckOf } from '../deck/deck-of';
import { NEUE_REPORTS } from '../testing/neue-reports';
import {
  StandInSceneComponent,
  standInScenes,
} from '../testing/scenes.stand-in';
import { SceneStore } from './scene-store';
import type { SceneLoader } from './scene.contract';
import { UNAVAILABLE } from './unavailable.scene';

const storeOf = (
  loaders = standInScenes(),
  held = { report: NEUE_REPORTS.full },
) =>
  new SceneStore(
    loaders,
    () => held.report,
    () => deckOf(held.report),
  );

describe('SceneStore', () => {
  it('loads a page as its scene and what the scene draws from', async () => {
    const loaded = await storeOf().load('section-2');

    expect(loaded.asked).toBe('section-2');
    expect(loaded.entry.key).toBe('section-2');
    expect(loaded.module.SCENE).toBe(StandInSceneComponent);
    expect(loaded.source?.report).toBe(NEUE_REPORTS.full);
    expect(loaded.source?.entry).toBe(loaded.entry);
    expect(loaded.source?.deck.entries).toHaveLength(15);
  });

  it('loads a scene module once, however many pages it draws', async () => {
    let calls = 0;
    const section: SceneLoader = () => {
      calls += 1;
      return Promise.resolve({ SCENE: StandInSceneComponent });
    };
    const store = storeOf(standInScenes({ design: section }));

    await Promise.all([store.load('section-1'), store.load('section-2')]);
    await store.load('section-5');

    expect(calls).toBe(1);
  });

  it('answers a key the deck lacks with the first page', async () => {
    const loaded = await storeOf().load('nowhere');

    expect(loaded.asked).toBe('cover');
    expect(loaded.entry.index).toBe(0);
  });

  it('answers a module that could not be loaded with the page that says so, and asks again next time', async () => {
    let calls = 0;
    const standouts: SceneLoader = () => {
      calls += 1;
      return calls === 1
        ? Promise.reject(new Error('no chunk'))
        : Promise.resolve({ SCENE: StandInSceneComponent });
    };
    const store = storeOf(standInScenes({ design: standouts }));

    const first = await store.load('standouts');
    await Promise.resolve();
    const second = await store.load('standouts');

    expect(first.module).toBe(UNAVAILABLE);
    expect(first.source).toBeNull();
    expect(first.entry.key).toBe('standouts');
    expect(second.module.SCENE).toBe(StandInSceneComponent);
    expect(calls).toBe(2);
  });

  it('draws from the report it holds when the page is asked for, not an earlier one', async () => {
    const held = { report: NEUE_REPORTS.full };
    const store = storeOf(standInScenes(), held);
    await store.load('cover');

    held.report = NEUE_REPORTS.nothingToShow;
    const loaded = await store.load('closing');

    expect(loaded.source?.report).toBe(NEUE_REPORTS.nothingToShow);
    expect(loaded.entry.index).toBe(2);
  });
});
