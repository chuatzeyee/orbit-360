/**
 * The words of the reel's stage and chrome. The words of a scene sit in
 * `<scene>.words.ts` beside it. This file imports nothing, so the report page can read
 * `view` without drawing anything of the reel into the report's own chunk.
 */
export const NEUE_WORDS = {
  /** The one action of a report page. Capitalised as the owner named it. */
  view: 'View Report',
  loading: 'Opening the report',
  stage: (name: string): string => `Report of ${name}`,
  strip: (pages: number): string =>
    `The ${pages} pages of the report, by chapter`,
  tick: (page: number, name: string): string => `Page ${page}, ${name}`,
  peek: (page: number, name: string): string => `${page}, ${name}`,
  pageOf: (page: number, of: number): string => `Page ${page} of ${of}`,
  live: (page: number, of: number, title: string): string =>
    `Page ${page} of ${of}, ${title}`,
  unavailable: 'This page could not be loaded',
  backTo: (short: string): string => `Back to ${short}`,
  onTo: (short: string): string => `Go to ${short}`,
  restart: 'Restart',
  restartTo: (short: string): string => `Restart from ${short}`,
  play: 'Play',
  pause: 'Pause',
  pages: 'Pages',
  pagesMenu: 'Pages of the report',
  close: 'Close',
  print: 'Print or save as PDF',
  more: 'More of this page below',
  chapterPages: (chapter: string): string => `The pages of ${chapter}`,
} as const;
