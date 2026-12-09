import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shuffle } from './blur.js';

const seed = 42;

test('shuffle keeps every item, depends on the seed and leaves the input untouched', () => {
  const items = Array.from({ length: 20 }, (_, i) => i);
  const result = shuffle(items, seed);
  assert.deepEqual([...result].sort((a, b) => a - b), items);
  assert.deepEqual(shuffle(items, seed), result);
  assert.notDeepEqual(shuffle(items, seed + 1), result);
  assert.deepEqual(items, Array.from({ length: 20 }, (_, i) => i));
});
