// The deck of Neue as types: a page, a chapter, and the deck that holds them. The deck
// is a value built from the report's resolved design (deck-of.ts), never a table kept
// by hand, so Neue plays whichever design the report was drawn with.

export type NeueField = 'paper' | 'white' | 'lavender' | 'ink' | 'royal';
export type NeueEntrance = 'wipe' | 'rise' | 'split' | 'cut';
/** The large title at the narrative anchor, or the small one at the data anchor. */
export type NeuePlacement = 'story' | 'data';

/** The key of a page: 'cover', 'section-2', 'comments-4'. It is what the address holds. */
export type NeuePageKey = string;

/** The scene modules. One draws every page of a design, from its blocks. */
export type NeueSceneModule = 'design';

export interface NeueDeckEntry {
  readonly key: NeuePageKey;
  /** From 0, in the order of the deck. */
  readonly index: number;
  /** Index into the deck's chapters. */
  readonly chapter: number;
  /** The whole name of the page: the tick's name, and the Pages menu's. */
  readonly name: string;
  /** The name on Back and forward: the whole name, cut on a word where it is long. */
  readonly short: string;
  readonly field: NeueField;
  readonly enter: NeueEntrance;
  readonly placement: NeuePlacement;
  /** Holds, then goes forward, while the story plays: every page but the last, where the story ends. */
  readonly auto: boolean;
  /** The scene module that draws it; the frame writes it as the class `nv-m-<module>`. */
  readonly module: NeueSceneModule;
  /** What the page is about: the section of a section page, the question of a comments page; null otherwise. */
  readonly subject: string | null;
  /** How long the page holds while the story plays, in milliseconds. */
  readonly dwellMs: number;
  /** The colours of the page's field as custom properties; null where the stage's own tokens stand. */
  readonly vars: Readonly<Record<string, string>> | null;
}

export interface NeueChapter {
  /** The name of the chapter; empty for the last, which holds the closing page alone. */
  readonly name: string;
  /** The deck index of its first page. */
  readonly start: number;
  /** The deck index after its last page. */
  readonly end: number;
}

export interface NeueDeck {
  readonly entries: readonly NeueDeckEntry[];
  readonly chapters: readonly NeueChapter[];
}
