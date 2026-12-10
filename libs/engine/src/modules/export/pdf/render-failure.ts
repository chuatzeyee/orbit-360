/** Where in the making of a PDF the browser failed. */
export type RenderStep =
  | 'CONFIGURE'
  | 'LAUNCH'
  | 'OPEN'
  | 'REPORT'
  | 'DECK'
  | 'PRINT';

/**
 * The browser could not make the file. The step is the whole
 * message: nothing of the page, of the report or of the browser's own words
 * is kept, so the error can be logged as it is.
 */
export class RenderFailed extends Error {
  constructor(readonly step: RenderStep) {
    super(`The PDF could not be made (${step}).`);
    this.name = 'RenderFailed';
  }
}

/** The render passed its time limit. */
export class RenderTimedOut extends Error {
  constructor() {
    super('The PDF was not made within the time allowed.');
    this.name = 'RenderTimedOut';
  }
}
