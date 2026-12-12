// The fixed replies and the four opening sentences are written twice: in the
// function, which sends and signs them, and in the contract, from which the
// page draws them. They must be the same words to the letter: the page shows
// its own copy of a fixed reply, and the function refuses a history whose
// opening sentence it did not write. Needs no database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CHOICE_TEXT, FIXED_TEXT } from '../functions/coach/refusals.ts';

const contract = readFileSync(
  new URL('../../libs/contract/src/contract/coach.ts', import.meta.url),
  'utf8',
);

/** The entries of one object literal of the contract, by key: `KEY: 'words',` over one line or two. */
function entriesOf(name: string): Record<string, string> {
  const start = contract.indexOf(`export const ${name}`);
  assert.notEqual(start, -1, `${name} is in the contract`);
  const block = contract.slice(start, contract.indexOf('\n};', start));
  const found: Record<string, string> = {};
  for (const [, key, words] of block.matchAll(/^\s+([A-Z_]+):\s*'((?:[^'\\]|\\.)*)',$/gm)) {
    found[key] = words.replace(/\\'/g, '\'');
  }
  return found;
}

test('the fixed replies are the same words in the function and in the contract', () => {
  assert.deepEqual(entriesOf('COACH_FIXED_TEXT'), { ...FIXED_TEXT });
});

test('the four opening sentences are the same words in the function and in the contract', () => {
  assert.deepEqual(entriesOf('COACH_CHOICE_TEXT'), { ...CHOICE_TEXT });
});

test('no fixed reply holds a dash, a middle dot or a straight quotation mark', () => {
  for (const words of [...Object.values(FIXED_TEXT), ...Object.values(CHOICE_TEXT)]) {
    assert.doesNotMatch(words, /[–—·'"]/);
  }
});
