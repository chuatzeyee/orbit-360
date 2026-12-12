// Names never reach the model. Nothing from the head of a report (the
// reader, their manager, their title, division, organisation, the run's
// name) is ever written into a request; and inside the text that is sent,
// the reader's and the manager's names are replaced before it leaves. Names
// a reviewer typed of anybody else cannot be known and are sent as typed:
// the notices say so.
import { ordinary } from './english.ts';

const PARTICLES = new Set(['bin', 'binte', 'binti', 'the', 'van', 'von', 'and', 'del', 'dos', 'das']);

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const capitalised = (word: string): string =>
  word.slice(0, 1).toUpperCase() + word.slice(1).toLowerCase();

export interface NameMask {
  /** Whole names, matched whatever the case. */
  full: string[];
  /**
   * Single words of a name, matched as a name is written: as given,
   * Capitalised, CAPITALS, and in lower case unless that is an everyday word.
   */
  words: string[];
}

/** What to look for, from the display names of the reader and the manager. */
export function nameMask(names: readonly (string | null | undefined)[]): NameMask {
  const full = new Set<string>();
  const words = new Set<string>();
  for (const name of names) {
    const tidy = (name ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (tidy.length < 2) {
      continue;
    }
    full.add(tidy);
    for (const word of tidy.split(/[^\p{L}\p{N}'’-]+/u)) {
      if (word.length >= 3 && !PARTICLES.has(word.toLowerCase())) {
        words.add(word);
        words.add(capitalised(word));
        words.add(word.toUpperCase());
        if (!ordinary(word)) {
          words.add(word.toLowerCase());
        }
      }
    }
  }
  return { full: [...full], words: [...words] };
}

const BEFORE = '(?<![\\p{L}\\p{N}])';
const AFTER = '(?![\\p{L}\\p{N}])';

/** The text with the names, e-mail addresses and long numbers replaced. */
export function maskNames(text: string, mask: NameMask): string {
  let out = text.normalize('NFC');
  for (const name of [...mask.full].sort((a, b) => b.length - a.length)) {
    const pattern = name.split(' ').map(escape).join('\\s+');
    out = out.replace(new RegExp(`${BEFORE}${pattern}${AFTER}`, 'giu'), '[name]');
  }
  for (const word of [...mask.words].sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(`${BEFORE}${escape(word)}(?:['’]s)?${AFTER}`, 'gu'), '[name]');
  }
  out = out.replace(/[^\s@<>()[\],;]+@[^\s@<>()[\],;]+\.[^\s@<>()[\],;]+/g, '[email]');
  out = out.replace(/\+?\d(?:[\s().-]?\d){6,}/g, '[number]');
  return out;
}

/** Whether any of the names is in the text: what a reply must never hold. */
export function holdsName(text: string, mask: NameMask): boolean {
  const tidy = text.normalize('NFC');
  for (const name of mask.full) {
    const pattern = name.split(' ').map(escape).join('\\s+');
    if (new RegExp(`${BEFORE}${pattern}${AFTER}`, 'iu').test(tidy)) {
      return true;
    }
  }
  for (const word of mask.words) {
    if (new RegExp(`${BEFORE}${escape(word)}${AFTER}`, 'u').test(tidy)) {
      return true;
    }
  }
  return false;
}
