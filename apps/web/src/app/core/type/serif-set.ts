// What the product's serif can draw, and what is done about the rest.
//
// The licensed cuts of the serif hold seventy characters and no others. A character
// outside them would be drawn by the next face of the stack, in the middle of a line
// of the serif. Orbit's own titles are written inside the seventy. For words somebody
// else wrote (a name, the title of a cycle, a question) there is one rule, the same
// everywhere: straight quotation marks are turned into curly ones, which the serif
// has; and a block of serif text that still needs another character is set whole in
// the body face. Two faces never share a line. In a list or a table the entries go
// together: where one entry's title is so set, the same title of every entry is, so
// one list is never in two faces either (serif-guard.ts).

/** The characters the serif's files hold: letters, figures, the comma, hyphen, full stop and the curly quotation marks. */
export const SERIF_CHARACTERS =
  ',-.0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz‘’“”';

const HELD = new Set(SERIF_CHARACTERS);
/** Characters that draw nothing: white space of every kind, the joiners and the soft hyphen. */
const BLANK = /[\s\u00ad\u200b-\u200d\u2060\ufeff]/;

/** True when the serif can draw every character of the text. */
export function serifHolds(text: string): boolean {
  for (const character of text) {
    if (!HELD.has(character) && !BLANK.test(character)) {
      return false;
    }
  }
  return true;
}

const STRAIGHT = /['"]/;
/** What an opening quotation mark may follow: nothing, white space, an opening bracket, a dash or another opening mark. */
const OPENS_AFTER = /^$|[\s([{\u2013\u2014\u2018\u201c-]/;

/** True when the text holds a straight quotation mark or apostrophe. */
export const hasStraightQuotes = (text: string): boolean => STRAIGHT.test(text);

/**
 * The text with its straight quotation marks and apostrophes made curly: an opening
 * mark at the start, after white space or after an opening bracket, a closing mark
 * (which is also the apostrophe) everywhere else. Text without any is given back as it is.
 */
export function curlQuotes(text: string): string {
  if (!STRAIGHT.test(text)) {
    return text;
  }
  let out = '';
  for (const character of text) {
    if (character !== "'" && character !== '"') {
      out += character;
      continue;
    }
    const opens = OPENS_AFTER.test(out.slice(-1));
    out +=
      character === "'" ? (opens ? '‘' : '’') : opens ? '“' : '”';
  }
  return out;
}
