import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blurMask, blurOrders } from './blur.js';

const lengths = Array.from({ length: 50 }, (_, i) => (i * 7) % 11 + 1);
const count = lengths.length;
const seed = 42;
const blurred = (mask) => mask.filter(Boolean).length;
const blurredLengths = (mask) => lengths.filter((_, i) => mask[i]);
const clearLengths = (mask) => lengths.filter((_, i) => !mask[i]);

for (const order of blurOrders) {
  test(`${order}: 0% blurs nothing, 100% blurs everything`, () => {
    assert.equal(blurred(blurMask(lengths, seed, 0, order)), 0);
    assert.equal(blurred(blurMask(lengths, seed, 100, order)), count);
  });

  test(`${order}: raising the level only adds blurred words`, () => {
    let previous = blurMask(lengths, seed, 0, order);
    for (let level = 1; level <= 100; level++) {
      const current = blurMask(lengths, seed, level, order);
      previous.forEach((wasBlurred, i) => assert.ok(!wasBlurred || current[i], `word ${i} unblurred at ${level}%`));
      previous = current;
    }
  });

  test(`${order}: same seed gives the same blurred words`, () => {
    assert.deepEqual(blurMask(lengths, seed, 40, order), blurMask(lengths, seed, 40, order));
  });
}

test('random: another seed gives other blurred words', () => {
  assert.notDeepEqual(blurMask(lengths, seed, 40), blurMask(lengths, seed + 1, 40));
});

test('long: blurred words are the longest ones', () => {
  for (let level = 2; level < 100; level += 2) {
    const mask = blurMask(lengths, seed, level, 'long');
    assert.ok(Math.min(...blurredLengths(mask)) >= Math.max(...clearLengths(mask)), `at ${level}%`);
  }
});

test('short: blurred words are the shortest ones', () => {
  for (let level = 2; level < 100; level += 2) {
    const mask = blurMask(lengths, seed, level, 'short');
    assert.ok(Math.max(...blurredLengths(mask)) <= Math.min(...clearLengths(mask)), `at ${level}%`);
  }
});

test('empty text', () => {
  assert.deepEqual(blurMask([], seed, 50), []);
});
