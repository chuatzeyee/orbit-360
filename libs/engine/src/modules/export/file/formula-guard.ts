/**
 * The one permitted alteration of exported text: a text
 * that a spreadsheet program could read as a formula, because it begins with
 * `=`, `+`, `-`, `@`, a tab or a carriage return, is given one apostrophe
 * before it. Nothing else of the text changes, and what is stored is
 * untouched. A figure is never text and never passes through here.
 */
const READ_AS_FORMULA = /^[=+\-@\t\r]/;

export function guarded(text: string): string {
  return READ_AS_FORMULA.test(text) ? `'${text}` : text;
}
