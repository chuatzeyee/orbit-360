// The arithmetic and the test of what an answer is, held to the engine's own:
// tools/db/cases/statistics.json is written by running the engine's
// statistics on lists of ratings, and SQL must give the same, to the digit.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one } from './helpers/db.ts';
import { statisticsLists } from './helpers/results.ts';
import { suite } from './helpers/world.ts';

suite();

const figures = (ratings: number[], scale: { min: number; max: number; step: number }) =>
  one(
    `select f.mean, f.median, f.mode, f.rating_counts,
            to_jsonb(f.mean) as mean_json, to_jsonb(f.median) as median_json
     from app.rating_figures($1::int[], $2, $3, $4) f`,
    [ratings, scale.min, scale.max, scale.step],
  );

describe('app.rating_figures', () => {
  const lists = statisticsLists();

  test('gives the engine\'s average, middle value, most common value and counts for every list of the cases', async () => {
    assert.ok(lists.length >= 60);
    for (const list of lists) {
      const got = await figures(list.ratings, list.scale);
      const where = JSON.stringify(list.ratings);
      assert.equal(got.mean, list.mean, `the average of ${where}`);
      assert.equal(got.median, list.median, `the middle of ${where}`);
      assert.equal(got.mode, list.mode, `the most common of ${where}`);
      assert.deepEqual(got.rating_counts, list.ratingCounts, `the counts of ${where}`);
      // As JSON, which is how a figure leaves: the same number, not a rounded one.
      assert.equal(got.mean_json, list.mean);
      assert.equal(got.median_json, list.median);
    }
  });

  test('nothing is rounded: 1, 2 and 2 average 1.6666666666666667', async () => {
    const got = await figures([1, 2, 2], { min: 1, max: 5, step: 1 });
    assert.equal(got.mean, 5 / 3);
    assert.equal(String(got.mean_json), '1.6666666666666667');
  });

  test('a tie for the most common value goes to the smallest, in whatever order the ratings come', async () => {
    for (const ratings of [[5, 2, 5, 2], [2, 5, 2, 5], [5, 5, 2, 2], [3, 1, 2]]) {
      assert.equal((await figures(ratings, { min: 1, max: 5, step: 1 })).mode, Math.min(...ratings));
    }
  });

  test('an empty list has no figure: it is an error, never a nought; no list gives no figure', async () => {
    assert.match((await failure(`select * from app.rating_figures('{}'::int[], 1, 5, 1)`))!.message, /never empty/);
    assert.deepEqual(
      await one(`select * from app.rating_figures(null::int[], 1, 5, 1)`),
      { mean: null, median: null, mode: null, rating_counts: null },
    );
    assert.match((await failure(`select * from app.rating_figures('{1}'::int[], 1, 5, 0)`))!.message, /step of 1 or more/);
  });
});

describe('what an answer is', () => {
  test('a comment says something unless it is white space alone, by the engine\'s meaning of white space', async () => {
    const says = async (text: string | null) => (await one('select app.says_something($1) as says', [text])).says;
    for (const blank of ['', ' ', '\t\n\r', ' ', ' 　', '﻿', '  ', '   \t ']) {
      assert.equal(await says(blank), /\S/.test(blank), JSON.stringify(blank));
      assert.equal(await says(blank), false);
    }
    for (const said of ['.', ' x ', ' a', '​', '0', 'Café']) {
      assert.equal(await says(said), /\S/.test(said), JSON.stringify(said));
      assert.equal(await says(said), true);
    }
    assert.equal(await says(null), false);
  });

  test('a stored choice is an answer only as a list of options on offer, none twice, one unless several are allowed', async () => {
    const choice = async (stored: string | null, multiple: boolean) =>
      (await one('select app.choice_of($1, to_jsonb($2::text[]), $3) as chosen', [stored, ['a', 'b', 'c'], multiple])).chosen;
    assert.deepEqual(await choice('["a"]', false), ['a']);
    assert.deepEqual(await choice('["c","a"]', true), ['c', 'a']);
    for (const [stored, multiple] of [
      ['["a","b"]', false], ['[]', true], ['["a","a"]', true], ['["d"]', true], ['["a","d"]', true],
      ['"a"', false], ['{"a":1}', false], ['[1]', false], ['[null]', false], ['not a list', false],
      ['["a"', false], ['', false], [null, false], ['[["a"]]', true],
    ] as [string | null, boolean][]) {
      assert.equal(await choice(stored, multiple), null, JSON.stringify(stored));
    }
  });

  test('the counts of a choice follow the question\'s order and include nought', async () => {
    const counts = await one(
      `select app.option_counts('[["b"],["b","c"],["c"]]'::jsonb, '["a","b","c"]'::jsonb) as counts`,
    );
    assert.deepEqual(counts.counts, [
      { optionId: 'a', count: 0 }, { optionId: 'b', count: 2 }, { optionId: 'c', count: 2 },
    ]);
  });
});
