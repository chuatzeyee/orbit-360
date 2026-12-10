/**
 * The words of Neue's stage and chrome. The words of a scene sit in `<scene>.words.ts`
 * beside it. This file imports nothing, so the view control can read `view` without
 * drawing anything of Neue into the report's own chunk.
 */
export const NEUE_WORDS = {
  view: 'Neue',
  web: 'Web',
  viewChoice: 'Report view',
  loading: 'Opening Neue',
  stage: (name: string): string => `Neue, the report of ${name}`,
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
  more: 'More of this page below',
  chapterPages: (chapter: string): string => `The pages of ${chapter}`,
} as const;
