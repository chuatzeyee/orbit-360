import { DOCUMENT } from '@angular/common';
import {
  EnvironmentProviders,
  Injectable,
  inject,
  provideAppInitializer,
} from '@angular/core';
import { curlQuotes, hasStraightQuotes, serifHolds } from './serif-set';

/** The mark on a block whose serif text is set in the body face instead; the style sheet reads it (styles/_type.scss). */
export const FACE_MARK = 'data-face';
export const FACE_PLAIN = 'plain';

/** The mark on a list or table one of whose titles is so set, and which of its parts go with that title. */
export const KIN_MARK = 'data-face-kin';

const INLINE = /^(inline|contents|ruby)/;
/** What stands beside its like: an entry of a list, a row of a table. */
const ENTRY = 'li, tr, [role="listitem"], [role="row"], [role="option"]';
const PLAIN_CLASS = /^[A-Za-z][\w-]*$/;

/**
 * Keeps the serif whole (see serif-set.ts for the rule). It watches the document, and
 * for every block that draws text in the serif: makes the straight quotation marks of
 * that text curly, and, where the build carries the serif's own files and the text
 * needs a character they lack, marks the block so that all of it is set in the body
 * face. In a list or a table the entries go together: where one entry's title is so
 * marked, the same title of every other entry is too, so one list is never in two
 * faces. It never tests a component: whatever is drawn in the serif, anywhere, is kept.
 *
 * It works before the frame is painted (an observer's callback runs before rendering),
 * and reads a computed style only for text that holds a character outside the serif's
 * or a straight mark, or that stands in a block already marked.
 */
@Injectable({ providedIn: 'root' })
export class SerifGuard {
  private readonly document = inject(DOCUMENT);
  private observer: MutationObserver | null = null;
  /** The serif's name, as the tokens give it. */
  private serif = '';
  /** True once the build is known to carry the serif's own files, which hold only some characters. */
  private limited = false;
  /** The blocks whose own text the serif cannot draw (others are marked only for the company they keep). */
  private own = new WeakSet<Element>();

  start(): void {
    const { body, defaultView: view } = this.document;
    if (!body || !view || typeof view.MutationObserver !== 'function') {
      return;
    }
    this.callStandIn();
    this.observer = new view.MutationObserver((records) => this.read(records));
    this.observer.observe(body, {
      subtree: true,
      childList: true,
      characterData: true,
      // A report design writes its faces on whatever holds its pages.
      attributes: true,
      attributeFilter: ['style'],
      attributeOldValue: true,
    });
    this.keep(this.blocksUnder(body, true));
    // The serif's own style sheet may be read after the application starts.
    void this.document.fonts?.ready.then(() => {
      if (!this.limited && this.carriesSerif()) {
        this.keep(this.blocksUnder(body, true));
      }
    });
  }

  /**
   * In a build that carries the serif, asks now for the face that stands behind it
   * (the body face fitted to each cut, tools/pages/finish-build.mjs). The browser
   * does not fetch a second family while the first is on its way, and would draw the
   * unfitted body face meanwhile, on other lines than the serif will take.
   */
  private callStandIn(): void {
    const view = this.document.defaultView;
    const faces = this.document.fonts;
    if (!view || !faces || !this.carriesSerif()) {
      return;
    }
    const behind = first(
      view
        .getComputedStyle(this.document.documentElement)
        .getPropertyValue('--font-serif-behind'),
    );
    faces.forEach((face) => {
      if (
        first(face.family) === behind &&
        face.style === 'normal' &&
        face.status === 'unloaded'
      ) {
        void face.load().catch(() => undefined);
      }
    });
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
  }

  private read(records: readonly MutationRecord[]): void {
    const blocks = new Set<Element>();
    const lists = new Set<Element>();
    for (const record of records) {
      if (record.type === 'characterData') {
        this.note(record.target, blocks, false);
      } else if (record.type === 'childList') {
        record.addedNodes.forEach((node) => this.noteUnder(node, blocks, false));
        // An entry has come to, or gone from, a list that is set together.
        const list = (record.target as Element).closest?.(`[${KIN_MARK}]`);
        if (list) {
          lists.add(list);
        }
      } else if (this.setsFaces(record)) {
        // The faces under this element may have changed: everything it holds is read again.
        const host = record.target as Element;
        host
          .querySelectorAll(`[${FACE_MARK}]`)
          .forEach((marked) => marked.removeAttribute(FACE_MARK));
        host
          .querySelectorAll(`[${KIN_MARK}]`)
          .forEach((list) => list.removeAttribute(KIN_MARK));
        this.noteUnder(host, blocks, true);
      }
    }
    this.keep(blocks, lists);
  }

  private keep(
    blocks: ReadonlySet<Element>,
    lists: Set<Element> = new Set(),
  ): void {
    blocks.forEach((block) => this.judge(block));
    blocks.forEach((block) => {
      const list = this.listOf(block);
      if (!list) {
        return;
      }
      if (this.own.has(block)) {
        const kinds = new Set(kindsOf(list)).add(kindOf(block));
        list.setAttribute(KIN_MARK, [...kinds].join(','));
      }
      if (list.hasAttribute(KIN_MARK)) {
        lists.add(list);
      }
    });
    lists.forEach((list) => this.together(list));
    // What the guard itself wrote is not news to it.
    this.observer?.takeRecords();
  }

  private setsFaces(record: MutationRecord): boolean {
    const now = (record.target as Element).getAttribute('style') ?? '';
    return `${record.oldValue ?? ''} ${now}`.includes('--font-');
  }

