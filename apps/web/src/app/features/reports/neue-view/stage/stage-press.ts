// A press on a control that a move has covered. While a move opens its window the live
// chrome is clipped away at the pointer and what is drawn there is the inert ghost, so
// a press on a control lands on the scene. Such a press ends the move, and goes to the
// control the stage shows there once it is drawn at rest, with the focus; a press
// anywhere else on the scene leaves the move alone.
import { type Injector, afterNextRender } from '@angular/core';
import type { NeueEngine } from '../engine/engine.contract';
import { type Press, coveredControl } from './stage-dom';
import { LIVE_CHROME } from './stage-parts';
import type { StageScenes } from './stage-scenes';

export interface PressStage {
  readonly dialog: HTMLElement;
  readonly engine: NeueEngine;
  readonly scenes: StageScenes;
  readonly press: Press;
  readonly isOpen: () => boolean;
  readonly injector: Injector;
}

/** True when the press was answered so: the browser's own mousedown and click of it are then stopped. */
export function pressUnder(stage: PressStage, x: number, y: number): boolean {
  if (!coveredControl(stage.dialog, LIVE_CHROME, x, y)) {
    return false;
  }
  const turn = stage.scenes.turnNow();
  stage.engine.finish();
  stage.scenes.settle();
  afterNextRender(
    () => {
      if (stage.scenes.isTurn(turn) && stage.isOpen()) {
        stage.press.send(LIVE_CHROME, x, y);
      }
    },
    { injector: stage.injector },
  );
  return true;
}
