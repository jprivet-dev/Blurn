import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pages, shuffle } from './blur.js';

test('pages cut the words into runs of a given number of distinct words, repeats counting once', () => {
  assert.deepEqual(pages(['a', 'b', 'a', 'c', 'b', 'd', 'e'], 2), [[0, 3], [3, 5], [5, 7]]);
  assert.deepEqual(pages(['a', 'b'], 12), [[0, 2]]);
  assert.deepEqual(pages([], 12), []);
  assert.deepEqual(pages(['a', 'b', 'c'], Infinity), [[0, 3]]);
});

const seed = 42;

test('shuffle keeps every item, depends on the seed and leaves the input untouched', () => {
  const items = Array.from({ length: 20 }, (_, i) => i);
  const result = shuffle(items, seed);
  assert.deepEqual([...result].sort((a, b) => a - b), items);
  assert.deepEqual(shuffle(items, seed), result);
  assert.notDeepEqual(shuffle(items, seed + 1), result);
  assert.deepEqual(items, Array.from({ length: 20 }, (_, i) => i));
});