  private blocksUnder(root: Node, all: boolean): Set<Element> {
    const blocks = new Set<Element>();
    this.noteUnder(root, blocks, all);
    return blocks;
  }

  private noteUnder(node: Node, blocks: Set<Element>, all: boolean): void {
    if (node.nodeType === 3) {
      this.note(node, blocks, all);
      return;
    }
    if (node.nodeType !== 1) {
      return;
    }
    const walker = this.document.createTreeWalker(node, 4 /* text */);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      this.note(text, blocks, all);
    }
  }

  /** Adds the block of a text node to those to be judged, where the text could matter. */
  private note(text: Node, blocks: Set<Element>, all: boolean): void {
    const holder = text.parentElement;
    const value = text.nodeValue ?? '';
    if (!holder || value.trim() === '') {
      return;
    }
    const marked = holder.closest(`[${FACE_MARK}]`);
    if (marked) {
      blocks.add(marked);
      return;
    }
    if (!all && serifHolds(value) && !hasStraightQuotes(value)) {
      return;
    }
    if (this.inSerif(holder)) {
      blocks.add(this.blockOf(holder));
    }
  }

  /** Reads one block again: its serif text is made curly, and the block is marked where the serif cannot draw it all. */
  private judge(block: Element): void {
    if (!block.isConnected) {
      return;
    }
    // The mark changes the face: it is taken off before the faces are read.
    block.removeAttribute(FACE_MARK);
    this.limited ||= this.carriesSerif();
    let misfit = false;
    const walker = this.document.createTreeWalker(block, 4 /* text */);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const holder = text.parentElement;
      const value = text.nodeValue ?? '';
      if (!holder || value.trim() === '' || !this.inSerif(holder)) {
        continue;
      }
      if (holder !== block && this.blockOf(holder) !== block) {
        continue;
      }
      // What somebody is typing is theirs: it is read, never rewritten.
      const curled = (holder as HTMLElement).isContentEditable
        ? value
        : curlQuotes(value);
      if (curled !== value) {
        text.nodeValue = curled;
      }
      misfit ||= this.limited && !serifHolds(curled);
    }
    if (misfit) {
      block.setAttribute(FACE_MARK, FACE_PLAIN);
      this.own.add(block);
    } else {
      this.own.delete(block);
    }
  }

  /** The list or table a block is an entry's part of, if it is. */
  private listOf(block: Element): Element | null {
    return block.isConnected
      ? (block.closest(ENTRY)?.parentElement ?? null)
      : null;
  }

  /**
   * Sets the like parts of a list's entries alike: all in the body face while the
   * serif cannot draw one of them, and back in the serif once it can draw them all.
   */
  private together(list: Element): void {
    const kinds = kindsOf(list);
    if (!list.isConnected || kinds.length === 0) {
      return;
    }
    const peers = Array.from(list.querySelectorAll(kinds.join(','))).filter(
      (peer) => peer.closest(ENTRY)?.parentElement === list,
    );
    const plain = peers.some((peer) => this.own.has(peer));
    for (const peer of peers) {
      if (plain) {
        peer.setAttribute(FACE_MARK, FACE_PLAIN);
      } else {
        peer.removeAttribute(FACE_MARK);
      }
    }
    if (!plain) {
      list.removeAttribute(KIN_MARK);
    }
  }

  /** True when the element's text is set in the serif. */
  private inSerif(element: Element): boolean {
    const view = this.document.defaultView;
    if (!view) {
      return false;
    }
    const serif = this.serifName();
    return (
      serif !== '' && first(view.getComputedStyle(element).fontFamily) === serif
    );
  }

  private serifName(): string {
    const view = this.document.defaultView;
    if (view && this.serif === '') {
      this.serif = first(
        view
          .getComputedStyle(this.document.documentElement)
          .getPropertyValue('--font-serif'),
      );
    }
    return this.serif;
  }

  /** The nearest element round this one that is laid out as a block: the lines the text is part of. */
  private blockOf(element: Element): Element {
    const view = this.document.defaultView;
    let at = element;
    while (
      view &&
      at.parentElement &&
      at !== this.document.body &&
      INLINE.test(view.getComputedStyle(at).display)
    ) {
      at = at.parentElement;
    }
    return at;
  }

  /** True when the document declares the serif's own files (tools/pages/finish-build.mjs). */
  private carriesSerif(): boolean {
    const faces = this.document.fonts;
    const serif = this.serifName();
    if (!faces || serif === '') {
      return false;
    }
    let found = false;
    faces.forEach((face) => {
      found ||= first(face.family) === serif;
    });
    return found;
  }
}

/** What a part of an entry is told from its like by: its element and its classes. */
function kindOf(block: Element): string {
  const classes = Array.from(block.classList).filter(
    (name) => PLAIN_CLASS.test(name) && !name.startsWith('ng-'),
  );
  return [block.localName, ...classes].join('.');
}

/** The kinds a list's mark names. */
function kindsOf(list: Element): string[] {
  return (list.getAttribute(KIN_MARK) ?? '').split(',').filter(Boolean);
}

/** The first family of a list, lower case and without its quotation marks. */
function first(families: string): string {
  return (families.split(',')[0] ?? '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .toLowerCase();
}

/** Starts the guard with the application. */
export function provideSerifGuard(): EnvironmentProviders {
  return provideAppInitializer(() => inject(SerifGuard).start());
}
