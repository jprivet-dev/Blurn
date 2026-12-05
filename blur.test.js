import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blurMask } from './blur.js';

const count = 50;
const seed = 42;
const blurred = (mask) => mask.filter(Boolean).length;

test('0% blurs nothing, 100% blurs everything', () => {
  assert.equal(blurred(blurMask(count, seed, 0)), 0);
  assert.equal(blurred(blurMask(count, seed, 100)), count);
});

test('raising the level only adds blurred words', () => {
  let previous = blurMask(count, seed, 0);
  for (let level = 1; level <= 100; level++) {
    const current = blurMask(count, seed, level);
    previous.forEach((wasBlurred, i) => assert.ok(!wasBlurred || current[i], `word ${i} unblurred at ${level}%`));
    previous = current;
  }
});

test('same seed gives the same blurred words', () => {
  assert.deepEqual(blurMask(count, seed, 40), blurMask(count, seed, 40));
  assert.notDeepEqual(blurMask(count, seed, 40), blurMask(count, seed + 1, 40));
});

test('empty text', () => {
  assert.deepEqual(blurMask(0, seed, 50), []);
});
