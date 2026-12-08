import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alternateMask, blurMask, blurOrders, rangeMask, shuffle, spreadMask } from './blur.js';

const words = Array.from({ length: 50 }, (_, i) => ({ length: ((i * 7) % 11) + 1, block: Math.floor(i / 7) }));
const count = words.length;
const seed = 42;
const blurred = (mask) => mask.filter(Boolean).length;
const blurredLengths = (mask) => words.filter((_, i) => mask[i]).map((word) => word.length);
const clearLengths = (mask) => words.filter((_, i) => !mask[i]).map((word) => word.length);
const blockMasks = (mask) =>
  [...Map.groupBy(mask.keys(), (i) => words[i].block).values()].map((indices) => indices.map((i) => mask[i]));

for (const order of blurOrders) {
  test(`${order}: 0% blurs nothing, 100% blurs everything`, () => {
    assert.equal(blurred(blurMask(words, seed, 0, order)), 0);
    assert.equal(blurred(blurMask(words, seed, 100, order)), count);
  });

  test(`${order}: raising the level only adds blurred words`, () => {
    let previous = blurMask(words, seed, 0, order);
    for (let level = 1; level <= 100; level++) {
      const current = blurMask(words, seed, level, order);
      previous.forEach((wasBlurred, i) => assert.ok(!wasBlurred || current[i], `word ${i} unblurred at ${level}%`));
      previous = current;
    }
  });

  test(`${order}: same seed gives the same blurred words`, () => {
    assert.deepEqual(blurMask(words, seed, 40, order), blurMask(words, seed, 40, order));
  });
}

test('random: another seed gives other blurred words', () => {
  assert.notDeepEqual(blurMask(words, seed, 40), blurMask(words, seed + 1, 40));
});

test('long: blurred words are the longest ones', () => {
  for (let level = 2; level < 100; level += 2) {
    const mask = blurMask(words, seed, level, 'long');
    assert.ok(Math.min(...blurredLengths(mask)) >= Math.max(...clearLengths(mask)), `at ${level}%`);
  }
});

test('short: blurred words are the shortest ones', () => {
  for (let level = 2; level < 100; level += 2) {
    const mask = blurMask(words, seed, level, 'short');
    assert.ok(Math.max(...blurredLengths(mask)) <= Math.min(...clearLengths(mask)), `at ${level}%`);
  }
});

for (const [order, expected] of [
  ['end', (size, k) => Array.from({ length: size }, (_, i) => i >= size - k)],
  ['start', (size, k) => Array.from({ length: size }, (_, i) => i < k)],
]) {
  test(`${order}: each block is blurred on its own, from its ${order}`, () => {
    for (let level = 0; level <= 100; level += 2) {
      for (const block of blockMasks(blurMask(words, seed, level, order))) {
        const k = Math.round((level / 100) * block.length);
        assert.deepEqual(block, expected(block.length, k), `at ${level}%`);
      }
    }
  });

  test(`${order}: does not depend on the seed`, () => {
    assert.deepEqual(blurMask(words, seed, 40, order), blurMask(words, seed + 1, 40, order));
  });
}

for (const order of blurOrders) {
  test(`${order} per block: each block gets its own share`, () => {
    for (let level = 0; level <= 100; level += 2) {
      for (const block of blockMasks(blurMask(words, seed, level, order, true))) {
        assert.equal(block.filter(Boolean).length, Math.round((level / 100) * block.length), `at ${level}%`);
      }
    }
  });

  test(`${order} per block: raising the level only adds blurred words`, () => {
    let previous = blurMask(words, seed, 0, order, true);
    for (let level = 1; level <= 100; level++) {
      const current = blurMask(words, seed, level, order, true);
      previous.forEach((wasBlurred, i) => assert.ok(!wasBlurred || current[i], `word ${i} unblurred at ${level}%`));
      previous = current;
    }
  });
}

test('long per block: blurred words are the longest ones of each block', () => {
  for (let level = 2; level < 100; level += 2) {
    const mask = blurMask(words, seed, level, 'long', true);
    for (const indices of Map.groupBy(words.keys(), (i) => words[i].block).values()) {
      const blurredIn = indices.filter((i) => mask[i]).map((i) => words[i].length);
      const clearIn = indices.filter((i) => !mask[i]).map((i) => words[i].length);
      if (blurredIn.length && clearIn.length) assert.ok(Math.min(...blurredIn) >= Math.max(...clearIn), `at ${level}%`);
    }
  }
});

test('random per block: blocks of the same size are not blurred alike', () => {
  const patterns = blockMasks(blurMask(words, seed, 40, 'random', true))
    .filter((block) => block.length === 7)
    .map((block) => block.join());
  assert.ok(new Set(patterns).size > 1);
});

test('shuffle keeps every item, depends on the seed and leaves the input untouched', () => {
  const items = Array.from({ length: 20 }, (_, i) => i);
  const result = shuffle(items, seed);
  assert.deepEqual([...result].sort((a, b) => a - b), items);
  assert.deepEqual(shuffle(items, seed), result);
  assert.notDeepEqual(shuffle(items, seed + 1), result);
  assert.deepEqual(items, Array.from({ length: 20 }, (_, i) => i));
});

test('empty text', () => {
  for (const order of blurOrders) assert.deepEqual(blurMask([], seed, 50, order), []);
  assert.deepEqual(alternateMask([], 2, 1), []);
  assert.deepEqual(rangeMask([], 1, 1, false), []);
});

test('range: blurs N words of each block from the chosen word, counted from the start or the end', () => {
  const block = (id, size) => Array.from({ length: size }, () => ({ length: 3, block: id }));
  const text = [...block('a', 6), ...block('b', 2)];
  const marks = (mask) => mask.map((value) => (value ? 'x' : '.')).join('');
  assert.equal(marks(rangeMask(text, 1, 1, false)), 'x.....' + 'x.');
  assert.equal(marks(rangeMask(text, 2, 2, false)), '.xx...' + '.x');
  assert.equal(marks(rangeMask(text, 1, 1, true)), '.....x' + '.x');
  assert.equal(marks(rangeMask(text, 2, 2, true)), '...xx.' + 'x.');
  assert.equal(marks(rangeMask(text, 5, 3, false)), '..xxxx' + '..');
});

test('spread: one blurred word blurs its whole group, words without group stay as they are', () => {
  const marks = (mask) => mask.map((value) => (value ? 'x' : '.')).join('');
  const mask = [false, true, false, false, false, true, false];
  const groups = [null, 'a', 'a', 'b', 'b', null, 'a'];
  assert.equal(marks(spreadMask(mask, groups)), '.xx..xx');
  assert.deepEqual(spreadMask([], []), []);
});

test('alternate: blurs one word every N, from the chosen word, restarting at each block', () => {
  const block = (id, size) => Array.from({ length: size }, () => ({ length: 3, block: id }));
  const text = [...block('a', 7), ...block('b', 4)];
  const marks = (mask) => mask.map((value) => (value ? 'x' : '.')).join('');
  assert.equal(marks(alternateMask(text, 2, 1)), 'x.x.x.x' + 'x.x.');
  assert.equal(marks(alternateMask(text, 2, 2)), '.x.x.x.' + '.x.x');
  assert.equal(marks(alternateMask(text, 3, 1)), 'x..x..x' + 'x..x');
  assert.equal(marks(alternateMask(text, 3, 3)), '..x..x.' + '..x.');
});
